import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir,mkdtemp,stat,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve('.'),children=new Set(),database=await PGlite.create({extensions:{vector}}),socket=new PGLiteSocketServer({db:database,host:'127.0.0.1',port:55437});
await socket.start();await unlink('.data/ui-test.stop').catch(()=>{});await mkdir('.data',{recursive:true});const uploads=await mkdtemp(resolve('.data','ui-test-'));
const env={...process.env,NODE_ENV:'development',DEPLOYMENT_TARGET:'local',DATABASE_URL:'postgresql://postgres:postgres@127.0.0.1:55437/postgres',DB_SSL:'false',DB_SSL_CA:'',DB_POOL_SIZE:'1',JWT_SECRET:randomBytes(48).toString('hex'),STORAGE_PROVIDER:'local',UPLOAD_DIR:uploads,LLM_PROVIDER:'demo',EMBEDDING_PROVIDER:'demo',SMTP_HOST:'',PUBLIC_APP_URL:'',VITE_API_BASE:'/api/v1',SEED_DEMO:'true',ENABLE_SWAGGER:'false',PORT:'3011',VITE_API_PROXY:'http://127.0.0.1:3011'};
function run(args,cwd,wait=false){const child=spawn(process.execPath,args,{cwd,env,stdio:'inherit',windowsHide:true});children.add(child);child.on('exit',()=>children.delete(child));if(wait)return new Promise((done,fail)=>{child.on('error',fail);child.on('exit',code=>code===0?done():fail(Error('Test runtime child failed')));});}
let stopping=false;async function stop(){if(stopping)return;stopping=true;for(const child of children)child.kill();await socket.stop();await database.close();process.exit(0);}
setInterval(()=>void stat('.data/ui-test.stop').then(()=>stop()).catch(()=>{}),500);
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>void stop());
await run(['dist/migrate.js'],resolve(root,'backend'),true);await run(['dist/seed.js'],resolve(root,'backend'),true);
run(['dist/main.js'],resolve(root,'backend'));
let ready=false;for(let attempt=0;attempt<100;attempt++){try{const r=await fetch('http://127.0.0.1:3011/api/v1/health');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}if(!ready){await stop();throw Error('API did not start');}
run(['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5175'],resolve(root,'frontend'));
