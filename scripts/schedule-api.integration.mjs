import assert from 'node:assert/strict';
export async function testSchedule({request,teacher,student,admin,outsider}){
 const t=teacher.access_token,s=student.access_token,a=admin.access_token,o=outsider.access_token;let checks=0;
 const from=new Date(Date.now()-86400000).toISOString(),to=new Date(Date.now()+7*86400000).toISOString(),query=new URLSearchParams({from,to});
 await request(`/schedule?${query}`,{expected:401});await request(`/schedule.ics?${query}`,{expected:401});
 await request('/schedule?from=bad&to=bad',{token:s,expected:400});await request(`/schedule?${query}&state=unknown`,{token:s,expected:400});
 await request(`/schedule?from=${encodeURIComponent(from)}&to=${encodeURIComponent(new Date(Date.now()+200*86400000).toISOString())}`,{token:s,expected:400});
 const course=await request('/courses',{method:'POST',token:t,expected:201,body:{title:'Schedule private class',visibility:'private'}});
 const question=await request(`/courses/${course.id}/questions`,{method:'POST',token:t,expected:201,body:{type:'mcq',topic:'Schedule',content:'Câu hỏi lịch',options:{A:'A',B:'B',C:'C',D:'D'},correct_answer:'A',status:'approved'}});
 const make=async(title,open)=>request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{title,duration_min:30,open_at:new Date(open).toISOString(),close_at:new Date(Date.now()+2*86400000).toISOString(),questions:[{question_id:question.id,points:10}]}});
 const open=await make('Lịch đang mở',Date.now()-60000),future=await make('Lịch ngày mai',Date.now()+86400000);
 query.set('course_id',course.id);query.set('limit','1');query.set('page','2');
 assert.equal((await request(`/schedule?${query}`,{token:o})).total,0);checks++;
 const teacherPage=await request(`/schedule?${query}`,{token:t});assert.equal(teacherPage.total,2);assert.equal(teacherPage.items.length,1);assert.ok(teacherPage.items.every(item=>item.submission_id===null));checks++;
 const invite=await request(`/courses/${course.id}/invite`,{method:'POST',token:t,expected:201,body:{expected_version:0}});await request('/courses/join',{method:'POST',token:s,expected:201,body:{code:invite.code}});
 assert.equal((await request(`/schedule?${query}`,{token:s})).total,2);assert.equal((await request(`/schedule?${query}`,{token:a})).total,2);checks++;
 const calendar=await request(`/schedule.ics?${query}`,{token:s,format:'csv'});assert.match(calendar.type,/text\/calendar/);assert.match(calendar.cache,/no-store/);assert.match(calendar.disposition,/attachment/);assert.equal((calendar.text.match(/BEGIN:VEVENT/g)||[]).length,2);assert.ok(calendar.text.includes(open.id)&&calendar.text.includes(future.id));assert.ok(!calendar.text.includes(invite.code)&&!calendar.text.includes('correct_answer'));checks++;
 const outsiderCalendar=await request(`/schedule.ics?${query}`,{token:o,format:'csv'});assert.ok(!outsiderCalendar.text.includes(open.id));checks++;
 const attempt=await request(`/exams/${open.id}/start`,{method:'POST',token:s,expected:201});query.set('page','1');query.set('state','in_progress');
 const inProgress=await request(`/schedule?${query}`,{token:s});assert.equal(inProgress.total,1);assert.equal(inProgress.items[0].submission_id,attempt.id);assert.equal(new Date(inProgress.items[0].deadline_at).getTime(),new Date(attempt.deadline_at).getTime());assert.ok(!JSON.stringify(inProgress).includes('correct_answer'));checks++;
 const ownCalendar=await request(`/schedule.ics?${query}`,{token:s,format:'csv'});assert.ok(ownCalendar.text.includes('DTEND:'+new Date(attempt.deadline_at).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')));checks++;
 await request(`/submissions/${attempt.id}/submit`,{method:'POST',token:s,expected:201,body:{expected_version:0,answers:[]}});assert.equal((await request(`/schedule?${query}`,{token:s})).total,0);query.set('state','graded');assert.equal((await request(`/schedule?${query}`,{token:s})).total,1);checks++;
 await request(`/courses/${course.id}/members/${student.user.id}`,{method:'DELETE',token:t});query.set('state','all');assert.equal((await request(`/schedule?${query}`,{token:s})).total,0);checks++;
 return checks;
}
