import assert from 'node:assert/strict';
export async function testCourseProgress({request,teacher,student,admin,outsider,course,otherCourse}){
 const t=teacher.access_token,s=student.access_token,a=admin.access_token,o=outsider.access_token;let checks=0;
 course=await request('/courses',{method:'POST',token:t,expected:201,body:{title:'Progress integration class'}});await request(`/courses/${course.id}/enroll`,{method:'POST',token:s,expected:201});
 const root=`/courses/${course.id}/progress`,detail=`${root}/${student.user.id}`;
 for(const token of [s,o]){await request(root,{token,expected:403});await request(root+'.csv',{token,expected:403});await request(detail,{token,expected:403});}
 await request(root,{expected:401});await request(root+'?stage=unsafe',{token:t,expected:400});await request(root+'?limit=0',{token:t,expected:400});
 const before=await request(root,{token:t});assert.equal(before.summary.students,1);assert.equal(before.summary.total_lessons,0);assert.equal(before.items[0].stage,'no_lessons');assert.equal(before.items[0].lesson_percent,null);checks++;
 const lesson=await request(`/courses/${course.id}/lessons`,{method:'POST',token:t,expected:201,body:{title:'Theo dõi tiến độ',topic:'SQL',content:'Bài giảng mẫu',order_no:1}});
 const untouched=await request(root,{token:a});assert.equal(untouched.items[0].stage,'not_started');assert.equal(untouched.items[0].completed_lessons,0);checks++;
 await request(`/lessons/${lesson.id}/complete`,{method:'POST',token:s,expected:201});
 const done=await request(root+'?stage=complete',{token:t});assert.equal(done.total,1);assert.equal(done.items[0].completed_lessons,1);assert.equal(done.items[0].lesson_percent,100);assert.ok(done.items[0].last_completed_at);assert.ok(!JSON.stringify(done).includes('password_hash'));checks++;
 const rows=await request(detail+'?status=completed',{token:t});assert.equal(rows.items[0].id,lesson.id);assert.equal(rows.items[0].completed,true);checks++;
 assert.equal((await request(detail+'?status=incomplete',{token:t})).total,0);await request(`${root}/${outsider.user.id}`,{token:t,expected:404});
 await request(`/courses/${otherCourse.id}/progress/${outsider.user.id}`,{token:a,expected:404});
 await request(`/users/${outsider.user.id}/role`,{method:'PATCH',token:a,body:{role:'teacher'}});await request(root,{token:o,expected:403});await request(root+'.csv',{token:o,expected:403});await request(detail,{token:o,expected:403});await request(`/users/${outsider.user.id}/role`,{method:'PATCH',token:a,body:{role:'student'}});
 const csv=await request(root+'.csv?page=2&limit=1&stage=complete',{token:t,format:'csv'});assert.match(csv.type,/text\/csv/);assert.match(csv.cache,/no-store/);assert.match(csv.disposition,/attachment/);assert.ok(csv.text.includes(student.user.full_name));assert.equal(csv.text.split('\r\n').filter(Boolean).length,2);checks++;
 await request(`/courses/${course.id}/enroll`,{method:'DELETE',token:s});assert.equal((await request(root,{token:t})).total,0);await request(detail,{token:t,expected:404});await request(`/courses/${course.id}/enroll`,{method:'POST',token:s,expected:201});assert.equal((await request(root,{token:t})).items[0].completed_lessons,1);checks++;
 await request(`/lessons/${lesson.id}`,{method:'DELETE',token:t});assert.equal((await request(root,{token:t})).items[0].stage,'no_lessons');checks++;
 return checks;
}
