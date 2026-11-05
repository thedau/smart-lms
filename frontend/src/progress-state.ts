export const progressLabels={not_started:'Chưa đánh dấu bài nào',learning:'Đang hoàn thành bài giảng',complete:'Đã hoàn thành bài giảng',no_lessons:'Lớp chưa có bài giảng'};
export type ProgressLocation={q:string;stage:string;sort:string;page:number;student:string;lessonStatus:string;lessonPage:number};
const page=(value:string|null)=>{const n=Number(value||1);return Number.isInteger(n)&&n>=1&&n<=10000?n:1;};
export function readProgressLocation(location:string):ProgressLocation{
 const params=new URLSearchParams(location.split('?')[1]||''),stage=params.get('progress_stage')||'all',sort=params.get('progress_sort')||'least',student=params.get('progress_student')||'',lessonStatus=params.get('progress_lessons')||'all';
 return {q:(params.get('progress_q')||'').trim().slice(0,120),stage:Object.hasOwn(progressLabels,stage)?stage:'all',sort:['name','least','most'].includes(sort)?sort:'least',page:page(params.get('progress_page')),student:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(student)?student:'',lessonStatus:['all','completed','incomplete'].includes(lessonStatus)?lessonStatus:'all',lessonPage:page(params.get('progress_lesson_page'))};
}
export function progressUrl(courseId:string,filter:ProgressLocation){
 const params=new URLSearchParams({tab:'progress',progress_stage:filter.stage,progress_sort:filter.sort,progress_page:String(filter.page)});if(filter.q)params.set('progress_q',filter.q);
 if(filter.student){params.set('progress_student',filter.student);params.set('progress_lessons',filter.lessonStatus);params.set('progress_lesson_page',String(filter.lessonPage));}
 return `/courses/${encodeURIComponent(courseId)}?${params}`;
}
export function progressQuery(filter:ProgressLocation){return new URLSearchParams({q:filter.q,stage:filter.stage,sort:filter.sort,page:String(filter.page),limit:'25'}).toString();}
