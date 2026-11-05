import assert from 'node:assert/strict';
export async function testQuestionTransfer({request,teacher,student,admin,outsider,course,otherCourse}){
 const t=teacher.access_token,s=student.access_token,a=admin.access_token,o=outsider.access_token;let checks=0;
 const mcq={type:'mcq',topic:'Transfer_100%',content:'Nhập tệp có tạo câu đã duyệt không?',options:{A:'Có',B:'Không',C:'Luôn xóa câu cũ',D:'Tự đổi điểm'},correct_answer:'B',explanation:'Câu nhập là bản nháp.'},essay={type:'essay',topic:'Transfer',content:'Mô tả bước kiểm tra câu nhập',rubric:'Đọc nội dung, đáp án và duyệt.'},bank={format:'smart-lms-questions',version:1,questions:[mcq,essay]};
 const previewPath=`/courses/${course.id}/questions/import/preview`,importPath=`/courses/${course.id}/questions/import`,exportPath=`/courses/${course.id}/questions/export`;
 for(const token of [s,o]){await request(previewPath,{method:'POST',token,expected:403,body:bank});await request(exportPath,{token,expected:403});await request(importPath,{method:'POST',token,expected:403,body:{request_id:crypto.randomUUID(),bank}});}
 await request(exportPath,{expected:401});
 const before=(await request(`/courses/${course.id}/questions`,{token:t})).length;
 const preview=await request(previewPath,{method:'POST',token:t,expected:201,body:bank});assert.equal(preview.valid,true);assert.equal(preview.mcq,1);assert.equal(preview.essay,1);checks++;
 assert.equal((await request(`/courses/${course.id}/questions`,{token:t})).length,before);checks++;
 const bad=await request(previewPath,{method:'POST',token:t,expected:201,body:{...bank,questions:[mcq,{...essay,rubric:''}]}});assert.equal(bad.valid,false);assert.ok(bad.errors.some(message=>message.includes('Câu 2')));checks++;
 const rid=crypto.randomUUID();await request(importPath,{method:'POST',token:t,expected:400,body:{request_id:rid,bank:{...bank,questions:[mcq,{...essay,rubric:''}]}}});
 await request(importPath,{method:'POST',token:t,expected:400,body:{request_id:crypto.randomUUID(),bank:{...bank,questions:[{...mcq,status:'approved',document_id:crypto.randomUUID()}]}}});
 const result=await request(importPath,{method:'POST',token:t,expected:201,body:{request_id:rid,bank:preview.bank}});assert.equal(result.count,2);assert.equal(result.replayed,false);checks++;
 const replay=await request(importPath,{method:'POST',token:t,expected:201,body:{request_id:rid,bank:preview.bank}});assert.equal(replay.replayed,true);assert.deepEqual(replay.question_ids,result.question_ids);checks++;
 await request(importPath,{method:'POST',token:t,expected:409,body:{request_id:rid,bank:{...bank,questions:[mcq]}}});await request(`/courses/${otherCourse.id}/questions/import`,{method:'POST',token:t,expected:409,body:{request_id:rid,bank}});
 const after=await request(`/courses/${course.id}/questions`,{token:t});assert.equal(after.length,before+2);assert.ok(after.filter(q=>result.question_ids.includes(q.id)).every(q=>q.status==='draft'&&!q.ai_generated&&q.document_id===null));checks++;
 const exported=await request(`${exportPath}?status=draft&type=mcq&topic=Transfer_100%25`,{token:t,format:'csv'});assert.match(exported.type,/application\/json/);assert.match(exported.disposition,/attachment/);assert.match(exported.cache,/no-store/);const file=JSON.parse(exported.text);assert.equal(file.questions.length,1);assert.equal(file.questions[0].correct_answer,'B');assert.ok(!('id'in file.questions[0])&&!('status'in file.questions[0]));checks++;
 const adminPreview=await request(`/courses/${otherCourse.id}/questions/import/preview`,{method:'POST',token:a,expected:201,body:file});assert.equal(adminPreview.valid,true);await request(`/courses/${otherCourse.id}/questions/import`,{method:'POST',token:a,expected:201,body:{request_id:crypto.randomUUID(),bank:file}});checks++;
 await request(exportPath+'?topic=does-not-exist',{token:t,expected:409});
 await request(previewPath,{method:'POST',token:t,expected:413,body:{...bank,extra:'x'.repeat(205*1024)}});
 return checks;
}
