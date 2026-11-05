import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localDay,readScheduleFilters,scheduleAction,scheduleApiQuery,scheduleRange,scheduleUrl,type ScheduleItem} from '../src/schedule-state.ts';
test('inclusive local dates become a half-open API interval, including year boundaries',()=>{
 const range=scheduleRange('2026-12-31','2027-01-01');assert.equal(range.from,new Date(2026,11,31).toISOString());assert.equal(range.to,new Date(2027,0,2).toISOString());
 assert.equal(localDay(new Date(2026,0,2)),'2026-01-02');
 for(const pair of [['2026-02-30','2026-03-01'],['2026-11-06','2026-11-05'],['2026-01-01','2026-05-01']])assert.throws(()=>scheduleRange(...pair as [string,string]));
});
test('schedule filters survive URL reloads and invalid URLs recover safely',()=>{
 const filters={from:'2026-11-01',to:'2026-11-30',course:'11111111-1111-4111-8111-111111111111',state:'in_progress',page:2};
 assert.deepEqual(readScheduleFilters(scheduleUrl(filters)),filters);assert.equal(new URLSearchParams(scheduleApiQuery(filters)).get('course_id'),filters.course);
 const invalid=readScheduleFilters('/schedule?from=bad&to=bad&course=private&state=constructor&page=-1',new Date(2026,10,5));
 assert.equal(invalid.from,'2026-11-05');assert.equal(invalid.course,'');assert.equal(invalid.state,'all');assert.equal(invalid.page,1);
});
test('schedule actions only open an existing exam or result for the student',()=>{
 const base={id:'exam',course_id:'course',submission_id:'submission'} as ScheduleItem;
 assert.equal(scheduleAction({...base,state:'expired'},true).to,'/results/submission');
 assert.equal(scheduleAction({...base,state:'graded'},true).to,'/results/submission');
 assert.equal(scheduleAction({...base,state:'in_progress'},true).to,'/exams/exam');
 assert.equal(scheduleAction({...base,state:'upcoming'},true).to,'/courses/course?tab=exams');
 assert.equal(scheduleAction({...base,state:'open'},false).to,'/courses/course?tab=exams');
});
