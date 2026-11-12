export type ScheduleFilters={from:string;to:string;course:string;state:string;page:number};
export const scheduleLabels:Record<string,string>={upcoming:'Chưa mở',open:'Đang mở',closed:'Đã đóng',in_progress:'Đang làm',expired:'Hết giờ · cần xem bài',submitted:'Chờ chấm',graded:'Đã chấm'};
export const localDay=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
function day(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const [year,month,date]=value.split('-').map(Number),result=new Date(year,month-1,date);
 return year>=2000&&year<=2100&&localDay(result)===value?result:null;
}
export function scheduleRange(from:string,to:string){
 const start=day(from),last=day(to);if(!start||!last)throw Error('Chọn ngày bắt đầu và kết thúc hợp lệ.');
 const end=new Date(last);end.setDate(end.getDate()+1);
 if(end<=start||end.getTime()-start.getTime()>93*86400000)throw Error('Khoảng ngày tối đa 93 ngày và ngày kết thúc không được trước ngày bắt đầu.');
 return {from:start.toISOString(),to:end.toISOString()};
}
export function readScheduleFilters(location:string,now=new Date()):ScheduleFilters{
 const params=new URLSearchParams(location.split('?')[1]||''),last=new Date(now);last.setDate(last.getDate()+29);
 let from=params.get('from')||localDay(now),to=params.get('to')||localDay(last);
 try{scheduleRange(from,to);}catch{from=localDay(now);to=localDay(last);}
 const course=params.get('course')||'',state=params.get('state')||'all',page=Number(params.get('page')||1);
 return {from,to,course:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(course)?course:'',state:Object.hasOwn(scheduleLabels,state)?state:'all',page:Number.isInteger(page)&&page>=1&&page<=10000?page:1};
}
export function scheduleUrl(filters:ScheduleFilters){
 const params=new URLSearchParams({from:filters.from,to:filters.to,state:filters.state,page:String(filters.page)});if(filters.course)params.set('course',filters.course);return `/schedule?${params}`;
}
export function scheduleApiQuery(filters:ScheduleFilters){
 const params=new URLSearchParams({...scheduleRange(filters.from,filters.to),state:filters.state,page:String(filters.page),limit:'20'});if(filters.course)params.set('course_id',filters.course);return params.toString();
}
export type ScheduleItem={kind?:'exam'|'assignment';due_at?:string;id:string;course_id:string;course_title:string;title:string;open_at:string;close_at:string;duration_min:number;state:string;submission_id:string|null;submission_status:string|null;deadline_at:string|null};
export function scheduleAction(item:ScheduleItem,student:boolean){
 if(item.kind==='assignment')return {label:student?'Mở bài tập':'Quản lý bài tập',to:`/courses/${item.course_id}?tab=assignments&assignment=${item.id}`};
 if(!student)return {label:'Quản lý bài kiểm tra',to:`/courses/${item.course_id}?tab=exams`};
 if(item.submission_id&&['submitted','graded','expired'].includes(item.state))return {label:item.state==='expired'?'Xem & xác nhận bài':'Xem kết quả',to:`/results/${item.submission_id}`};
 if(item.state==='open'||item.state==='in_progress')return {label:item.state==='open'?'Làm bài kiểm tra':'Tiếp tục làm bài',to:`/exams/${item.id}`};
 return {label:'Xem trong lớp',to:`/courses/${item.course_id}?tab=exams`};
}
