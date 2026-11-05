import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearEditorDrafts} from '../src/draft-store.ts';
import {clearQuestionImportRequest,QUESTION_FILE_LIMIT,questionImportRequest,readQuestionFile,sampleQuestionBank} from '../src/question-transfer-state.ts';
const storage=()=>{const data=new Map<string,string>();return {get length(){return data.size;},key:(index:number)=>[...data.keys()][index]||null,getItem:(key:string)=>data.get(key)||null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}};};
const first='11111111-1111-4111-8111-111111111111',next='22222222-2222-4222-8222-222222222222';
test('question files accept UTF-8 BOM but reject malformed and oversized files before sending',()=>{
 assert.deepEqual(readQuestionFile('\uFEFF'+JSON.stringify(sampleQuestionBank)),sampleQuestionBank);assert.throws(()=>readQuestionFile('{bad'));assert.throws(()=>readQuestionFile('ế'.repeat(QUESTION_FILE_LIMIT/2)));
});
test('import receipt survives reloads, stays scoped and is cleared after success or logout',()=>{
 const saved=storage();assert.equal(questionImportRequest(saved,'teacher','course','digest',first,1000).requestId,first);
 const reloaded=questionImportRequest(saved,'teacher','course','digest',next,2000);assert.equal(reloaded.requestId,first);assert.equal(reloaded.reused,true);
 assert.equal(questionImportRequest(saved,'other','course','digest',next,2000).requestId,next);assert.equal(questionImportRequest(saved,'teacher','other','digest',next,2000).requestId,next);assert.equal(questionImportRequest(saved,'teacher','course','changed',next,2000).requestId,next);
 clearQuestionImportRequest(saved,'teacher','course','digest');assert.equal(questionImportRequest(saved,'teacher','course','digest',next,3000).requestId,next);
 clearEditorDrafts(saved);assert.equal(saved.length,0);
});
test('blocked, invalid and expired storage returns an explicit persistence result',()=>{
 const saved=storage();questionImportRequest(saved,'teacher','course','digest',first,1000);assert.equal(questionImportRequest(saved,'teacher','course','digest',next,1000+86400000).requestId,next);
 const blocked={getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');},removeItem:()=>{throw Error('blocked');}};assert.equal(questionImportRequest(blocked,'teacher','course','digest',first).persisted,false);assert.equal(questionImportRequest(undefined,'teacher','course','digest',first).requestId,first);
});
