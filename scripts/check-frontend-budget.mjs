import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
const root=resolve('frontend/dist'),manifest=JSON.parse(await readFile(resolve(root,'.vite/manifest.json'),'utf8')),seen=new Set();
function visit(key){if(seen.has(key))return;assert.ok(manifest[key],`Missing build entry ${key}`);seen.add(key);for(const dep of manifest[key].imports||[])visit(dep);}
visit('index.html');let bytes=0,gzip=0;for(const key of seen){const file=manifest[key].file;if(!file.endsWith('.js'))continue;const data=await readFile(resolve(root,file));bytes+=data.length;gzip+=gzipSync(data).length;}
assert.ok(bytes<=350000,`Initial JS ${bytes} bytes exceeds 350000-byte budget`);assert.ok(gzip<=110000,`Initial gzip JS ${gzip} bytes exceeds 110000-byte budget`);
assert.ok(![...seen].some(key=>/PdfPreview|Courses|Admin|ExamPlayer/.test(key)),'Heavy routes must remain outside initial JavaScript');
assert.ok(!Object.keys(manifest).some(key=>/ChatPage|AiDiagnostics/.test(key)),'Retired AI screens must not ship in the frontend');
const result={initial_js_bytes:bytes,initial_js_gzip_bytes:gzip,static_chunks:seen.size,budget_js_bytes:350000,budget_gzip_bytes:110000};
await mkdir('.data',{recursive:true});await writeFile('.data/frontend-budget.json',JSON.stringify(result,null,2));console.log('PASS: frontend loading budget '+JSON.stringify(result));
