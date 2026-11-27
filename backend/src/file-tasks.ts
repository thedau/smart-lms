import {fork} from 'node:child_process';
import {resolve,extname} from 'node:path';
import {HeavyBusy} from './heavy-work';
let active=0;
export function runFileTask<T>(task:'validate'|'extract'|'zip'|'question-sheet',payload:unknown,timeoutMs=15000,signal?:AbortSignal):Promise<T>{
 if(active>=2)throw new HeavyBusy();signal?.throwIfAborted();active++;
 return new Promise<T>((resolveTask,reject)=>{
  const source=extname(__filename)==='.ts',file=resolve(__dirname,'file-task.worker.'+(source?'ts':'js'));let child:ReturnType<typeof fork>;
  try{child=fork(file,[],{execArgv:['--max-old-space-size=128',...(source?['--import',require.resolve('tsx')]:[])],env:{SystemRoot:process.env.SystemRoot||'',WINDIR:process.env.WINDIR||'',TEMP:process.env.TEMP||'',TMP:process.env.TMP||'',NODE_ENV:process.env.NODE_ENV||'production'},stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced',windowsHide:true});}catch(e){active--;reject(e);return;}
  let settled=false;const timer=setTimeout(()=>finish(Error('Xử lý tệp quá thời gian cho phép. Hãy chia nhỏ tài liệu.')),timeoutMs),cancel=()=>finish(Error('Tác vụ tệp đã bị hủy'));
  const finish=(error?:Error,value?:T)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);const done=()=>{active--;error?reject(error):resolveTask(value!);};if(!child.pid||child.exitCode!==null||child.signalCode!==null)done();else{child.once('exit',done);child.kill();}};
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  child.on('message',(message:any)=>finish(message.ok?undefined:Error(message.message),message.value));child.on('error',()=>finish(Error('Không khởi động được bộ xử lý tệp')));child.on('exit',()=>{if(!settled)finish(Error('Bộ xử lý tệp đã dừng hoặc vượt giới hạn bộ nhớ'));});child.send({task,payload});
 });
}
