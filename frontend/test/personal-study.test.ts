import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseLocation,courseUrl} from '../src/learning-state.ts';
import {draftKey,readDraft,writeDraft} from '../src/draft-store.ts';
test('personal study and membership tabs survive a reload without mixing resource selections',()=>{
 for(const tab of ['notes','wrong','members'])assert.deepEqual(courseLocation(courseUrl('course-id',{tab,lessonId:'11111111-1111-4111-8111-111111111111'})),{tab});
});
test('a new note draft restores its original request ID and source, but never into another account',()=>{
 const data=new Map<string,string>(),storage={getItem:(key:string)=>data.get(key)||null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}};
 const original={title:'',body:'',source:'course',request_id:'original-attempt',revision:'1'},edited={...original,title:'Ghi chú',body:'Nội dung chưa gửi',source:'lesson:source-id'};
 const key=draftKey('student','note:course:new');writeDraft(storage,key,original,edited,1000);
 const restored=readDraft(storage,key,{...original,request_id:'new-page-attempt'},1100,false);assert.equal(restored.values.request_id,'original-attempt');assert.equal(restored.values.source,'lesson:source-id');
 assert.equal(readDraft(storage,draftKey('other-student','note:course:new'),original,1100,false).values.body,'');
});
