import {test} from 'node:test';
import assert from 'node:assert/strict';
import {anchorExamClock,clearExamDrafts,examDraftKey,examRemaining,ExamDraftSaver,loadExamDraft,persistExamDraft,type ExamAnswers} from '../src/exam-state.ts';
const savedAt='2026-11-03T00:00:00Z';
const initial={version:0,answers:{q:''},savedAt:null};
function deferred<T>(){let resolve!:(value:T)=>void,reject!:(error:Error)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}

test('only one save is in flight and edits made during it are saved with the next revision',async()=>{
 const gate=deferred<{draft_version:number;draft_saved_at:string}>(),calls:{answers:ExamAnswers;version:number}[]=[];
 const saver=new ExamDraftSaver(initial,async(answers,version)=>{calls.push({answers,version});return version===0?gate.promise:{draft_version:version+1,draft_saved_at:savedAt};},()=>{});
 saver.edit('q','A');const first=saver.flush();saver.edit('q','B');assert.equal(saver.flush(),first);assert.equal(calls.length,1);
 gate.resolve({draft_version:1,draft_saved_at:savedAt});await first;
 assert.equal(saver.state.status,'dirty');assert.equal(calls[0].answers.q,'A');assert.equal(saver.state.answers.q,'B');
 await saver.flush();assert.deepEqual(calls.map(call=>call.version),[0,1]);assert.equal(saver.state.status,'saved');assert.equal(calls[1].answers.q,'B');
});
test('an ambiguous save is reconciled without overwriting a newer edit or saving the same snapshot again',async()=>{
 let calls=0;const saver=new ExamDraftSaver(initial,async()=>{calls++;throw Error('Connection lost after commit');},()=>{});
 saver.edit('q','A');await saver.flush();assert.equal(saver.state.status,'error');
 saver.edit('q','B');saver.reconcile({version:1,answers:{q:'A'},savedAt});
 assert.equal(saver.state.version,1);assert.equal(saver.state.answers.q,'B');assert.equal(saver.state.status,'dirty');assert.equal(calls,1);
});
test('retry verifies a lost acknowledgement and never auto-replays a failed write',async()=>{
 let calls=0;const saver=new ExamDraftSaver(initial,async()=>{calls++;throw Error('timeout');},()=>{});
 saver.edit('q','A');await saver.flush();await saver.flush();assert.equal(calls,1);
 saver.reconcile({version:1,answers:{q:'A'},savedAt});assert.equal(saver.state.status,'saved');await saver.flush();assert.equal(calls,1);
});
test('a remote change preserves local work and requires an explicit conflict choice',async()=>{
 const saver=new ExamDraftSaver(initial,async(_,version)=>({draft_version:version+1,draft_saved_at:savedAt}),()=>{});
 saver.edit('q','local');saver.reconcile({version:1,answers:{q:'other tab'},savedAt});
 assert.equal(saver.state.status,'conflict');assert.equal(saver.state.answers.q,'local');assert.equal(await saver.flush(),false);
 saver.keepLocal();await saver.flush();assert.equal(saver.state.version,2);assert.equal(saver.state.answers.q,'local');
 saver.edit('q','another local');saver.reconcile({version:3,answers:{q:'latest remote'},savedAt});saver.chooseRemote();
 assert.equal(saver.state.answers.q,'latest remote');assert.equal(saver.state.status,'saved');
});
test('an old browser draft cannot silently overlay the newer server version',()=>{
 const saver=new ExamDraftSaver({version:4,answers:{q:'server'},savedAt},async()=>{throw Error('must not save');},()=>{});
 saver.restore(2,{q:'old tab'});assert.equal(saver.state.status,'conflict');assert.equal(saver.state.remote?.answers.q,'server');
});
test('a clean page accepts a newer server draft, while a disposed page ignores late replies',async()=>{
 const gate=deferred<{draft_version:number;draft_saved_at:string}>();let changes=0;
 const saver=new ExamDraftSaver(initial,()=>gate.promise,()=>{changes++;});
 saver.reconcile({version:2,answers:{q:'another device'},savedAt});assert.equal(saver.state.answers.q,'another device');
 saver.edit('q','new');const pending=saver.flush(),before=changes;saver.dispose();gate.resolve({draft_version:3,draft_saved_at:savedAt});await pending;assert.equal(changes,before);
});
test('invalid acknowledgements remain unconfirmed and older server responses never roll back a revision',async()=>{
 const saver=new ExamDraftSaver(initial,async()=>({draft_version:0,draft_saved_at:savedAt}),()=>{});
 saver.edit('q','A');await saver.flush();assert.equal(saver.state.status,'error');
 const newer=new ExamDraftSaver({version:3,answers:{q:'A'},savedAt},async()=>{throw Error();},()=>{});
 newer.reconcile(initial);assert.equal(newer.state.version,3);assert.equal(newer.state.answers.q,'A');assert.equal(newer.state.status,'error');
});
test('a synchronous transport failure releases the save slot so a verified retry can proceed',async()=>{
 let fail=true,calls=0;const saver=new ExamDraftSaver(initial,(_,version)=>{calls++;if(fail)throw Error('transport failed before returning a promise');return Promise.resolve({draft_version:version+1,draft_saved_at:savedAt});},()=>{});
 saver.edit('q','A');await saver.flush();assert.equal(saver.pending,null);
 saver.reconcile(initial);fail=false;await saver.flush();assert.equal(calls,2);assert.equal(saver.state.status,'saved');
});
test('server countdown uses monotonic elapsed time and rejects invalid clock responses',()=>{
 const clock=anchorExamClock('2026-11-03T00:01:00Z',savedAt,100,300);
 assert.equal(examRemaining(clock,300),60);assert.equal(examRemaining(clock,10300),50);assert.equal(examRemaining(clock,999999),0);
 assert.equal(examRemaining(clock,100),60);
 assert.throws(()=>anchorExamClock('bad',savedAt,0,1));assert.throws(()=>anchorExamClock(savedAt,savedAt,2,1));
});
test('exam cache validates question IDs and is isolated, cleared after acknowledgement and on logout',()=>{
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)||null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);},key:(index:number)=>[...data.keys()][index]||null,get length(){return data.size;}};
 const key=examDraftKey('student','submission');
 const state={...initial,answers:{q:'my answer'},status:'dirty' as const,message:''};
 assert.equal(persistExamDraft(storage,key,state),true);assert.equal(loadExamDraft(storage,key,['q']).draft?.answers.q,'my answer');
 assert.equal(loadExamDraft(storage,examDraftKey('another student','submission'),['q']).draft,null);
 assert.equal(loadExamDraft(storage,key,['foreign question']).draft,null);
 persistExamDraft(storage,key,state);persistExamDraft(storage,key,{...state,status:'saved'});assert.equal(data.size,0);
 persistExamDraft(storage,key,state);data.set('lms_answers_old','legacy');data.set('unrelated','keep');clearExamDrafts(storage);assert.deepEqual([...data.keys()],['unrelated']);
 assert.equal(persistExamDraft(undefined,key,state),false);assert.ok(loadExamDraft(undefined,key,['q']).notice);
});
