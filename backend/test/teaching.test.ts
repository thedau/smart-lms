import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewAvailable} from '../src/teaching-common';
import {examSchema} from '../src/domain';

test('exam result release uses the server closing boundary and explicit manual publication',()=>{
 const close_at='2026-11-12T05:00:00.000Z',before=new Date('2026-11-12T04:59:59.999Z'),at=new Date(close_at);
 assert.equal(reviewAvailable({feedback_policy:'after_close',close_at},before),false);
 assert.equal(reviewAvailable({feedback_policy:'after_close',close_at},at),true);
 assert.equal(reviewAvailable({feedback_policy:'manual',close_at},at),false);
 assert.equal(reviewAvailable({feedback_policy:'manual',feedback_released_at:close_at},at),true);
 assert.equal(reviewAvailable({feedback_policy:'immediate',close_at},before),true);
 assert.equal(reviewAvailable({feedback_policy:'after_close',close_at:'invalid'},at),false);
 assert.equal(reviewAvailable({feedback_policy:'unexpected'},at),false);
});

test('new exams delay feedback by default and reject unknown release policies',()=>{
 const input={title:'Bài thi',duration_min:30,open_at:'2026-11-12T04:00:00Z',close_at:'2026-11-12T05:00:00Z',questions:[{question_id:'33333333-3333-4333-8333-333333333333',points:10}]};
 assert.equal(examSchema.parse(input).feedback_policy,'after_close');
 for(const feedback_policy of ['immediate','after_close','manual'])assert.equal(examSchema.parse({...input,feedback_policy}).feedback_policy,feedback_policy);
 assert.equal(examSchema.safeParse({...input,feedback_policy:'public'}).success,false);
});
