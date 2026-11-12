import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { startDatabase } from './local-db.mjs';

const apiPort=Number(process.env.LOCAL_API_PORT||3000),webPort=Number(process.env.LOCAL_WEB_PORT||5173);
if([apiPort,webPort].some(port=>!Number.isInteger(port)||port<1||port>65535))throw new Error('Cổng local phải từ 1 đến 65535');
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
await mkdir('.data', { recursive: true });
let secret;
try { secret = await readFile('.data/jwt-secret', 'utf8'); }
catch { secret = randomBytes(48).toString('hex'); await writeFile('.data/jwt-secret', secret, { mode: 0o600 }); }
const database = await startDatabase();
const env = { ...process.env, NODE_ENV: 'development', DEPLOYMENT_TARGET:'local', PORT:String(apiPort), VITE_API_BASE:'/api/v1', VITE_API_PROXY:`http://127.0.0.1:${apiPort}`, DATABASE_URL: database.url, DB_SSL: 'false', DB_POOL_SIZE: '1', JWT_SECRET: secret,
  STORAGE_PROVIDER: 'local', UPLOAD_DIR: resolve(root, '.data/uploads'), LLM_PROVIDER: 'demo', EMBEDDING_PROVIDER: 'demo', EMBEDDING_DIMENSIONS: '1024', ENABLE_SWAGGER: 'true', SEED_DEMO: 'true' };
const children = new Set();
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  await database.close();
  process.exit(code);
}
function run(command, args, cwd, wait = true) {
  const child = spawn(command, args, { cwd, env, stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.on('exit', () => children.delete(child));
  child.on('error', error => { console.error(error.message); void stop(1); });
  if (!wait) { child.on('exit', code => { if (!stopping) void stop(code || 0); }); return; }
  return new Promise((accept, reject) => child.once('exit', code => code === 0 ? accept() : reject(new Error(`${command} exited ${code}`))));
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void stop());
try {
  const backend = resolve(root, 'backend');
  await run(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json'], backend);
  await run(process.execPath, ['dist/migrate.js'], backend);
  await run(process.execPath, ['dist/seed.js'], backend);
  run(process.execPath, ['dist/main.js'], backend, false);
  run(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port',String(webPort)], resolve(root, 'frontend'), false);
  console.log(`\nSmart LMS local • http://127.0.0.1:${webPort} • AI minh họa, dữ liệu lưu trong .data/\n`);
} catch (error) { console.error(error.message); await stop(1); }
