import {test} from 'node:test';
import assert from 'node:assert/strict';
import {draftKey,readDraft,writeDraft} from '../src/draft-store.ts';
import {examPayload,localExamTime,moveExamQuestion,readExamSelection,type ExamValues} from '../src/exam-authoring-state.ts';
const first='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
const initial:ExamValues={shuffle_questions:'false',shuffle_options:'false',title:'Đề mới',duration_min:'20',open_at:'2026-11-06T08:00',close_at:'2026-11-06T10:00',questions:JSON.stringify([{question_id:first,points:1.25},{question_id:second,points:2}]),request_id:first,revision:'0'};
test('shuffle switches are opt-in and keep the two choices independent in saved authoring drafts',()=>{
 assert.equal('shuffle_options' in examPayload(initial),false);
 const values={...initial,shuffle_questions:'true',shuffle_options:'false'};
 assert.equal(examPayload(values).shuffle_questions,true);assert.equal('shuffle_options' in examPayload(values),false);
 assert.equal(examPayload({...values,shuffle_options:'true'}).shuffle_options,true);
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)||null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}},key=draftKey('teacher','shuffle');
 writeDraft(storage,key,initial,values,1000);assert.equal(readDraft(storage,key,initial,1100,false).values.shuffle_questions,'true');
});
test('exam order changes preserve points and do not mutate the original selection',()=>{
 const selected=readExamSelection(initial.questions),moved=moveExamQuestion(selected,1,-1);assert.equal(moved[0].question_id,second);assert.equal(moved[0].points,2);assert.equal(selected[0].question_id,first);assert.deepEqual(moveExamQuestion(selected,0,-1),selected);
 assert.deepEqual(readExamSelection(JSON.stringify([{question_id:first,points:1},{question_id:first,points:2}])),[]);
});
test('temporary empty points remain editable but cannot be submitted',()=>{
 const value={...initial,questions:JSON.stringify([{question_id:first,points:0}])};assert.equal(readExamSelection(value.questions).length,1);assert.throws(()=>examPayload(value));assert.throws(()=>examPayload({...initial,close_at:initial.open_at}));assert.equal(examPayload(initial).questions[0].points,1.25);
});
test('local datetime fields round trip exact server instants including milliseconds',()=>{
 const instant='2026-11-06T01:02:03.456Z';assert.equal(new Date(localExamTime(instant)).toISOString(),instant);assert.equal(localExamTime('invalid'),'');assert.equal(examPayload(initial).open_at,new Date(initial.open_at).toISOString());
});
test('exam drafts retain the creation receipt and ordered points; editing detects a stale revision',()=>{
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)||null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}},key=draftKey('teacher','course:course:exam:new:new');
 const changed={...initial,title:'Đề đã nhập',questions:JSON.stringify(readExamSelection(initial.questions).reverse())};writeDraft(storage,key,initial,changed,1000);
 const restored=readDraft(storage,key,{...initial,request_id:second},1100,false);assert.equal(restored.values.request_id,first);assert.equal(readExamSelection(restored.values.questions)[0].question_id,second);
 assert.equal(readDraft(storage,draftKey('other','course:course:exam:new:new'),initial,1100,false).values.title,initial.title);
 const edit=draftKey('teacher','course:course:exam:edit:exam');writeDraft(storage,edit,initial,changed,1000);assert.equal(readDraft(storage,edit,{...initial,revision:'1'},1100,true).values.title,initial.title);
});
