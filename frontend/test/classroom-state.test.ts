import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gradebookQuery,scoreText} from '../src/classroom-state.ts';
import {courseLocation,courseUrl} from '../src/learning-state.ts';
test('grade filters round-trip literal names and keep exam IDs separate from search text',()=>{
 const params=new URLSearchParams(gradebookQuery('exam-id','  =An & 100%_  ','submitted',2));
 assert.equal(params.get('exam_id'),'exam-id');assert.equal(params.get('q'),'=An & 100%_');assert.equal(params.get('status'),'submitted');assert.equal(params.get('page'),'2');assert.equal(params.get('limit'),'25');
});
test('scores retain hundredths and missing scores never appear as a zero',()=>{assert.equal(scoreText(null),'—');assert.equal(scoreText(undefined),'—');assert.equal(scoreText('bad'),'—');assert.equal(scoreText(1.75),'1,75');assert.equal(scoreText(0),'0');});
test('classroom announcements survive a URL reload without changing lesson bookmarks',()=>{const url=courseUrl('course-id',{tab:'announcements'});assert.equal(courseLocation(url).tab,'announcements');assert.ok(!url.includes('lesson='));});
