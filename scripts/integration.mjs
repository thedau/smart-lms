import {testClassroomScale} from './classroom-scale-api.integration.mjs';
import {testSecurityPerformance} from './security-performance-api.integration.mjs';
import {testWorkflows} from './workflows-api.integration.mjs';
import {testTeaching} from './teaching-api.integration.mjs';
import {testReadiness} from './readiness-api.integration.mjs';
import assert from 'node:assert/strict';
import {testClassroom} from './classroom-api.integration.mjs';
import {testPersonalStudy} from './personal-study-api.integration.mjs';
import {testSchedule} from './schedule-api.integration.mjs';
import {testQuestionTransfer} from './question-transfer-api.integration.mjs';
import {testCourseProgress} from './course-progress-api.integration.mjs';
import {testExamAuthoring} from './exam-authoring-api.integration.mjs';
const base = process.env.TEST_API_URL || 'http://127.0.0.1:3000/api/v1';
let checks = 0;
let requestCount=0,windowStarted=performance.now();
async function request(path, { token, method = 'GET', body, expected = 200,format='json' } = {}) {
  // Existing journeys explicitly retain immediate review; dedicated teaching tests cover delayed release.
  if(method==='POST'&&/^\/courses\/[^/]+\/exams$/.test(path)&&body&&body.feedback_policy===undefined)body={...body,feedback_policy:'immediate'};
  // Exercise the normal API rate limit without retrying mutations after a 429.
  if(requestCount>=100){await new Promise(resolve=>setTimeout(resolve,Math.max(0,61000-(performance.now()-windowStarted))));requestCount=0;windowStarted=performance.now();}
  requestCount++;
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = format==='csv'?{text:await response.text(),type:response.headers.get('content-type')||'',disposition:response.headers.get('content-disposition')||'',cache:response.headers.get('cache-control')||''}:await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  checks++;
  return data;
}
const health = await request('/health');
assert.ok(health);
const login = email => request('/auth/login', { method: 'POST', body: { email, password: 'Demo@12345' }, expected: 201 });
const teacher = await login('teacher@smartlms.local');
const student = await login('student@smartlms.local');
const t = teacher.access_token, s = student.access_token;
await request('/ai/provider-status',{token:s,expected:403});
await request('/ai/provider-status',{token:t,expected:403});
const admin=await login('admin@smartlms.local');
const a=admin.access_token;
for(const token of [s,t]){
 for(const path of ['/admin/dashboard','/admin/users','/admin/courses'])await request(path,{token,expected:403});
 await request('/users/'+student.user.id+'/role',{token,method:'PATCH',body:{role:'admin'},expected:403});
}
await request('/admin/dashboard',{expected:401});
const adminSummary=await request('/admin/dashboard',{token:a});
assert.equal(adminSummary.users.total,adminSummary.users.admins+adminSummary.users.teachers+adminSummary.users.students);checks++;
assert.ok(!JSON.stringify(adminSummary).includes('password_hash'));checks++;
const teacherList=await request('/admin/users?role=teacher&limit=1',{token:a});
assert.equal(teacherList.items.length,1);assert.equal(teacherList.items[0].role,'teacher');checks++;
const literalSearch=await request('/admin/users?q=%25',{token:a});assert.equal(literalSearch.total,0);checks++;
await request('/admin/users?page=0',{token:a,expected:400});
await request('/users/'+admin.user.id+'/role',{token:a,method:'PATCH',body:{role:'student'},expected:400});
const providerStatus=await request('/ai/provider-status',{token:admin.access_token});
assert.equal(providerStatus.configured.embedding_provider,'demo');assert.ok(!JSON.stringify(providerStatus).includes('GEMINI_API_KEY'));checks++;
assert.ok(Array.isArray(providerStatus.recent_failures));checks++;
await request('/me', { token: s });
await request('/users', { token: s, expected: 403 });
const course = await request('/courses', { method: 'POST', token: t, body: { title: `Integration ${Date.now()}`, description: 'Khóa học kiểm thử tự động' }, expected: 201 });
await request(`/courses/${course.id}/lessons`, { token: s, expected: 403 });
await request(`/courses/${course.id}/enroll`, { method: 'POST', token: s, expected: 201 });
await request(`/courses/${course.id}/lessons`, { token: s });
await request(`/courses/${course.id}/questions`, { token: s, expected: 403 });
const q = await request(`/courses/${course.id}/questions`, { method: 'POST', token: t, body: { type: 'mcq', topic: 'AWS', content: 'Dịch vụ nào lưu đối tượng?', options: { A: 'S3', B: 'EC2', C: 'RDS', D: 'IAM' }, correct_answer: 'A', explanation: 'S3 là object storage', status: 'approved' }, expected: 201 });
const exam = await request(`/courses/${course.id}/exams`, { method: 'POST', token: t, body: { title: 'Kiểm tra tích hợp', duration_min: 10, open_at: new Date(Date.now() - 60000).toISOString(), close_at: new Date(Date.now() + 3600000).toISOString(), questions: [{ question_id: q.id, points: 10 }] }, expected: 201 });
const attempt = await request(`/exams/${exam.id}/start`, { method: 'POST', token: s, expected: 201 });
assert.ok(!JSON.stringify(attempt).includes('correct_answer'), 'Không lộ đáp án trước nộp'); checks++;
await request(`/questions/${q.id}`, {method:'PATCH',token:t,body:{correct_answer:'B'}});
assert.equal(attempt.draft_version,0);assert.ok(Number.isFinite(Date.parse(attempt.server_now)));checks++;
const draftBody={expected_version:0,answers:[{question_id:q.id,answer_text:'B'}]};
await request(`/submissions/${attempt.id}/answers`,{method:'PATCH',token:s,expected:409,body:{answers:draftBody.answers}});
const savedDraft=await request(`/submissions/${attempt.id}/answers`,{method:'PATCH',token:s,body:draftBody});
assert.equal(savedDraft.draft_version,1);assert.ok(savedDraft.draft_saved_at);checks++;
await request(`/submissions/${attempt.id}/answers`,{method:'PATCH',token:s,expected:409,body:draftBody});
const competing=await Promise.all(['A','B'].map(answer_text=>fetch(`${base}/submissions/${attempt.id}/answers`,{method:'PATCH',headers:{Authorization:`Bearer ${s}`,'Content-Type':'application/json'},body:JSON.stringify({expected_version:1,answers:[{question_id:q.id,answer_text}]})})));
assert.deepEqual(competing.map(response=>response.status).sort(),[200,409]);checks++;
const winner=competing.findIndex(response=>response.status===200),draftAfterRace=await request(`/submissions/${attempt.id}`,{token:s});
assert.equal(draftAfterRace.draft_version,2);assert.equal(draftAfterRace.draft_answers[0].answer_text,['A','B'][winner]);checks++;
await request(`/submissions/${attempt.id}/submit`,{method:'POST',token:s,expected:409,body:{expected_version:1,answers:draftBody.answers}});
const submitted = await request(`/submissions/${attempt.id}/submit`, { method: 'POST', token: s, body: { expected_version:2,answers: [{ question_id: q.id, answer_text: 'A' }] }, expected: 201 });
assert.equal(Number(submitted.total_score), 10); checks++;
const repeated = await request(`/submissions/${attempt.id}/submit`, { method: 'POST', token: s, body: { answers: [{ question_id: q.id, answer_text: 'B' }] }, expected: 201 });
assert.equal(Number(repeated.total_score), 10, 'Nộp lại không đổi điểm'); checks++;
await request(`/courses/${course.id}/stats`, { token: t });
await request(`/courses/${course.id}/learning-path`, { token: s });
// Upload, durable worker jobs, retrieval isolation and teacher-reviewed essay grading.
async function jobDone(id, token=t) {
  for(let attempt=0;attempt<30;attempt++){
    const job=await request(`/ai/jobs/${id}`,{token});
    if(job.status==='failed')throw new Error(job.error);
    if(job.status==='done')return job;
    await new Promise(resolve=>setTimeout(resolve,600));
  }
  throw new Error('Worker job timed out');
}
const form=new FormData();
form.append('file',new Blob(['Amazon S3 lưu trữ đối tượng trong bucket. Tài liệu học tập cần bật Block Public Access. Pre-signed URL cho phép tải file private trong thời gian ngắn. Amazon RDS quản lý PostgreSQL trong private subnet. Security Group chỉ cho phép backend kết nối cơ sở dữ liệu.'],{type:'text/plain'}),'aws-integration.txt');
const uploadResponse=await fetch(`${base}/courses/${course.id}/documents`,{method:'POST',headers:{Authorization:`Bearer ${t}`},body:form});
assert.equal(uploadResponse.status,202);checks++;
const doc=await uploadResponse.json();await jobDone(doc.job_id);
await request(`/documents/${doc.id}/retry`,{method:'POST',token:s,expected:403});
await request(`/documents/${doc.id}/retry`,{method:'POST',token:t,expected:409});
const invalidForm=new FormData();invalidForm.append('file',new Blob(['test'],{type:'text/plain'}),'too-short.txt');
const invalidUpload=await fetch(`${base}/courses/${course.id}/documents`,{method:'POST',headers:{Authorization:`Bearer ${t}`},body:invalidForm});
assert.equal(invalidUpload.status,202);checks++;
const invalidDoc=await invalidUpload.json();
async function expectFailedJob(id){
 for(let attempt=0;attempt<30;attempt++){
  const job=await request(`/ai/jobs/${id}`,{token:t});
  if(job.status==='failed')return job;
  await new Promise(resolve=>setTimeout(resolve,600));
 }
 throw new Error('Expected failed document job');
}
await expectFailedJob(invalidDoc.job_id);
const retry=await request(`/documents/${invalidDoc.id}/retry`,{method:'POST',token:t,expected:202});
assert.equal(retry.document_id,invalidDoc.id);assert.notEqual(retry.job_id,invalidDoc.job_id);checks++;
await expectFailedJob(retry.job_id);
const afterRetry=await request(`/courses/${course.id}/documents`,{token:t});
assert.equal(afterRetry.filter(d=>d.filename==='too-short.txt').length,1,'Retry keeps the original document instead of uploading duplicates');checks++;
const quiz=await request('/ai/quiz-jobs',{method:'POST',token:t,expected:202,body:{course_id:course.id,document_id:doc.id,count:2,topic:'AWS'}});
await request(`/ai/jobs/${quiz.job_id}`,{token:s,expected:403});
const generated=await jobDone(quiz.job_id);assert.equal(generated.result.questions.length,2);checks++;
assert.ok(generated.result.questions.every(q=>q.status==='draft'));checks++;
// Students read only enrolled course material and generate private practice, never official questions.
const outsider=await request('/auth/register',{method:'POST',expected:201,body:{email:`practice-outsider-${Date.now()}@example.test`,password:'Test-only-Password-123',full_name:'Practice isolation test'}});
const study=await request(`/documents/${doc.id}/study`,{token:s});
assert.ok(study.text.includes('Amazon S3'));assert.ok(!('embedding' in study));checks++;
await request(`/documents/${doc.id}/study`,{token:outsider.access_token,expected:403});
await request(`/documents/${doc.id}/study`,{expected:401});
const beforePractice=await request(`/courses/${course.id}/questions`,{token:t});
await request('/ai/practice-jobs',{method:'POST',token:outsider.access_token,expected:403,body:{course_id:course.id,document_id:doc.id}});
await request('/ai/practice-jobs',{method:'POST',token:t,expected:403,body:{course_id:course.id,document_id:doc.id}});
await request('/ai/practice-jobs',{method:'POST',token:s,expected:400,body:{course_id:course.id,document_id:doc.id,count:11}});
await request('/ai/practice-jobs',{method:'POST',token:s,expected:409,body:{course_id:course.id,document_id:'22b92064-d7c4-44c2-a00f-16ef6a62be1d'}});
await request('/ai/quiz-jobs',{method:'POST',token:s,expected:403,body:{course_id:course.id,document_id:doc.id}});
const otherCourse=await request('/courses',{method:'POST',token:t,expected:201,body:{title:'Document boundary test'}});
// Assignment and role updates are enforced on the server, including existing access tokens.
const newTeacher=await request('/auth/register',{method:'POST',expected:201,body:{email:`teacher-role-${Date.now()}@example.test`,password:'Test-only-Password-123',full_name:'Assigned teacher test',role:'admin'}});
assert.equal(newTeacher.user.role,'student','Registration cannot choose a privileged role');checks++;
await request(`/admin/courses/${otherCourse.id}/teacher`,{method:'PATCH',token:a,body:{teacher_id:newTeacher.user.id},expected:400});
await request(`/users/${newTeacher.user.id}/role`,{method:'PATCH',token:a,body:{role:'teacher'}});
const assigned=await request(`/admin/courses/${otherCourse.id}/teacher`,{method:'PATCH',token:a,body:{teacher_id:newTeacher.user.id}});
assert.equal(assigned.teacher_id,newTeacher.user.id);checks++;
await request(`/admin/courses/${otherCourse.id}/teacher`,{method:'PATCH',token:t,body:{teacher_id:teacher.user.id},expected:403});
await request(`/courses/${otherCourse.id}/lessons`,{method:'POST',token:t,body:{title:'Unauthorized lesson',topic:'Roles',content:'Denied',order_no:1},expected:403});
await request(`/courses/${course.id}/lessons`,{token:newTeacher.access_token,expected:403});
const assignedDashboard=await request('/dashboard',{token:newTeacher.access_token});
assert.equal(assignedDashboard.role,'teacher');assert.ok(assignedDashboard.courses.every(c=>c.teacher_id===newTeacher.user.id));checks++;
await request(`/users/${newTeacher.user.id}/role`,{method:'PATCH',token:a,body:{role:'student'},expected:409});
await request(`/admin/courses/${otherCourse.id}/teacher`,{method:'PATCH',token:a,body:{teacher_id:teacher.user.id}});
await request(`/users/${newTeacher.user.id}/role`,{method:'PATCH',token:a,body:{role:'student'}});
await request(`/courses/${otherCourse.id}/lessons`,{method:'POST',token:newTeacher.access_token,body:{title:'Former teacher denied',topic:'Roles',content:'Denied',order_no:1},expected:403});
await request(`/courses/${course.id}/learning-path`,{token:t,expected:403});
const adminCourses=await request('/admin/courses?q=Document%20boundary&limit=1',{token:a});
assert.equal(adminCourses.items[0].id,otherCourse.id);checks++;
await request(`/courses/${otherCourse.id}/enroll`,{method:'POST',token:s,expected:201});
await request('/ai/practice-jobs',{method:'POST',token:s,expected:409,body:{course_id:otherCourse.id,document_id:doc.id}});
const practice=await request('/ai/practice-jobs',{method:'POST',token:s,expected:202,body:{course_id:course.id,document_id:doc.id,count:2,topic:'AWS'}});
await request(`/ai/jobs/${practice.job_id}`,{token:outsider.access_token,expected:403});
await request(`/ai/jobs/${practice.job_id}`,{token:t,expected:403});
const practiceDone=await jobDone(practice.job_id,s);
assert.equal(practiceDone.result.is_practice,true);assert.equal(practiceDone.result.document.id,doc.id);checks++;
assert.equal(practiceDone.result.questions.length,2);
assert.ok(practiceDone.result.questions.every(q=>q.correct_answer&&q.explanation));checks++;
const afterPractice=await request(`/courses/${course.id}/questions`,{token:t});
assert.deepEqual(afterPractice,beforePractice,'Private practice does not change the teacher question bank');checks++;
await request(`/courses/${course.id}/questions`,{token:s,expected:403});
const answer=await request('/ai/chat',{method:'POST',token:s,body:{course_id:course.id,message:'Amazon S3 bucket private là gì?'}});
assert.ok(answer.sources.some(source=>source.document_id===doc.id));checks++;

