import {chromium} from '@playwright/test';
import {readFile,writeFile,mkdir,open} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
await mkdir('.data',{recursive:true});const children=[],handles=[];const env={...process.env,VITE_API_BASE:'/api/v1',VITE_API_PROXY:'http://127.0.0.1:3011'};
async function run(args,cwd,file,wait=false){const handle=await open(file,'w');handles.push(handle);const child=spawn(process.execPath,args,{cwd,env,stdio:['ignore',handle.fd,handle.fd],windowsHide:true});children.push(child);if(wait)await new Promise((done,fail)=>{child.on('error',fail);child.on('exit',code=>code===0?done():fail(Error('Browser fixture build failed')));});return child;}
async function ready(url){for(let i=0;i<200;i++){try{const r=await fetch(url);if(r.ok)return;}catch{}await new Promise(done=>setTimeout(done,200));}throw Error('Browser fixture did not start');}
let browser,runtime;try{
 await run(['node_modules/vite/bin/vite.js','build','--outDir','../.data/browser-performance-web'],resolve('frontend'),'.data/browser-metrics-build.log',true);
 runtime=await run(['scripts/ui-test-runtime.mjs'],resolve('.'),'.data/browser-metrics-api.log');await ready('http://127.0.0.1:5175/api/v1/health');
 await run(['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','5176','--strictPort','--outDir','../.data/browser-performance-web'],resolve('frontend'),'.data/browser-metrics-preview.log');await ready('http://127.0.0.1:5176');
 browser=await chromium.launch({channel:process.env.UI_TEST_BROWSER_CHANNEL||'msedge',headless:true});const library=await readFile('node_modules/web-vitals/dist/web-vitals.iife.js','utf8'),results=[];
 for(const [trial,scenario] of Array.from({length:Number(process.env.BROWSER_TRIALS||1)},(_,i)=>[[i+1,'desktop'],[i+1,'mobile-4g-cpu4']]).flat()){
  const context=await browser.newContext({viewport:scenario==='desktop'?{width:1440,height:1000}:{width:390,height:844},timezoneId:'Asia/Bangkok'}),page=await context.newPage(),metrics={};
  await page.goto('http://127.0.0.1:5176/#/');await page.getByLabel('Địa chỉ email',{exact:true}).fill('teacher@smartlms.local');await page.getByLabel('Mật khẩu',{exact:true}).fill('Demo@12345');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.getByRole('heading',{name:/Chào giảng viên/}).waitFor();
  const cdp=await context.newCDPSession(page);if(scenario!=='desktop'){await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8});}
  await page.exposeFunction('captureVital',m=>{metrics[m.name]={value:+m.value.toFixed(3),rating:m.rating};});
  await context.addInitScript({content:library+'\nfor(const key of ["onLCP","onINP","onCLS","onFCP","onTTFB"]){webVitals[key](m=>window.captureVital({name:m.name,value:m.value,rating:m.rating}),{reportAllChanges:true});}'});
  await page.reload();await page.getByRole('heading',{name:/Chào giảng viên/}).waitFor();await page.getByRole('heading',{name:/Việc cần làm/}).waitFor();await page.waitForTimeout(1200);await page.screenshot({path:`.data/browser-${scenario}.png`,fullPage:true,animations:'disabled'});
  if(scenario!=='desktop')await page.getByRole('button',{name:'Mở menu',exact:true}).click();await page.getByRole('link',{name:'Lớp tôi phụ trách',exact:true}).click();await page.getByLabel('Sắp xếp khóa học',{exact:true}).selectOption('title');await page.getByRole('button',{name:/Tạo khóa học/}).click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape');await page.waitForTimeout(1000);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.goto('about:blank');await page.waitForTimeout(300);
  for(const name of ['LCP','INP','CLS'])assert.ok(metrics[name],`Missing ${name} measurement in ${scenario}`);results.push({trial,scenario,metrics});await context.close();
 }
 const result={environment:'Chromium/Edge localhost production build, authenticated teacher dashboard; one lab navigation per scenario, not real-user field data',mobile:{viewport:'390x844',latency_ms:80,download_mbps:1.6,cpu_slowdown:4},results};await writeFile('.data/browser-performance-report.json',JSON.stringify(result,null,2));console.log('PASS: browser lab measurements '+JSON.stringify(result));
}finally{await browser?.close();await writeFile('.data/ui-test.stop','stop');if(runtime?.exitCode===null)await Promise.race([new Promise(done=>runtime.once('exit',done)),new Promise(done=>setTimeout(done,5000))]);for(const child of children)if(child.exitCode===null)child.kill();for(const h of handles)await h.close();}
