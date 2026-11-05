import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BANK_MAX_BYTES,validateQuestionBank} from '../src/question-transfer';
const mcq={type:'mcq',topic:'SQL',content:'Tính nguyên tử là gì?',options:{A:'Cùng thành công',B:'Bỏ qua lỗi',C:'Chỉ lưu một cột',D:'Không hoàn tác'},correct_answer:'A'};
const pack=(questions:unknown[])=>({format:'smart-lms-questions',version:1,questions});
test('portable question files normalize both types and report all failing row positions',()=>{
 const valid=validateQuestionBank(pack([mcq,{type:'essay',topic:'SQL',content:'Nêu ví dụ',rubric:'Tình huống và hoàn tác'}]));assert.ok(valid.valid);if(!valid.valid)return;
 assert.equal(valid.mcq,1);assert.equal(valid.essay,1);assert.deepEqual(valid.bank.questions[1].options,{});assert.equal(valid.bank.questions[1].correct_answer,'');
 const invalid=validateQuestionBank(pack([{...mcq,correct_answer:'E'},{type:'essay',topic:'SQL',content:'Nêu ví dụ'}]));assert.equal(invalid.valid,false);if(invalid.valid)return;assert.ok(invalid.errors.some(error=>error.startsWith('Câu 1')));assert.ok(invalid.errors.some(error=>error.startsWith('Câu 2')));
});
test('foreign IDs, approval and provider metadata cannot be smuggled into an import',()=>{
 for(const extra of [{id:'foreign'},{status:'approved'},{document_id:'foreign'},{ai_generated:true},{course_id:'foreign'}])assert.equal(validateQuestionBank(pack([{...mcq,...extra}])).valid,false);
 assert.equal(validateQuestionBank({...pack([mcq]),version:2}).valid,false);assert.equal(validateQuestionBank(pack([])).valid,false);assert.equal(validateQuestionBank(pack(Array(101).fill(mcq))).valid,false);
 assert.throws(()=>validateQuestionBank({text:'x'.repeat(BANK_MAX_BYTES+1)}));
});
test('equivalent files have the same receipt digest and repeated rows are visible warnings',()=>{
 const first=validateQuestionBank(pack([mcq])),second=validateQuestionBank(pack([{...mcq,topic:' SQL ',options:{D:mcq.options.D,C:mcq.options.C,B:mcq.options.B,A:mcq.options.A}}]));assert.ok(first.valid&&second.valid);if(!first.valid||!second.valid)return;assert.equal(first.digest,second.digest);
 const duplicate=validateQuestionBank(pack([mcq,mcq]));assert.ok(duplicate.valid);if(duplicate.valid){assert.equal(duplicate.count,2);assert.equal(duplicate.warnings.length,1);}
});
test('unsupported text is rejected in preview before a PostgreSQL insert is attempted',()=>{
 for(const content of ['Ký tự rỗng \u0000','Unicode lỗi \ud800']){
  const result=validateQuestionBank(pack([{...mcq,content}]));assert.equal(result.valid,false);if(!result.valid)assert.ok(result.errors[0].startsWith('Câu 1'));
 }
});