// Chat histories are private even to other course members and administrators.
const sessions=await request(`/courses/${course.id}/chat-sessions`,{token:s});
assert.ok(sessions.items.some(session=>session.id===answer.session_id));checks++;
assert.ok(!(await request(`/courses/${course.id}/chat-sessions`,{token:t})).items.some(session=>session.id===answer.session_id));checks++;
await request(`/courses/${course.id}/chat-sessions`,{token:outsider.access_token,expected:403});
await request(`/courses/${course.id}/chat-sessions?limit=101`,{token:s,expected:400});
const history=await request(`/ai/chat-sessions/${answer.session_id}/messages?course_id=${course.id}`,{token:s});
assert.deepEqual(history.items.map(message=>message.role),['user','assistant']);assert.equal(history.items[1].provider,'demo');checks++;
for(const token of [t,a,outsider.access_token])await request(`/ai/chat-sessions/${answer.session_id}/messages`,{token,expected:404});
await request(`/ai/chat-sessions/${answer.session_id}/messages?course_id=${otherCourse.id}`,{token:s,expected:404});
const oneMessage=await request(`/ai/chat-sessions/${answer.session_id}/messages?limit=1`,{token:s});
assert.equal(oneMessage.items[0].role,'assistant');assert.ok(oneMessage.next_cursor);checks++;
const olderMessage=await request(`/ai/chat-sessions/${answer.session_id}/messages?limit=1&before=${oneMessage.next_cursor}`,{token:s});
assert.equal(olderMessage.items[0].role,'user');assert.equal(olderMessage.next_cursor,null);checks++;
await request('/ai/chat',{method:'POST',token:t,expected:403,body:{course_id:course.id,session_id:answer.session_id,message:'Read another user chat'}});
await request('/ai/chat',{method:'POST',token:s,expected:403,body:{course_id:otherCourse.id,session_id:answer.session_id,message:'Mix course context'}});
const turnId=crypto.randomUUID(),followup={course_id:course.id,session_id:answer.session_id,message:'Giải thích ví dụ về ý trên.',request_id:turnId};
const followupAnswer=await request('/ai/chat',{method:'POST',token:s,body:followup});
const repeatedChat=await request('/ai/chat',{method:'POST',token:s,body:followup});
assert.deepEqual(repeatedChat,followupAnswer);checks++;
const continued=await request(`/ai/chat-sessions/${answer.session_id}/messages`,{token:s});assert.equal(continued.items.length,4);checks++;
await request('/ai/chat',{method:'POST',token:s,expected:409,body:{...followup,message:'Different content with the same request ID'}});
await request(`/courses/${course.id}/enroll`,{method:'DELETE',token:s});
await request(`/ai/chat-sessions/${answer.session_id}/messages`,{token:s,expected:403});
await request(`/courses/${course.id}/chat-sessions`,{token:s,expected:403});
await request(`/courses/${course.id}/enroll`,{method:'POST',token:s,expected:201});

