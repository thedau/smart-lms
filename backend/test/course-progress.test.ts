import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseProgressCsv,lessonProgressFilters,progressFilters} from '../src/course-progress';
test('progress filters validate stage, ordering and bounded pagination',()=>{
 assert.equal(progressFilters.parse({}).limit,25);assert.equal(lessonProgressFilters.parse({}).status,'all');
 for(const input of [{stage:'risk'},{sort:'completed_lessons; DROP TABLE users'},{page:0},{limit:5001},{q:'x'.repeat(121)}])assert.equal(progressFilters.safeParse(input).success,false);
});
test('progress CSV preserves nulls, decimals and neutralizes formulas in student fields',()=>{
 const csv=courseProgressCsv([{student_name:'=HYPERLINK("bad")',email:'@test',stage:'no_lessons',completed_lessons:0,total_lessons:0,lesson_percent:null,submitted_exams:0,opened_exams:0,pending_exams:0,graded_exams:0,in_progress_exams:0,average_percent:null,last_completed_at:null},{student_name:'Tên, có dấu',email:'normal@example.test',stage:'learning',completed_lessons:1,total_lessons:3,lesson_percent:100/3,submitted_exams:1,opened_exams:2,pending_exams:0,graded_exams:1,in_progress_exams:0,average_percent:87.5,last_completed_at:'2026-11-05T10:00:00Z'}]);
 assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));assert.ok(csv.includes('"\'@test"'));assert.ok(csv.includes('"Tên, có dấu"'));assert.ok(csv.includes('"33.33"'));assert.ok(csv.includes('"87.5"'));assert.ok(csv.includes('"2026-11-05T10:00:00.000Z"'));assert.equal(csv.split('\r\n').length,4);
});
