import {test} from 'node:test';
import assert from 'node:assert/strict';
import {foldCalendarLine,scheduleCalendar,scheduleQuery} from '../src/schedule';
test('schedule rejects reversed, excessive and ambiguous date ranges',()=>{
 const base={from:'2026-11-01T00:00:00+07:00',to:'2026-11-30T23:59:59+07:00'};
 assert.equal(scheduleQuery.parse(base).limit,20);
 for(const value of [{...base,to:base.from},{...base,to:'2027-03-01T00:00:00Z'},{...base,from:'2026-11-01'},{...base,state:'hidden'},{...base,page:0}])assert.equal(scheduleQuery.safeParse(value).success,false);
});
test('calendar text cannot inject properties and Unicode folds preserve every character',()=>{
 const title='Ôn tập, SQL; '+ 'Tiếng Việt 🗓️ '.repeat(20)+'\r\nBEGIN:VEVENT';
 const now=new Date('2026-11-05T00:00:00Z');
 const calendar=scheduleCalendar([{id:'test',title,course_title:'Lớp \\ A',duration_min:20,open_at:'2026-11-06T08:00:00+07:00',close_at:'2026-11-06T12:00:00+07:00',submission_status:'in_progress',deadline_at:'2026-11-06T09:15:00+07:00'}],now);
 const unfolded=calendar.replace(/\r\n /g,'');
 assert.equal((unfolded.match(/^BEGIN:VEVENT$/gm)||[]).length,1);
 assert.ok(unfolded.includes('DTSTART:20261106T010000Z\r\nDTEND:20261106T021500Z'));
 assert.ok(unfolded.includes('SUMMARY:Ôn tập\\, SQL\\; '));assert.ok(unfolded.includes('\\nBEGIN:VEVENT'));
 assert.ok(unfolded.includes('CLASS:PRIVATE'));assert.ok(unfolded.includes('TRANSP:TRANSPARENT'));
 for(const line of calendar.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);
 const long='Ghi chú tiếng Việt 🧑‍🎓'.repeat(50);assert.equal(foldCalendarLine(long).replace(/\r\n /g,''),long);
 assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
});