const download=await request(`/documents/${doc.id}/download`,{token:s});
const content=await fetch(new URL(download.url,base));assert.equal(content.status,200);assert.ok((await content.text()).includes('Amazon S3'));checks++;
// Preview serves original PDF bytes only after checking enrollment or course ownership.
function samplePdf(){
 const text='Cloud computing provides infrastructure, platforms and software as services.';
 const stream=`BT /F1 14 Tf 30 120 Td (${text}) Tj ET`;
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let pdf='%PDF-1.4\n';const offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(pdf.length);pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`;}
 const xref=pdf.length;pdf+=`xref\n0 6\n0000000000 65535 f \n`+offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;return pdf;
}
const originalPdf=samplePdf(),pdfForm=new FormData();pdfForm.append('file',new Blob([originalPdf],{type:'application/pdf'}),'preview-test.pdf');
const pdfUploaded=await fetch(`${base}/courses/${course.id}/documents`,{method:'POST',headers:{Authorization:`Bearer ${t}`},body:pdfForm});assert.equal(pdfUploaded.status,202);checks++;
const pdfDoc=await pdfUploaded.json();
for(const token of [s,t,a]){const preview=await fetch(`${base}/documents/${pdfDoc.id}/preview`,{headers:{Authorization:`Bearer ${token}`}});assert.equal(preview.status,200);assert.equal(preview.headers.get('content-type'),'application/pdf');assert.equal(preview.headers.get('cache-control'),'private, no-store');assert.ok(preview.headers.get('content-disposition').startsWith('inline;'));assert.equal(await preview.text(),originalPdf);checks++;}
await request(`/documents/${pdfDoc.id}/preview`,{expected:401});
await request(`/documents/${pdfDoc.id}/preview`,{token:outsider.access_token,expected:403});
await request(`/documents/${doc.id}/preview`,{token:s,expected:415});
const essay=await request(`/courses/${course.id}/questions`,{method:'POST',token:t,expected:201,body:{type:'essay',topic:'AWS',content:'Bảo vệ dữ liệu như thế nào?',rubric:'S3 private, IAM Role, RDS private subnet',correct_answer:'S3 private, IAM Role',status:'approved'}});
const essayExam=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{title:'Tự luận',duration_min:10,open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3600000).toISOString(),questions:[{question_id:essay.id,points:5}]}});
const essayAttempt=await request(`/exams/${essayExam.id}/start`,{method:'POST',token:s,expected:201});
const essaySubmission=await request(`/submissions/${essayAttempt.id}/submit`,{method:'POST',token:s,expected:201,body:{expected_version:essayAttempt.draft_version,answers:[{question_id:essay.id,answer_text:'Dùng S3 private và IAM Role, RDS private subnet.'}]}});
const grade=await request('/ai/grade-jobs',{method:'POST',token:t,expected:202,body:{submission_id:essayAttempt.id}});await jobDone(grade.job_id);
const suggested=await request(`/submissions/${essayAttempt.id}`,{token:t});assert.ok(suggested.answers[0].ai_suggestion);assert.equal(suggested.answers[0].score,null);checks++;
await request(`/answers/${essaySubmission.answers[0].id}/grade`,{method:'PATCH',token:s,body:{score:5},expected:403});
const marked=await request(`/answers/${essaySubmission.answers[0].id}/grade`,{method:'PATCH',token:t,body:{score:4,feedback:'Giảng viên xác nhận'}});assert.equal(Number(marked.total_score),4);checks++;
const again=await request('/ai/grade-jobs',{method:'POST',token:t,expected:202,body:{submission_id:essayAttempt.id}});await jobDone(again.job_id);
const preserved=await request(`/submissions/${essayAttempt.id}`,{token:s});assert.equal(preserved.answers[0].graded_by,'teacher');assert.equal(Number(preserved.total_score),4);checks++;
const classroomAssertions=await testClassroom({request,course,otherCourse,exam,essay,teacher,student,admin,outsider});
checks+=classroomAssertions;
const personalAssertions=await testPersonalStudy({request,teacher,student,admin,outsider,course,otherCourse,doc,exam});
checks+=personalAssertions;
const scheduleAssertions=await testSchedule({request,teacher,student,admin,outsider});
checks+=scheduleAssertions;
const transferAssertions=await testQuestionTransfer({request,teacher,student,admin,outsider,course,otherCourse});
checks+=transferAssertions;
const progressAssertions=await testCourseProgress({request,teacher,student,admin,outsider,course,otherCourse});
checks+=progressAssertions;
const authoringAssertions=await testExamAuthoring({request,teacher,student,admin,outsider});
checks+=authoringAssertions;
// Keep the short deadline scenario inside one rate-limit window.
if(requestCount>90){await new Promise(resolve=>setTimeout(resolve,Math.max(0,61000-(performance.now()-windowStarted))));requestCount=0;windowStarted=performance.now();}
// The server accepts the last saved draft and ignores answers received after close_at.
const timed=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{title:'Hạn server',duration_min:1,open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3000).toISOString(),questions:[{question_id:q.id,points:10}]}});
const timedAttempt=await request(`/exams/${timed.id}/start`,{method:'POST',token:s,expected:201});
await request(`/submissions/${timedAttempt.id}/answers`,{method:'PATCH',token:s,body:{expected_version:timedAttempt.draft_version,answers:[{question_id:q.id,answer_text:'B'}]}});
await new Promise(resolve=>setTimeout(resolve,3200));
const late=await request(`/submissions/${timedAttempt.id}/submit`,{method:'POST',token:s,expected:201,body:{answers:[{question_id:q.id,answer_text:'A'}]}});assert.equal(Number(late.total_score),10);checks++;
await request(`/submissions/${timedAttempt.id}/answers`,{method:'PATCH',token:s,expected:409,body:{answers:[]}});
const rotated = await request('/auth/refresh', { method: 'POST', body: { refresh_token: student.refresh_token }, expected: 201 });
assert.ok(rotated.access_token); checks++;
await request('/auth/refresh', { method: 'POST', body: { refresh_token: student.refresh_token }, expected: 401 });
checks+=await testReadiness({request,teacher,student,outsider,base});
checks+=await testTeaching({request,teacher,student,outsider,base});
checks+=await testWorkflows({request,teacher,student,outsider,base});
checks+=await testSecurityPerformance({request,base,course,doc});
checks+=await testClassroomScale({request,base,teacher,course,doc});
console.log(`PASS ${checks} integration checks (API + database). Course test: ${course.id}`);
