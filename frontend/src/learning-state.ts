type LearningStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type CourseBookmark = { tab:'lessons'; lessonId:string } | { tab:'documents'; documentId:string };
export type CourseLocation = { tab:string; lessonId?:string; documentId?:string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tabs = new Set(['lessons','documents','exams','questions','submissions','announcements','notes','wrong','members','progress','assignments','final-grades','discussions','appeals','analysis']);
const key = (userId:string, context:string) => `lms_learning:${encodeURIComponent(userId)}:${context}`;

export function learningStorage(): LearningStorage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function courseUrl(courseId:string, location:Partial<CourseLocation> = {}) {
  const params=new URLSearchParams();
  if(location.tab && tabs.has(location.tab))params.set('tab',location.tab);
  if(location.tab==='lessons' && location.lessonId && uuid.test(location.lessonId))params.set('lesson',location.lessonId);
  if(location.tab==='documents' && location.documentId && uuid.test(location.documentId))params.set('document',location.documentId);
  const query=params.toString();
  return `/courses/${encodeURIComponent(courseId)}${query?'?'+query:''}`;
}

export function courseLocation(hash:string): CourseLocation {
  const query=hash.indexOf('?');
  const params=new URLSearchParams(query<0?'':hash.slice(query+1));
  const tab=tabs.has(params.get('tab')||'')?params.get('tab')!:'lessons';
  const lesson=params.get('lesson')||'',document=params.get('document')||'';
  return {tab,...(tab==='lessons'&&uuid.test(lesson)?{lessonId:lesson}:{}),...(tab==='documents'&&uuid.test(document)?{documentId:document}:{})};
}

export function readCourseBookmark(storage:LearningStorage|undefined,userId:string,courseId:string):CourseBookmark|undefined {
  if(!userId)return;
  try {
    const value=JSON.parse(storage?.getItem(key(userId,`course:${courseId}`))||'null');
    if(value?.tab==='lessons'&&typeof value.lessonId==='string'&&uuid.test(value.lessonId))return {tab:'lessons',lessonId:value.lessonId};
    if(value?.tab==='documents'&&typeof value.documentId==='string'&&uuid.test(value.documentId))return {tab:'documents',documentId:value.documentId};
  } catch { /* Invalid or blocked browser storage does not block learning. */ }
}

export function saveCourseBookmark(storage:LearningStorage|undefined,userId:string,courseId:string,value:CourseBookmark) {
  if(!userId||!storage)return false;
  try { storage.setItem(key(userId,`course:${courseId}`),JSON.stringify(value));return true; } catch { return false; }
}

export function clearCourseBookmark(storage:LearningStorage|undefined,userId:string,courseId:string) {
  try { storage?.removeItem(key(userId,`course:${courseId}`)); } catch { /* Stale locations remain harmless: API still checks access. */ }
}

export function resumeCourseUrl(storage:LearningStorage|undefined,userId:string,courseId:string) {
  return courseUrl(courseId,readCourseBookmark(storage,userId,courseId));
}

export function chooseLesson<T extends {id:string;completed?:boolean}>(lessons:T[],requestedId?:string,rememberedId?:string) {
  return lessons.find(lesson=>lesson.id===requestedId) || lessons.find(lesson=>lesson.id===rememberedId) || lessons.find(lesson=>!lesson.completed) || lessons[0];
}

export function readPdfPage(storage:LearningStorage|undefined,userId:string,documentId:string):number|undefined {
  if(!userId)return;
  try {
    const value=Number(storage?.getItem(key(userId,`pdf:${documentId}`)));
    if(Number.isInteger(value)&&value>=1&&value<=1_000_000)return value;
  } catch { /* Start at the first page when browser storage is unavailable. */ }
}

export function savePdfPage(storage:LearningStorage|undefined,userId:string,documentId:string,page:number) {
  if(!userId||!storage||!Number.isInteger(page)||page<1||page>1_000_000)return false;
  try { storage.setItem(key(userId,`pdf:${documentId}`),String(page));return true; } catch { return false; }
}

export function clampPdfPage(page:number|undefined,total:number) {
  if(typeof page!=='number'||!Number.isInteger(page)||page<1)return 1;
  return Math.min(page,Number.isInteger(total)&&total>0?total:1);
}
