const {rmSync,readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {spawnSync}=require('node:child_process');
const root=resolve(__dirname,'..'),output=resolve(root,'dist');
if(JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).name!=='smart-lms-backend'||output!==resolve(__dirname,'../dist'))throw Error('Invalid backend build directory');
// Remove obsolete emitted modules as well as rebuilding current source.
rmSync(output,{recursive:true,force:true});
const result=spawnSync(process.execPath,[resolve(root,'node_modules/typescript/bin/tsc'),'-p',resolve(root,'tsconfig.build.json')],{cwd:root,stdio:'inherit',windowsHide:true});
if(result.error)throw result.error;process.exitCode=result.status??1;
