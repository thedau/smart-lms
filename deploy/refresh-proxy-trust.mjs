import {isIP} from 'node:net';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export function trustedCloudFrontRanges(data){
 const selected=[...(data.prefixes||[]).filter(p=>p.service==='CLOUDFRONT_ORIGIN_FACING').map(p=>p.ip_prefix),...(data.ipv6_prefixes||[]).filter(p=>p.service==='CLOUDFRONT_ORIGIN_FACING').map(p=>p.ipv6_prefix)];
 if(!selected.length||selected.length>1000)throw Error('Unexpected CloudFront range count');
 for(const value of selected){if(typeof value!=='string')throw Error('Invalid range');const [ip,bits,...extra]=value.split('/'),version=isIP(ip);if(extra.length||!version||!/^\d+$/.test(bits||'')||Number(bits)<8||Number(bits)>(version===4?32:128))throw Error('Invalid CloudFront prefix');}
 return [...new Set(selected)].sort().map(prefix=>`set_real_ip_from ${prefix};`).join('\n')+'\n';
}
export async function refreshProxyTrust(path,{request=fetch,reload}={}){
 const response=await request('https://ip-ranges.amazonaws.com/ip-ranges.json',{signal:AbortSignal.timeout(20000),redirect:'error'});if(!response.ok)throw Error('AWS IP metadata could not be fetched');
 const text=trustedCloudFrontRanges(await response.json()),previous=await readFile(path,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return null;});if(previous===text)return false;
 const staged=path+`.${process.pid}.new`;await writeFile(staged,text,{mode:0o644});await rename(staged,path);
 try{if(reload)await reload();}catch(error){if(previous===null)await unlink(path);else{await writeFile(staged,previous,{mode:0o644});await rename(staged,path);}throw error;}
 return true;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const exec=promisify(execFile),reload=process.argv.includes('--reload')?async()=>{await exec('nginx',['-t']);await exec('systemctl',['reload','nginx']);}:undefined;
 refreshProxyTrust('/etc/nginx/conf.d/smart-lms-realip.inc',{reload}).then(()=>console.log('CloudFront proxy trust is current')).catch(()=>{console.error('CloudFront proxy trust refresh failed; previous trusted ranges were retained.');process.exitCode=1;});
}
