import {expect,type APIRequestContext} from '@playwright/test';
export async function waitForApiBudget(request:APIRequestContext,origin:string,budget:number){
 for(let attempt=0;attempt<2;attempt++){
  const response=await request.get(origin+'/api/v1/health',{timeout:10000}),header=response.headers()['ratelimit']||'',remaining=Number(header.match(/\br=(\d+)/)?.[1]),seconds=Number(header.match(/\bt=(\d+)/)?.[1]);
  if(response.ok()&&Number.isFinite(remaining)&&remaining>=budget)return;
  await new Promise(resolve=>setTimeout(resolve,Number.isFinite(seconds)?Math.min(61000,Math.max(1000,seconds*1000+1000)):61000));
 }
 expect((await request.get(origin+'/api/v1/health')).ok(),'Test API rate window must be available').toBeTruthy();
}
