const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type ChatAttempt={requestId:string;message:string;courseId:string;sessionId:string};
export function chatUrl(courseId:string,sessionId?:string){
 const params=new URLSearchParams({course:courseId});
 if(sessionId)params.set('session',sessionId);
 return '/assistant?'+params.toString();
}
export function chatLocation(hash:string){
 const params=new URLSearchParams(hash.includes('?')?hash.slice(hash.indexOf('?')+1):'');
 const courseId=params.get('course')||undefined,sessionId=params.get('session')||undefined;
 const invalid=Boolean(courseId&&!uuid.test(courseId)||sessionId&&sessionId!=='new'&&!uuid.test(sessionId)||sessionId&&!courseId);
 return {courseId,sessionId,invalid};
}
export function chatAttempt(previous:ChatAttempt|undefined,courseId:string,sessionId:string,message:string,makeId:()=>string){
 return previous?.courseId===courseId&&previous.sessionId===sessionId&&previous.message===message?previous:{courseId,sessionId,message,requestId:makeId()};
}
export function mergeChatItems<T extends {id:string}>(current:T[],incoming:T[],older=false):T[]{
 const updated=new Map(incoming.map(item=>[item.id,item]));
 const existing=new Set(current.map(item=>item.id));
 const known=current.map(item=>updated.get(item.id)||item),added=incoming.filter(item=>!existing.has(item.id));
 return older?[...added,...known]:[...known,...added];
}
