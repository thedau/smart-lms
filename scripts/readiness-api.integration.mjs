import assert from 'node:assert/strict';
export async function testReadiness({request,teacher,student,outsider,base}){
 const t=teacher.access_token,s=student.access_token,o=outsider.access_token;let checks=0;
 const course=await request('/courses',{method:'POST',token:t,expected:201,body:{title:'Release readiness API'}});
 for(const token of [s,o])await request(`/courses/${course.id}/enroll`,{method:'POST',token,expected:201});
 const lesson=await request(`/courses/${course.id}/lessons`,{method:'POST',token:t,expected:201,body:{title:'Literal 100% readiness',topic:'Release',content:'Business content for search'}});
 const question=await request(`/courses/${course.id}/questions`,{method:'POST',token:t,expected:201,body:{type:'essay',topic:'Release',content:'Frozen before students start',rubric:'Full credit for correct explanation',status:'approved'}});
 const input={title:'Draft release exam',publication_state:'draft',duration_min:30,open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3600000).toISOString(),questions:[{question_id:question.id,points:10}]};
 const exam=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:input});assert.equal(exam.publication_state,'draft');assert.equal((await request(`/courses/${course.id}/exams`,{token:s})).length,0);checks++;
 await request(`/exams/${exam.id}/start`,{method:'POST',token:s,expected:409});await request(`/exams/${exam.id}/state`,{method:'POST',token:t,expected:201,body:{state:'published',expected_revision:0}});
 await request(`/questions/${question.id}`,{method:'PATCH',token:t,body:{content:'Edited bank after publication'}});
 const first=await request(`/exams/${exam.id}/start`,{method:'POST',token:s,expected:201}),second=await request(`/exams/${exam.id}/start`,{method:'POST',token:o,expected:201});assert.equal(first.questions[0].content,'Frozen before students start');assert.deepEqual(first.questions,second.questions);checks++;
 const submitted=await request(`/submissions/${first.id}/submit`,{method:'POST',token:s,expected:201,body:{expected_version:0,answers:[{question_id:question.id,answer_text:'Explanation'}]}}),aid=submitted.answers[0].id;
 // PostgreSQL must serialize both writers and reject the stale revision, without a second event.
 const race=await Promise.all([7,8].map(score=>fetch(base+`/answers/${aid}/grade`,{method:'PATCH',headers:{Authorization:`Bearer ${t}`,'Content-Type':'application/json'},body:JSON.stringify({score,feedback:'Concurrent review',reason:'First manual review',expected_revision:0})})));
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);for(const r of race)await r.text();checks++;
 const history=await request(`/answers/${aid}/grade-history`,{token:t});assert.equal(history.length,1);assert.equal(history[0].revision,1);checks++;
 await request(`/answers/${aid}/grade`,{method:'PATCH',token:t,expected:409,body:{score:9,expected_revision:0,reason:'Stale review'}});
 await request(`/answers/${aid}/grade`,{method:'PATCH',token:t,body:{score:9,expected_revision:1,reason:'Checked rubric again',feedback:'Official result'}});
 assert.equal((await request(`/answers/${aid}/grade-history`,{token:t})).length,2);checks++;
 await request(`/answers/${aid}/grade-history`,{token:s,expected:403});
 const found=await request('/search?q='+encodeURIComponent('100% readiness'),{token:s});assert.ok(found.items.some(item=>item.id===lesson.id));checks++;
 const next=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{...input,title:'Next exam',publication_state:'published'}});
 await request(`/courses/${course.id}/archive`,{method:'POST',token:t,expected:201,body:{archived:true,expected_version:0}});
 await request(`/exams/${next.id}/start`,{method:'POST',token:s,expected:409});assert.equal((await request(`/exams/${exam.id}/start`,{method:'POST',token:o,expected:201})).id,second.id);assert.equal((await request(`/submissions/${first.id}`,{token:s})).total_score,9);checks++;
 assert.ok(!(await request('/courses')).some(c=>c.id===course.id));checks++;
 assert.equal((await request('/search?q='+encodeURIComponent('100% readiness'),{token:s})).total,0);assert.equal((await request('/search?include_archived=true&q='+encodeURIComponent('100% readiness'),{token:s})).total,1);checks++;
 await request(`/courses/${course.id}/archive`,{method:'POST',token:t,expected:409,body:{archived:false,expected_version:0}});await request(`/courses/${course.id}/archive`,{method:'POST',token:t,expected:201,body:{archived:false,expected_version:1}});assert.equal((await request(`/courses/${course.id}`,{token:t})).enrollment_open,false);checks++;
 const account=await request('/auth/register',{method:'POST',expected:201,body:{email:`release-${crypto.randomUUID()}@example.test`,password:'TemporaryPass@123',full_name:'Security test'}});
 await request('/auth/logout-all',{method:'POST',token:account.access_token,expected:201});await request('/me',{token:account.access_token,expected:401});await request('/auth/refresh',{method:'POST',expected:401,body:{refresh_token:account.refresh_token}});
 return checks;
}
