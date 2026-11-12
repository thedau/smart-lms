import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rubricGrade,checkRubric} from '../src/rubric';
test('criterion totals use decimal points and reject incomplete or inconsistent grades',()=>{
 const rubric=[{id:'a',label:'Nội dung',max_score:0.1},{id:'b',label:'Trình bày',max_score:0.2}];
 checkRubric(rubric,0.3);assert.equal(rubricGrade(rubric,[{id:'a',score:0.1},{id:'b',score:0.2}],0.3).score,0.3);
 assert.throws(()=>rubricGrade(rubric,[{id:'a',score:0.1}],0.1));assert.throws(()=>rubricGrade(rubric,[{id:'a',score:0.1},{id:'b',score:0.3}],0.4));assert.throws(()=>rubricGrade(rubric,[{id:'a',score:0.1},{id:'b',score:0.2}],0.2));
 assert.throws(()=>checkRubric(rubric,1));assert.equal(rubricGrade([],undefined,8).score,8);
});
