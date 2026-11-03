import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{saveExamDraft}=require('../backend/dist/exam-draft.js');
const database=await PGlite.create(),user='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222',qid='33333333-3333-4333-8333-333333333333';
let checks=0;
const save=(body,owner=user)=>database.transaction(async tx=>saveExamDraft({query:async(sql,params)=>(await tx.query(sql,params)).rows},sid,owner,body));
const current=async()=>(await database.query('SELECT * FROM submissions')).rows[0];
try{
 await database.exec(`CREATE TABLE submissions(id uuid PRIMARY KEY,student_id uuid,status text,deadline_at timestamptz,snapshot jsonb,draft_answers jsonb DEFAULT '[]',draft_version integer DEFAULT 0,draft_saved_at timestamptz);`);
 await database.query("INSERT INTO submissions(id,student_id,status,deadline_at,snapshot) VALUES($1,$2,'in_progress',now()+interval '1 hour',$3)",[sid,user,JSON.stringify([{id:qid}])]);
 const answers=[{question_id:qid,answer_text:'B'}];
 await assert.rejects(save({answers}));assert.equal((await current()).draft_version,0);checks++;
 await assert.rejects(save({answers,expected_version:0},qid));assert.equal((await current()).draft_version,0);checks++;
 await assert.rejects(save({answers:[{question_id:user,answer_text:'outside snapshot'}],expected_version:0}));checks++;
 const result=await save({answers,expected_version:0});assert.equal(result.draft_version,1);assert.ok(result.draft_saved_at);assert.ok(result.server_now);checks++;
 await assert.rejects(save({answers:[{question_id:qid,answer_text:'late old write'}],expected_version:0}));assert.equal((await current()).draft_answers[0].answer_text,'B');checks++;
 await save({answers:[{question_id:qid,answer_text:'latest'}],expected_version:1});assert.equal((await current()).draft_version,2);checks++;
 await database.exec("UPDATE submissions SET deadline_at=now()-interval '1 second'");await assert.rejects(save({answers,expected_version:2}));assert.equal((await current()).draft_version,2);checks++;
 await database.exec("UPDATE submissions SET deadline_at=now()+interval '1 hour',status='submitted'");await assert.rejects(save({answers,expected_version:2}));assert.equal((await current()).draft_answers[0].answer_text,'latest');checks++;
 console.log(`PASS: ${checks} isolated exam draft revision, ownership and deadline checks`);
}finally{await database.close();}
