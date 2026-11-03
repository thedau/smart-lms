export type ExamAnswers=Record<string,string>;
export type DraftSnapshot={version:number;answers:ExamAnswers;savedAt:string|null};
export type DraftStatus='saved'|'dirty'|'saving'|'error'|'conflict';
export type ExamDraftState=DraftSnapshot&{status:DraftStatus;message:string;remote?:DraftSnapshot};
type SaveDraft=(answers:ExamAnswers,version:number)=>Promise<{draft_version:number;draft_saved_at:string}>;
export const answerKey=(answers:ExamAnswers)=>JSON.stringify(Object.entries(answers).sort(([a],[b])=>a.localeCompare(b)));
export function examAnswers(ids:string[],rows:{question_id:string;answer_text:string}[]=[]):ExamAnswers{
 return Object.fromEntries(ids.map(id=>[id,rows.find(row=>row.question_id===id)?.answer_text||'']));
}

// One in-flight save, immutable snapshots and a server revision prevent late writes.
export class ExamDraftSaver {
 state:ExamDraftState;
 private acknowledged:ExamAnswers;
 private sent?:{answers:ExamAnswers;version:number};
 private inFlight:Promise<boolean>|null=null;
 private disposed=false;
 constructor(initial:DraftSnapshot,private save:SaveDraft,private changed:(state:ExamDraftState)=>void){
  this.acknowledged={...initial.answers};this.state={...initial,answers:{...initial.answers},status:'saved',message:''};
 }
 get pending(){return this.inFlight;}
 get dirty(){return answerKey(this.state.answers)!==answerKey(this.acknowledged)||this.state.status!=='saved';}
 private update(next:Partial<ExamDraftState>){if(this.disposed)return;this.state={...this.state,...next};this.changed(this.state);}
 edit(id:string,value:string){
  if(this.disposed||!(id in this.state.answers))return;
  const answers={...this.state.answers,[id]:value};
  const status=['error','conflict'].includes(this.state.status)?this.state.status:this.inFlight?'saving':answerKey(answers)===answerKey(this.acknowledged)?'saved':'dirty';
  this.update({answers,status});
 }
 flush():Promise<boolean>{
  if(this.inFlight)return this.inFlight;
  if(this.disposed||['error','conflict'].includes(this.state.status))return Promise.resolve(false);
  if(!this.dirty)return Promise.resolve(true);
  const sent={answers:{...this.state.answers},version:this.state.version};this.sent=sent;
  this.update({status:'saving',message:''});
  this.inFlight=(async()=>{
   try{
    const result=await this.save(sent.answers,sent.version);
    if(this.disposed)return false;
    if(result.draft_version!==sent.version+1||!Number.isFinite(Date.parse(result.draft_saved_at)))throw new Error('Phản hồi lưu bài không hợp lệ. Hãy kiểm tra lại máy chủ.');
    this.acknowledged=sent.answers;this.sent=undefined;
    this.update({version:result.draft_version,savedAt:result.draft_saved_at,status:answerKey(this.state.answers)===answerKey(sent.answers)?'saved':'dirty',message:''});
    return this.state.status==='saved';
   }catch(error){this.update({status:'error',message:error instanceof Error?error.message:'Chưa xác nhận được việc lưu bài.'});return false;}
  })().finally(()=>{this.inFlight=null;});
  return this.inFlight;
 }
 reconcile(remote:DraftSnapshot){
  if(this.disposed||this.inFlight)return;
  if(remote.version<this.state.version){this.update({status:'error',message:'Máy chủ trả về phiên bản cũ. Hãy kiểm tra lại.'});return;}
  const matchesLocal=answerKey(remote.answers)===answerKey(this.state.answers);
  const sameBase=remote.version===this.state.version&&answerKey(remote.answers)===answerKey(this.acknowledged);
  const savedUnknown=this.sent&&remote.version===this.sent.version+1&&answerKey(remote.answers)===answerKey(this.sent.answers);
  if(matchesLocal||!this.dirty){this.acknowledged={...remote.answers};this.sent=undefined;this.update({...remote,answers:{...remote.answers},status:'saved',message:'',remote:undefined});}
  else if(sameBase||savedUnknown){this.acknowledged={...remote.answers};this.sent=undefined;this.update({version:remote.version,savedAt:remote.savedAt,status:'dirty',message:'',remote:undefined});}
  else this.update({status:'conflict',remote,message:'Có bản đáp án khác trên máy chủ. Nội dung trên trang này vẫn được giữ. Chọn bản cần dùng.'});
 }
 restore(version:number,answers:ExamAnswers){
  if(answerKey(answers)===answerKey(this.state.answers))return;
  if(version===this.state.version)this.update({answers:{...answers},status:'dirty'});
  else this.update({answers:{...answers},status:'conflict',remote:{version:this.state.version,answers:{...this.acknowledged},savedAt:this.state.savedAt},message:'Bản nháp trong tab dựa trên phiên bản cũ. Chọn bản cần dùng trước khi tiếp tục.'});
 }
 chooseRemote(){const remote=this.state.remote;if(!remote||this.inFlight)return;this.acknowledged={...remote.answers};this.sent=undefined;this.update({...remote,answers:{...remote.answers},status:'saved',message:'',remote:undefined});}
 keepLocal(){const remote=this.state.remote;if(!remote||this.inFlight)return;this.acknowledged={...remote.answers};this.sent=undefined;this.update({version:remote.version,savedAt:remote.savedAt,status:'dirty',message:'',remote:undefined});}
 dispose(){this.disposed=true;}
}

