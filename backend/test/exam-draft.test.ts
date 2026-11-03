import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkDraftVersion,lockExamDraft} from '../src/exam-draft';
test('exam writes require a matching server revision, including revision zero',()=>{
 assert.doesNotThrow(()=>checkDraftVersion(0,0));assert.throws(()=>checkDraftVersion(1,0));assert.throws(()=>checkDraftVersion(0,undefined));
});
test('deadline is checked using a separate timestamp taken after the row lock',async()=>{
 const calls:string[]=[],clock='2026-11-03T01:00:01Z';
 const tx={query:async(sql:string)=>{calls.push(sql);return sql.includes('FOR UPDATE')?[{id:'11111111-1111-4111-8111-111111111111',student_id:'student'}]:[{server_now:clock}];}};
 const result=await lockExamDraft(tx as any,'11111111-1111-4111-8111-111111111111','student');
 assert.equal(result.server_now,clock);assert.ok(calls[0].endsWith('FOR UPDATE'));assert.ok(!calls[0].includes('clock_timestamp'));assert.equal(calls[1],'SELECT clock_timestamp() AS server_now');
});
