import {test} from 'node:test';
import assert from 'node:assert/strict';
import {csvCell,gradebookCsv} from '../src/gradebook';
import {announcementVersion} from '../src/announcements';
test('CSV quotes commas, line breaks and quotes, and neutralizes spreadsheet formulas',()=>{
 assert.equal(csvCell('An, "Bình"'),'"An, ""Bình"""');assert.equal(csvCell(null),'""');assert.equal(csvCell('a\nb'),'"a\nb"');
 for(const cell of ['=1+2',' +SUM(A1)','-1+2','@formula','\ttext','\rtext','\n=cmd'])assert.ok(csvCell(cell).startsWith('"\''));
 assert.equal(csvCell('Trần Hoàng Nam'),'"Trần Hoàng Nam"');
});
test('grade CSV keeps unsubmitted scores blank and excludes provisional percentages',()=>{
 const csv=gradebookCsv([{student_name:'An',email:'a@example.test',enrolled:true,exam_title:'Bài thi',state:'not_started',score:null,max_score:5},{student_name:'Bình',email:'b@example.test',enrolled:false,exam_title:'Bài thi',state:'submitted',score:1.75,max_score:5},{student_name:'Chi',email:'c@example.test',enrolled:true,exam_title:'Bài thi',state:'graded',score:4.75,max_score:5}]);
 assert.ok(csv.startsWith('\ufeff'));const lines=csv.split('\r\n');
 assert.ok(lines[1].includes('"Chưa làm","","5","",""'));assert.ok(lines[2].includes('"Đã rời lớp"'));assert.ok(lines[2].includes('"Chờ chấm","1.75","5","",""'));assert.ok(lines[3].includes('"Đã chấm xong","4.75","5","95"'));
});
test('announcement revisions reject stale read, edit or archive actions',()=>{assert.doesNotThrow(()=>announcementVersion(2,2));assert.throws(()=>announcementVersion(2,1));});
