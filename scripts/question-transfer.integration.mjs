import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{QuestionImports1793836800001}=require('../backend/dist/db.js'),{importQuestionBank,exportQuestionBank,validateQuestionBank}=require('../backend/dist/question-transfer.js');
const database=await PGlite.create(),sql={query:async(text,params)=>(await database.query(text,params)).rows};
const uuid=n=>`44444444-4444-4444-8444-${String(n).padStart(12,'0')}`,teacher={id:uuid(1),role:'teacher'},student={id:uuid(2),role:'student'},admin={id:uuid(3),role:'admin'},course=uuid(10),otherCourse=uuid(11);
const mcq={type:'mcq',topic:'SQL_100%',content:'Tính nguyên tử là gì?',options:{A:'Cùng thành công',B:'Bỏ qua lỗi',C:'Một cột',D:'Không hoàn tác'},correct_answer:'A',explanation:'Một đơn vị thống nhất.'},essay={type:'essay',topic:'Database',content:'Nêu ví dụ cần giao dịch',rubric:'Tình huống, thao tác, hoàn tác.'};
const bank={format:'smart-lms-questions',version:1,questions:[mcq,essay]},filter={type:'all',status:'all',topic:''};
const transact=(user,cid,rid,input=bank,broken=false)=>database.transaction(tx=>importQuestionBank({query:async(text,params)=>{if(broken&&text.startsWith('UPDATE question_imports'))throw Error('Injected failure after insert');return (await tx.query(text,params)).rows;}},user,cid,rid,input));
let checks=0;
try{
 await database.exec(`CREATE TABLE users(id uuid PRIMARY KEY);CREATE TABLE courses(id uuid PRIMARY KEY,teacher_id uuid);CREATE TABLE questions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid,type text,topic text,content text,options jsonb,correct_answer text,rubric text,explanation text,status text,ai_generated boolean,document_id uuid,rubric_criteria jsonb NOT NULL DEFAULT '[]',created_at timestamptz DEFAULT now());`);
 for(const user of [teacher,student,admin])await sql.query('INSERT INTO users VALUES($1)',[user.id]);await sql.query('INSERT INTO courses VALUES($1,$3),($2,$3)',[course,otherCourse,teacher.id]);await new QuestionImports1793836800001().up({query:text=>database.exec(text)});
 assert.equal(validateQuestionBank(bank).valid,true);assert.equal((await sql.query('SELECT * FROM questions')).length,0);checks++;
 const first=await transact(teacher,course,uuid(20));assert.equal(first.count,2);const rows=await sql.query('SELECT * FROM questions');assert.ok(rows.every(q=>q.status==='draft'&&!q.ai_generated&&q.document_id===null));checks++;
 const replay=await transact(teacher,course,uuid(20));assert.equal(replay.replayed,true);assert.deepEqual(replay.question_ids,first.question_ids);assert.equal((await sql.query('SELECT * FROM questions')).length,2);checks++;
 await assert.rejects(transact(teacher,course,uuid(20),{...bank,questions:[mcq]}));await assert.rejects(transact(teacher,otherCourse,uuid(20)));checks++;
 await assert.rejects(transact(student,course,uuid(21)));await assert.rejects(transact({...teacher,id:uuid(99)},course,uuid(21)));checks++;
 await assert.rejects(transact(teacher,course,uuid(22),{...bank,questions:[mcq,{...essay,rubric:''}]}));assert.equal((await sql.query('SELECT * FROM questions')).length,2);assert.equal((await sql.query('SELECT * FROM question_imports')).length,1);checks++;
 await assert.rejects(transact(teacher,course,uuid(23),bank,true));assert.equal((await sql.query('SELECT * FROM questions')).length,2);assert.equal((await sql.query('SELECT * FROM question_imports')).length,1);checks++;
 const exported=JSON.parse(await exportQuestionBank(sql,course,filter));assert.equal(exported.questions.length,2);assert.equal(validateQuestionBank(exported).valid,true);assert.ok(exported.questions.every(q=>!('id'in q)&&!('status'in q)&&!('document_id'in q)));checks++;
 const literal=JSON.parse(await exportQuestionBank(sql,course,{...filter,topic:'SQL_100%',type:'mcq'}));assert.equal(literal.questions.length,1);await assert.rejects(exportQuestionBank(sql,course,{...filter,topic:'%'}));checks++;
 await transact(admin,otherCourse,uuid(24),exported);assert.equal((await sql.query('SELECT * FROM questions WHERE course_id=$1',[otherCourse])).length,2);checks++;
 await sql.query("UPDATE questions SET status='approved' WHERE id=$1",[first.question_ids[0]]);const approved=JSON.parse(await exportQuestionBank(sql,course,{...filter,status:'approved'}));assert.equal(approved.questions.length,1);checks++;
 await sql.query("INSERT INTO questions(course_id,type,topic,content,options,correct_answer,rubric,explanation,status,ai_generated) SELECT $1,'essay','Bulk','Nội dung '||n,'{}','','Tiêu chí','','draft',false FROM generate_series(1,101) n",[course]);await assert.rejects(exportQuestionBank(sql,course,filter));checks++;
 console.log(`PASS: ${checks} isolated question import, receipt, rollback and export checks`);
}finally{await database.close();}
