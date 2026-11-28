import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export async function stampFrontend(directory,revision){
 if(!/^[a-f0-9]{40}$/i.test(revision))throw Error('A full Git commit SHA is required');
 const path=resolve(directory,'index.html'),html=await readFile(path,'utf8');if(!html.includes('</head>'))throw Error('Expected a built frontend index');
 const clean=html.replace(/\s*<meta name="lms-build" content="[a-f0-9]+">/g,'');
 await writeFile(path,clean.replace('</head>',`  <meta name="lms-build" content="${revision.toLowerCase()}">\n</head>`));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))stampFrontend('frontend/dist',process.argv[2]).catch(()=>{console.error('Could not stamp the compiled frontend release');process.exitCode=1;});
