import {randomBytes,createHash} from 'node:crypto';
import {one,Sql} from './db';
import {accessCourse,fail,id,requireRole,User} from './security';
export const inviteHash=(code:string)=>createHash('sha256').update(code.trim()).digest('hex');
export const newInvite=()=>randomBytes(16).toString('base64url');
export function checkVersion(current:number,expected:number){if(current!==expected)fail(409,'Dữ liệu đã thay đổi. Hãy tải lại trước khi lưu.');}
export async function lockCourse(sql:Sql,user:User,courseId:string){
 const course=await one(sql,'SELECT * FROM courses WHERE id=$1 FOR UPDATE',[id(courseId)]);if(!course)fail(404,'Không tìm thấy khóa học');
 requireRole(user,'teacher','admin');if(user.role!=='admin'&&course.teacher_id!==user.id)fail(403,'Chỉ giảng viên sở hữu lớp được quản lý quyền truy cập');return course;
}
export const accessSettings=(course:any)=>({course_id:course.id,visibility:course.visibility,enrollment_open:course.enrollment_open,access_version:course.access_version,invite_version:course.invite_version,has_invite:Boolean(course.invite_hash)});
export async function joinPublic(sql:Sql,user:User,courseId:string){
 requireRole(user,'student');const course=await one(sql,'SELECT * FROM courses WHERE id=$1 FOR UPDATE',[id(courseId)]);if(!course)fail(404,'Không tìm thấy khóa học');
 if(await one(sql,'SELECT 1 FROM enrollments WHERE course_id=$1 AND student_id=$2',[courseId,user.id]))return {enrolled:true,course_id:courseId};
 if(course.archived_at)fail(409,'Khóa học đã lưu trữ');if(course.visibility==='private')fail(403,'Lớp riêng cần mã mời của giảng viên');if(course.archived_at)fail(409,'Khóa học đã lưu trữ');if(!course.enrollment_open)fail(409,'Lớp đã đóng đăng ký');
 await sql.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[courseId,user.id]);return {enrolled:true,course_id:courseId};
}
export async function joinWithInvite(sql:Sql,user:User,code:string){
 requireRole(user,'student');const course=await one(sql,"SELECT * FROM courses WHERE invite_hash=$1 AND visibility='private' FOR UPDATE",[inviteHash(code)]);
 if(!course)fail(404,'Mã mời không hợp lệ hoặc đã được thay thế');if(course.archived_at)fail(409,'Khóa học đã lưu trữ');if(!course.enrollment_open)fail(409,'Lớp đã đóng đăng ký');
 await sql.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[course.id,user.id]);return {enrolled:true,course_id:course.id};
}
export async function noteSource(sql:Sql,courseId:string,lessonId?:string,documentId?:string){
 if(lessonId&&documentId)fail(400,'Chỉ chọn một nguồn cho ghi chú');
 if(lessonId){const row=await one(sql,'SELECT title FROM lessons WHERE id=$1 AND course_id=$2',[lessonId,courseId]);if(!row)fail(404,'Bài giảng không thuộc lớp');return {kind:'lesson',label:row.title};}
 if(documentId){const row=await one(sql,'SELECT filename FROM documents WHERE id=$1 AND course_id=$2',[documentId,courseId]);if(!row)fail(404,'Tài liệu không thuộc lớp');return {kind:'document',label:row.filename};}
 return {kind:'course',label:'Ghi chú chung của lớp'};
}
export async function ownedNote(sql:Sql,user:User,noteId:string){
 requireRole(user,'student');const note=await one(sql,'SELECT * FROM study_notes WHERE id=$1 AND user_id=$2 FOR UPDATE',[id(noteId),user.id]);if(!note)fail(404,'Không tìm thấy ghi chú của bạn');await accessCourse(user,note.course_id,false,sql);return note;
}
