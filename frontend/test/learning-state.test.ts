import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseLesson,clampPdfPage,clearCourseBookmark,courseLocation,courseUrl,readCourseBookmark,readPdfPage,resumeCourseUrl,saveCourseBookmark,savePdfPage} from '../src/learning-state.ts';

const lesson1='11111111-1111-4111-8111-111111111111',lesson2='22222222-2222-4222-8222-222222222222',doc='33333333-3333-4333-8333-333333333333';
class MemoryStorage {
  data=new Map<string,string>();
  getItem(key:string){return this.data.get(key)??null;}
  setItem(key:string,value:string){this.data.set(key,value);}
  removeItem(key:string){this.data.delete(key);}
}

test('lesson and document links round-trip without mixing course contexts',()=>{
  assert.deepEqual(courseLocation(courseUrl('course',{tab:'lessons',lessonId:lesson2})),{tab:'lessons',lessonId:lesson2});
  assert.deepEqual(courseLocation(courseUrl('course',{tab:'documents',documentId:doc})),{tab:'documents',documentId:doc});
  assert.equal(courseUrl('a/b',{tab:'lessons',lessonId:lesson1}),`/courses/a%2Fb?tab=lessons&lesson=${lesson1}`);
});

test('invalid query values cannot become arbitrary tab or document navigation',()=>{
  assert.deepEqual(courseLocation('/courses/one?tab=admin&lesson=<script>&document=javascript:bad'),{tab:'lessons'});
  assert.deepEqual(courseLocation(`/courses/one?tab=documents&lesson=${lesson1}&document=${doc}`),{tab:'documents',documentId:doc});
  assert.equal(courseUrl('one',{tab:'unknown',documentId:'../../other'}),'/courses/one');
});

test('course resume locations are isolated by account and course',()=>{
  const storage=new MemoryStorage();
  assert.equal(saveCourseBookmark(storage,'student1','course1',{tab:'lessons',lessonId:lesson2}),true);
  assert.equal(resumeCourseUrl(storage,'student1','course1'),courseUrl('course1',{tab:'lessons',lessonId:lesson2}));
  assert.equal(readCourseBookmark(storage,'student2','course1'),undefined);
  assert.equal(readCourseBookmark(storage,'student1','course2'),undefined);
  saveCourseBookmark(storage,'student1','course1',{tab:'documents',documentId:doc});
  assert.equal(resumeCourseUrl(storage,'student1','course1'),courseUrl('course1',{tab:'documents',documentId:doc}));
  clearCourseBookmark(storage,'student1','course1');assert.equal(resumeCourseUrl(storage,'student1','course1'),'/courses/course1');
});

test('an explicit learning-path lesson overrides bookmarks and completion order',()=>{
  const lessons=[{id:lesson1,completed:true},{id:lesson2,completed:false}];
  assert.equal(chooseLesson(lessons,lesson1,lesson2)?.id,lesson1);
  assert.equal(chooseLesson(lessons,undefined,lesson1)?.id,lesson1);
  assert.equal(chooseLesson(lessons,'removed','removed')?.id,lesson2);
  assert.equal(chooseLesson(lessons.map(l=>({...l,completed:true})))?.id,lesson1);
  assert.equal(chooseLesson([],lesson1),undefined);
});

test('PDF page positions are isolated by account and document and never store content',()=>{
  const storage=new MemoryStorage();savePdfPage(storage,'student1',doc,7);
  assert.equal(readPdfPage(storage,'student1',doc),7);assert.equal(readPdfPage(storage,'student2',doc),undefined);assert.equal(readPdfPage(storage,'student1',lesson1),undefined);
  assert.deepEqual([...storage.data.values()],['7']);
  for(const invalid of [0,-1,1.2,NaN,Infinity,1000001])assert.equal(savePdfPage(storage,'student1',doc,invalid),false);
  assert.equal(readPdfPage(storage,'student1',doc),7);
});

test('deleted or shortened PDFs clamp the bookmark to a valid current page',()=>{
  assert.equal(clampPdfPage(9,3),3);assert.equal(clampPdfPage(2,20),2);
  for(const invalid of [undefined,0,-2,NaN,1.5])assert.equal(clampPdfPage(invalid,5),1);
  assert.equal(clampPdfPage(5,0),1);
});

test('blocked or malformed storage never prevents opening a course or PDF',()=>{
  const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('quota');},removeItem(){throw Error('blocked');}};
  assert.equal(resumeCourseUrl(blocked,'user','course'),'/courses/course');assert.equal(readPdfPage(blocked,'user',doc),undefined);
  assert.equal(saveCourseBookmark(blocked,'user','course',{tab:'lessons',lessonId:lesson1}),false);assert.equal(savePdfPage(blocked,'user',doc,3),false);
  assert.doesNotThrow(()=>clearCourseBookmark(blocked,'user','course'));
  const malformed={...blocked,getItem:()=>'{invalid'};assert.equal(readCourseBookmark(malformed,'user','course'),undefined);
});
