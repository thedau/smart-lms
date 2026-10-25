import assert from 'node:assert/strict';
const base = process.env.TEST_API_URL || 'http://127.0.0.1:3000/api/v1';
let checks = 0;
async function request(path, { token, method = 'GET', body, expected = 200 } = {}) {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await response.json();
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
const submitted = await request(`/submissions/${attempt.id}/submit`, { method: 'POST', token: s, body: { answers: [{ question_id: q.id, answer_text: 'A' }] }, expected: 201 });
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
const download=await request(`/documents/${doc.id}/download`,{token:s});
const content=await fetch(new URL(download.url,base));assert.equal(content.status,200);assert.ok((await content.text()).includes('Amazon S3'));checks++;
const essay=await request(`/courses/${course.id}/questions`,{method:'POST',token:t,expected:201,body:{type:'essay',topic:'AWS',content:'Bảo vệ dữ liệu như thế nào?',rubric:'S3 private, IAM Role, RDS private subnet',correct_answer:'S3 private, IAM Role',status:'approved'}});
const essayExam=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{title:'Tự luận',duration_min:10,open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3600000).toISOString(),questions:[{question_id:essay.id,points:5}]}});
const essayAttempt=await request(`/exams/${essayExam.id}/start`,{method:'POST',token:s,expected:201});
const essaySubmission=await request(`/submissions/${essayAttempt.id}/submit`,{method:'POST',token:s,expected:201,body:{answers:[{question_id:essay.id,answer_text:'Dùng S3 private và IAM Role, RDS private subnet.'}]}});
const grade=await request('/ai/grade-jobs',{method:'POST',token:t,expected:202,body:{submission_id:essayAttempt.id}});await jobDone(grade.job_id);
const suggested=await request(`/submissions/${essayAttempt.id}`,{token:t});assert.ok(suggested.answers[0].ai_suggestion);assert.equal(suggested.answers[0].score,null);checks++;
await request(`/answers/${essaySubmission.answers[0].id}/grade`,{method:'PATCH',token:s,body:{score:5},expected:403});
const marked=await request(`/answers/${essaySubmission.answers[0].id}/grade`,{method:'PATCH',token:t,body:{score:4,feedback:'Giảng viên xác nhận'}});assert.equal(Number(marked.total_score),4);checks++;
const again=await request('/ai/grade-jobs',{method:'POST',token:t,expected:202,body:{submission_id:essayAttempt.id}});await jobDone(again.job_id);
const preserved=await request(`/submissions/${essayAttempt.id}`,{token:s});assert.equal(preserved.answers[0].graded_by,'teacher');assert.equal(Number(preserved.total_score),4);checks++;
// The server accepts the last saved draft and ignores answers received after close_at.
const timed=await request(`/courses/${course.id}/exams`,{method:'POST',token:t,expected:201,body:{title:'Hạn server',duration_min:1,open_at:new Date(Date.now()-60000).toISOString(),close_at:new Date(Date.now()+3000).toISOString(),questions:[{question_id:q.id,points:10}]}});
const timedAttempt=await request(`/exams/${timed.id}/start`,{method:'POST',token:s,expected:201});
await request(`/submissions/${timedAttempt.id}/answers`,{method:'PATCH',token:s,body:{answers:[{question_id:q.id,answer_text:'B'}]}});
await new Promise(resolve=>setTimeout(resolve,3200));
const late=await request(`/submissions/${timedAttempt.id}/submit`,{method:'POST',token:s,expected:201,body:{answers:[{question_id:q.id,answer_text:'A'}]}});assert.equal(Number(late.total_score),10);checks++;
await request(`/submissions/${timedAttempt.id}/answers`,{method:'PATCH',token:s,expected:409,body:{answers:[]}});
const rotated = await request('/auth/refresh', { method: 'POST', body: { refresh_token: student.refresh_token }, expected: 201 });
assert.ok(rotated.access_token); checks++;
await request('/auth/refresh', { method: 'POST', body: { refresh_token: student.refresh_token }, expected: 401 });
console.log(`PASS ${checks} integration checks (API + database). Course test: ${course.id}`);