type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'|'key'|'length'>;
export function examStorage():StorageLike|undefined{try{return window.sessionStorage;}catch{return undefined;}}
const prefix='lms_exam_draft:';
export const examDraftKey=(user:string,submission:string)=>prefix+encodeURIComponent(user)+':'+encodeURIComponent(submission);
export function loadExamDraft(storage:StorageLike|undefined,key:string,ids:string[]){
 try{
  if(!storage)throw new Error();const raw=storage.getItem(key);if(!raw)return {draft:null,notice:''};
  const data=JSON.parse(raw);
  if(data.format!==1||!Number.isSafeInteger(data.version)||data.version<0||!data.answers||Array.isArray(data.answers)||Object.keys(data.answers).length!==ids.length||!ids.every(id=>Object.hasOwn(data.answers,id)&&typeof data.answers[id]==='string'&&data.answers[id].length<=20000)){
   storage.removeItem(key);return {draft:null,notice:'Bản nháp trong tab không hợp lệ. Đang dùng bản máy chủ.'};
  }
  return {draft:{version:data.version as number,answers:data.answers as ExamAnswers},notice:'Đã mở bản nháp trong tab. Trạng thái lưu bên dưới cho biết dữ liệu đã lên máy chủ chưa.'};
 }catch{return {draft:null,notice:'Không đọc được bản nháp trong tab. Giữ trang mở cho đến khi máy chủ xác nhận lưu.'};}
}
export function persistExamDraft(storage:StorageLike|undefined,key:string,state:ExamDraftState){
 try{if(!storage)return false;if(state.status==='saved')storage.removeItem(key);else storage.setItem(key,JSON.stringify({format:1,version:state.version,answers:state.answers}));return true;}catch{return false;}
}
export function removeExamDraft(storage:StorageLike|undefined,key:string){try{storage?.removeItem(key);}catch{/* Keep server completion usable if browser storage is blocked. */}}
export function clearExamDrafts(storage=examStorage()){
 try{if(!storage)return;for(let index=storage.length-1;index>=0;index--){const key=storage.key(index);if(key?.startsWith(prefix)||key?.startsWith('lms_answers_'))storage.removeItem(key);}}catch{/* Session storage may be unavailable. */}
}

export type ExamClock={remainingMs:number;receivedAt:number};
export function anchorExamClock(deadline:string,serverNow:string,sentAt:number,receivedAt:number):ExamClock{
 const end=Date.parse(deadline),server=Date.parse(serverNow);
 if(!Number.isFinite(end)||!Number.isFinite(server)||!Number.isFinite(sentAt)||!Number.isFinite(receivedAt)||receivedAt<sentAt)throw new Error('Chưa đồng bộ được thời gian máy chủ. Hãy kiểm tra lại.');
 return {remainingMs:Math.max(0,end-server-(receivedAt-sentAt)/2),receivedAt};
}
export const examRemaining=(clock:ExamClock,now:number)=>Math.max(0,Math.ceil((clock.remainingMs-Math.max(0,now-clock.receivedAt))/1000));
