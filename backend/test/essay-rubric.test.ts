import {test} from 'node:test';
import assert from 'node:assert/strict';
import {essayGrade,rubricCriteriaSchema} from '../src/essay-rubric';
test('rubric grade scales to exam points, rounds cents and keeps the question maximum',()=>{
 const question={points:5,rubric_criteria:[{id:'a',label:'A',max_score:3},{id:'b',label:'B',max_score:6}]};
 assert.equal(essayGrade(question,{criteria_scores:[{id:'b',score:1},{id:'a',score:1}]}).score,1.11);
 assert.equal(essayGrade(question,{criteria_scores:[{id:'a',score:3},{id:'b',score:6}]}).score,5);
 assert.equal(essayGrade({...question,points:0.005},{criteria_scores:[{id:'a',score:3},{id:'b',score:6}]}).score,0.005);
});
test('legacy total-only grading remains valid and rejects non-finite or unsupported component scores',()=>{
 assert.equal(essayGrade({points:5},{score:4}).score,4);
 for(const score of [NaN,Infinity,-1,6])assert.throws(()=>essayGrade({points:5},{score}));
 assert.throws(()=>essayGrade({points:5},{score:4,criteria_scores:[{id:'fake',score:1}]}));
});
test('rubric authoring rejects duplicate IDs, invalid labels, zero maxima and excess precision',()=>{
 const base={id:'a',label:'Nội dung',max_score:6};assert.ok(rubricCriteriaSchema.safeParse([base]).success);
 for(const rows of [[base,base],[{...base,max_score:0}],[{...base,max_score:0.001}],[{...base,label:'bad\u0000label'}],Array.from({length:11},(_,i)=>({...base,id:String(i)}))])assert.ok(!rubricCriteriaSchema.safeParse(rows).success);
});
