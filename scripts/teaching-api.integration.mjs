import assert from 'node:assert/strict';
export async function testTeaching({request,teacher,student,outsider,base}){
 const t=teacher.access_token,s=student.access_token,o=outsider.access_token;let checks=0;
 const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},check=v=>{assert.ok(v);checks++;},uuid=()=>crypto.randomUUID();
 const course=await request('/courses',{token:t,method:'POST',expected:201,body:{title:'Teaching concurrent API'}}),cid=course.id;
 await request(`/courses/${cid}/enroll`,{token:s,method:'POST',expected:201});
 const lesson=await request(`/courses/${cid}/lessons`,{token:t,method:'POST',expected:201,body:{title:'API lesson',topic:'Transactions',content:'SQL transactions preserve all changes atomically.'}});
 const question=await request(`/courses/${cid}/questions`,{token:t,method:'POST',expected:201,body:{type:'mcq',topic:'Transactions',content:'Which choice is correct?',options:{A:'Rollback',B:'Ignore',C:'Delete',D:'Nothing'},correct_answer:'A',explanation:'SECRET REVIEW EXPLANATION',status:'approved'}});
 const exam=await request(`/courses/${cid}/exams`,{token:t,method:'POST',expected:201,body:{title:'Delayed review API',duration_min:15,feedback_policy:'after_close',open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3600000).toISOString(),questions:[{question_id:question.id,points:10}]}});
 const attempt=await request(`/exams/${exam.id}/start`,{token:s,method:'POST',expected:201}),result=await request(`/submissions/${attempt.id}/submit`,{token:s,method:'POST',expected:201,body:{expected_version:0,answers:[{question_id:question.id,answer_text:'A'}]}});
 eq(result.total_score,null);eq(result.feedback_available,false);check(!JSON.stringify(result).includes('SECRET REVIEW'));eq((await request('/grade-appeals/eligibility?answer_id='+result.answers[0].id,{token:s})).eligible,false);
 const a=await request(`/courses/${cid}/assignments`,{token:t,method:'POST',expected:201,body:{title:'Concurrent assignment',description:'Write and upload evidence',due_at:new Date(Date.now()+1800000).toISOString(),close_at:new Date(Date.now()+3600000).toISOString(),max_score:10,publication_state:'published',allow_resubmit:true,request_id:uuid()}});
 const race=async(path,method,bodies,token=t)=>{
  const results=await Promise.all(bodies.map(body=>fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)})));
  const values=[];for(const response of results)values.push({status:response.status,body:await response.json()});return values;
 };
 let concurrent=await race(`/assignments/${a.id}/mine`,'PATCH',['First version','Competing version'].map(text_answer=>({text_answer,expected_revision:0})),s);eq(concurrent.map(r=>r.status).sort(),[200,409]);
 let mine=await request(`/assignments/${a.id}/mine`,{token:s});eq(mine.submission.revision,1);
 const uploadId=uuid(),upload=async(name,bytes,revision=1,rid=uploadId,token=s)=>{const form=new FormData();form.append('file',new Blob([bytes],{type:'text/plain'}),name);form.append('request_id',rid);form.append('expected_revision',String(revision));const r=await fetch(base+`/assignments/${a.id}/files`,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form});return {status:r.status,body:await r.json()};};
 const file=await upload('evidence.txt','Personal assignment evidence');eq(file.status,201);eq((await upload('evidence.txt','Personal assignment evidence')).body.id,file.body.id);eq((await upload('evidence.txt','Different bytes')).status,409);eq((await upload('bad.pdf','Not a real PDF',2,uuid())).status,400);eq((await upload('large.txt',new Uint8Array(10*1024*1024+1),2,uuid())).status,413);
 await request(`/assignment-files/${file.body.id}/download`,{token:o,expected:403});
 const download=await fetch(base+`/assignment-files/${file.body.id}/download`,{headers:{Authorization:`Bearer ${s}`}});eq(download.status,200);eq(await download.text(),'Personal assignment evidence');eq(download.headers.get('cache-control'),'no-store');
 concurrent=await race(`/assignments/${a.id}/submit`,'POST',[{expected_revision:2},{expected_revision:2}],s);eq(concurrent.map(r=>r.status).sort(),[201,409]);mine=await request(`/assignments/${a.id}/mine`,{token:s});eq(mine.attempts.length,1);check(!JSON.stringify(mine).includes('storage_key'));
 const sid=mine.submission.id;
 await request(`/assignments/${a.id}/mine`,{token:s,method:'PATCH',body:{text_answer:'PRIVATE UNFINISHED DRAFT',expected_revision:3}});
 const official=await request(`/assignment-submissions/${sid}`,{token:t});check(official.submission.text_answer!=='PRIVATE UNFINISHED DRAFT');eq(official.submission.status,'submitted');

 concurrent=await race(`/assignment-submissions/${sid}/grade`,'PATCH',[7,8].map(score=>({score,feedback:'Concurrent grade',reason:'Rubric review',expected_attempt_no:1,expected_grade_revision:0})));eq(concurrent.map(r=>r.status).sort(),[200,409]);mine=await request(`/assignments/${a.id}/mine`,{token:s});eq(mine.grade_history.length,1);eq(mine.submission.grade_revision,1);eq(mine.unsubmitted_draft.text_answer,'PRIVATE UNFINISHED DRAFT');check(mine.submission.text_answer!=='PRIVATE UNFINISHED DRAFT');
 await request(`/assignment-submissions/${sid}`,{token:o,expected:403});await request(`/assignments/${a.id}/mine`,{token:s,method:'PATCH',expected:409,body:{text_answer:'Edit after grading',expected_revision:3}});
 const appealBody={assignment_submission_id:sid,reason:'Please compare the rubric with submitted evidence.',expected_grade_revision:1};
 concurrent=await race('/grade-appeals','POST',[appealBody,appealBody],s);check(concurrent.some(r=>r.status===201));check(concurrent.every(r=>[201,409].includes(r.status)));const appealId=concurrent.find(r=>r.status===201).body.id;
 eq((await request(`/courses/${cid}/appeals`,{token:s})).total,1);await request(`/grade-appeals/${appealId}`,{token:o,expected:403});
 concurrent=await race(`/grade-appeals/${appealId}/decision`,'POST',[9,10].map(score=>({status:'accepted',score,feedback:'Reviewed rubric',decision:'Recognized the evidence after careful review.',expected_revision:0,expected_grade_revision:1})));eq(concurrent.map(r=>r.status).sort(),[201,409]);mine=await request(`/assignments/${a.id}/mine`,{token:s});eq(mine.grade_history.length,2);eq(mine.submission.grade_revision,2);
 await request(`/courses/${cid}/grade-scheme`,{token:t,method:'POST',expected:400,body:{expected_revision:0,pass_score:50,items:[{kind:'assignment',id:a.id,weight:99.99}]}});
 await request(`/courses/${cid}/grade-scheme`,{token:t,method:'POST',expected:201,body:{expected_revision:0,pass_score:50,items:[{kind:'assignment',id:a.id,weight:60},{kind:'exam',id:exam.id,weight:40}]}});
 let final=await request(`/courses/${cid}/final-grades`,{token:s});eq(final.items.length,1);eq(final.items[0].final_score,null);eq(final.items[0].components.find(c=>c.kind==='exam').score,null);
 await request(`/exams/${exam.id}/feedback`,{token:t,method:'POST',expected:201,body:{policy:'manual',release:true,expected_revision:0}});final=await request(`/courses/${cid}/final-grades`,{token:s});eq(final.items[0].final_score,mine.submission.score*6+40);
 const threadBody={title:'Concurrent lesson question',body:'How do transactions guarantee consistency?',lesson_id:lesson.id,request_id:uuid()};
 concurrent=await race(`/courses/${cid}/discussions`,'POST',[threadBody,threadBody],s);eq(concurrent.map(r=>r.status).sort(),[201,201]);eq(concurrent[0].body.id,concurrent[1].body.id);const tid=concurrent[0].body.id;
 concurrent=await race(`/discussions/${tid}`,'PATCH',[{pinned:true,expected_revision:0},{locked:true,expected_revision:0}]);eq(concurrent.map(r=>r.status).sort(),[200,409]);
 await request(`/discussions/${tid}`,{token:s,method:'PATCH',expected:403,body:{pinned:true,expected_revision:1}});const thread=await request(`/discussions/${tid}`,{token:s});eq(thread.thread.revision,1);
 await request('/notifications/read-all',{token:s,method:'POST',expected:201});eq((await request('/notifications/count',{token:s})).unread_count,0);check((await request('/notifications/count',{token:t})).unread_count>0);
 return checks;
}
