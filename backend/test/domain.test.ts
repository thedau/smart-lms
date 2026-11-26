import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateDeadline, chunkText, documentText, priority, questionSchema, scoreMcq, submissionSchema, visibleQuestions } from '../src/domain';

test('grading and deadline use server rules', () => {
 assert.equal(scoreMcq('A','a',2.5),2.5);
 assert.equal(scoreMcq('A','',2.5),0);
 const now=new Date('2026-10-23T10:00:00Z');
 assert.equal(calculateDeadline(now,30,new Date('2026-10-23T10:10:00Z')).toISOString(),'2026-10-23T10:10:00.000Z');
});
test('student question projection excludes secret fields',()=>{
 const q={id:'x',type:'essay',rubric:'secret',correct_answer:'secret',explanation:'secret'};
 const safe=visibleQuestions([q])[0];
 for(const key of ['rubric','correct_answer','explanation'])assert.ok(!(key in safe));
 assert.equal(visibleQuestions([q],true)[0].rubric,'secret');
});
test('question validation rejects invalid MCQ and essays without rubric',()=>{
 const q={type:'mcq',topic:'AWS',content:'Question',options:{A:'a',B:'b',C:'c',D:'d'},correct_answer:'A'};
 assert.ok(questionSchema.safeParse(q).success);
 assert.ok(!questionSchema.safeParse({...q,correct_answer:'Z'}).success);
 assert.ok(!questionSchema.safeParse({...q,type:'essay',rubric:''}).success);
});
test('duplicate submission answers are rejected',()=>{
 const answer={question_id:'22b92064-d7c4-44c2-a00f-16ef6a62be1d',answer_text:'A'};
 assert.ok(!submissionSchema.safeParse({answers:[answer,answer]}).success);
});
test('learning thresholds and overlapping chunks',()=>{
 assert.equal(priority(null),'new');assert.equal(priority(59.9),'high');assert.equal(priority(60),'medium');assert.equal(priority(80),'medium');assert.equal(priority(80.1),'low');
 const chunks=chunkText('abcdefghijklmnopqrstuvwxyz',10,2);
 assert.equal(chunks[0].slice(-2),chunks[1].slice(0,2));
});

test('document reading reconstructs overlapping Vietnamese chunks without losing or duplicating text',()=>{
 const text=('Điện toán đám mây cung cấp tài nguyên theo yêu cầu.\n').repeat(200).trim();
 assert.equal(documentText(chunkText(text)),text);
 assert.equal(documentText([]),'');
 assert.equal(documentText(['Nội dung thứ nhất.','Nội dung độc lập.']),'Nội dung thứ nhất.Nội dung độc lập.');
});
