import {test} from 'node:test';
import assert from 'node:assert/strict';
import {courseLocation,courseUrl} from '../src/learning-state.ts';
import {progressQuery,progressUrl,readProgressLocation} from '../src/progress-state.ts';
test('progress filters and a selected student survive URL reloads',()=>{
 const filter={q:'Nguyễn _100%',stage:'learning',sort:'most',page:2,student:'11111111-1111-4111-8111-111111111111',lessonStatus:'incomplete',lessonPage:3};
 const url=progressUrl('course-id',filter);assert.deepEqual(readProgressLocation(url),filter);assert.deepEqual(courseLocation(url),{tab:'progress'});assert.equal(new URLSearchParams(progressQuery(filter)).get('q'),filter.q);
});
test('invalid progress URL values do not become API filters or foreign resource selectors',()=>{
 const filter=readProgressLocation('/courses/course?tab=progress&progress_stage=constructor&progress_sort=unsafe&progress_page=-1&progress_student=bad&progress_lessons=bad&progress_lesson_page=0');
 assert.deepEqual(filter,{q:'',stage:'all',sort:'least',page:1,student:'',lessonStatus:'all',lessonPage:1});assert.deepEqual(courseLocation(courseUrl('course',{tab:'progress',lessonId:'11111111-1111-4111-8111-111111111111'})),{tab:'progress'});
});
test('closing the student panel drops its paging parameters without changing the class filter',()=>{
 const filter=readProgressLocation('/courses/course?tab=progress&progress_q=Nam&progress_page=2&progress_student=11111111-1111-4111-8111-111111111111&progress_lessons=completed&progress_lesson_page=2');
 const closed=readProgressLocation(progressUrl('course',{...filter,student:''}));assert.equal(closed.q,'Nam');assert.equal(closed.page,2);assert.equal(closed.student,'');assert.equal(closed.lessonStatus,'all');assert.equal(closed.lessonPage,1);
});
