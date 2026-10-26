import {cp,mkdir,readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const pkg=JSON.parse(await readFile(new URL('node_modules/pdfjs-dist/package.json',root),'utf8'));
await mkdir(new URL(`public/pdfjs/${pkg.version}/`,root),{recursive:true});
await cp(new URL('node_modules/pdfjs-dist/LICENSE',root),new URL(`public/pdfjs/${pkg.version}/LICENSE`,root));
for(const folder of ['cmaps','standard_fonts','wasm','iccs']){
 const target=new URL(`public/pdfjs/${pkg.version}/${folder}/`,root);
 await mkdir(target,{recursive:true});
 await cp(new URL(`node_modules/pdfjs-dist/${folder}/`,root),target,{recursive:true});
}
