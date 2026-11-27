import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attemptSnapshot,shuffled} from '../src/exam-presentation';
import {scoreMcq,visibleQuestions} from '../src/domain';
import {examDigest} from '../src/exam-authoring';

const canonical=[{id:'q1',type:'mcq',points:3,content:'Question',options:{A:'One',B:'Two',C:'Three',D:'Four'},correct_answer:'B',explanation:'Reason'},{id:'q2',type:'essay',points:2,content:'Essay',options:{},correct_answer:'',rubric:'Criteria'}];
test('per-attempt permutations preserve content, point totals and correct option text without modifying the frozen source',()=>{
 const original=structuredClone(canonical),copy=attemptSnapshot(canonical,{shuffle_questions:true,shuffle_options:true},()=>0);
 assert.deepEqual(canonical,original);assert.deepEqual(copy.map((q:any)=>q.id),['q2','q1']);
 const mcq=copy.find((q:any)=>q.type==='mcq');assert.equal(mcq.options[mcq.correct_answer],'Two');assert.equal(scoreMcq(mcq.correct_answer,mcq.correct_answer,mcq.points),3);
 assert.deepEqual(Object.values(mcq.options).sort(),Object.values(canonical[0].options).sort());assert.deepEqual(Object.values(mcq.option_map).sort(),['A','B','C','D']);
 assert.equal(copy.reduce((sum:number,q:any)=>sum+q.points,0),5);assert.equal(copy[0].option_map,undefined);
});
test('student projections never include the original option mapping, and release policy controls answer keys',()=>{
 const copy=attemptSnapshot(canonical,{shuffle_options:true},()=>0);
 for(const show of [false,true])for(const q of visibleQuestions(copy,show))assert.equal('option_map' in q,false);
 assert.equal(visibleQuestions(copy)[0].correct_answer,undefined);assert.equal(visibleQuestions(copy)[0].explanation,undefined);
 assert.equal(visibleQuestions(copy,true)[0].correct_answer,copy[0].correct_answer);
});
test('shuffle options are independent, disabled defaults preserve old attempts and creation receipts',()=>{
 assert.deepEqual(attemptSnapshot(canonical,{}),canonical);
 const ordered=attemptSnapshot(canonical,{shuffle_options:true},()=>0);assert.deepEqual(ordered.map((q:any)=>q.id),['q1','q2']);
 const questionsOnly=attemptSnapshot(canonical,{shuffle_questions:true},()=>0);assert.deepEqual(questionsOnly[1].options,canonical[0].options);assert.equal(questionsOnly[1].option_map,undefined);
 const input:any={title:'Exam',duration_min:20,open_at:'2026-11-27T01:00:00Z',close_at:'2026-11-27T02:00:00Z',questions:[{question_id:'q1',points:3}]};
 assert.equal(examDigest(input),examDigest({...input,shuffle_questions:false,shuffle_options:false}));assert.notEqual(examDigest(input),examDigest({...input,shuffle_options:true}));assert.notEqual(examDigest(input),examDigest({...input,shuffle_questions:true}));
});
test('Fisher–Yates uses bounded indices, accepts identity permutations and rejects invalid random sources',()=>{
 assert.deepEqual(shuffled([1,2,3],n=>n-1),[1,2,3]);assert.deepEqual(shuffled([],()=>0),[]);
 for(const bad of [-1,1.5,NaN,3])assert.throws(()=>shuffled([1,2,3],()=>bad));
 assert.throws(()=>attemptSnapshot([{...canonical[0],options:{A:'Only one'}}],{shuffle_options:true}));
});
