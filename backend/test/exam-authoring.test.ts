import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examDigest} from '../src/exam-authoring';
import {examSchema} from '../src/domain';
const questions=[{question_id:'11111111-1111-4111-8111-111111111111',points:1.25},{question_id:'22222222-2222-4222-8222-222222222222',points:2}];
const input={title:'Đề thử',duration_min:240,open_at:'2026-11-06T08:00:00+07:00',close_at:'2026-11-06T12:00:00+07:00',questions};
test('exam creation digest identifies equivalent instants but preserves order, points and schedule',()=>{
 assert.equal(examDigest(input),examDigest({...input,open_at:'2026-11-06T01:00:00Z',close_at:'2026-11-06T05:00:00Z'}));
 assert.notEqual(examDigest(input),examDigest({...input,questions:[...questions].reverse()}));assert.notEqual(examDigest(input),examDigest({...input,duration_min:239}));assert.notEqual(examDigest(input),examDigest({...input,questions:[{...questions[0],points:1.5},questions[1]]}));
});
test('authoring retains the existing limits and rejects duplicate questions or invalid windows',()=>{
 assert.equal(examSchema.safeParse(input).success,true);
 for(const body of [{...input,questions:[questions[0],questions[0]]},{...input,close_at:input.open_at},{...input,questions:[{...questions[0],points:0}]},{...input,duration_min:241}])assert.equal(examSchema.safeParse(body).success,false);
});
