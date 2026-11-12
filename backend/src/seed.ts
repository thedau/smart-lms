import {freezeExam} from './exam-authoring';
import bcrypt from 'bcryptjs';
import {db,one} from './db';
import {storeUpload} from './storage';
import {embed} from './ai.provider';
import {chunkText} from './domain';
import {insertQuestion} from './core.controller';
import {config} from './config';
import {vector} from './jobs';
const curricula=[
 {title:'Điện toán đám mây trên AWS',description:'Từ kiến trúc cloud đến hệ thống thực tế: EC2, S3, RDS, IAM, VPC và vận hành an toàn. Học bằng tình huống của Smart LMS.',lessons:[
  ['Nền tảng điện toán đám mây','Cloud fundamentals','Điện toán đám mây cung cấp tài nguyên CNTT theo nhu cầu qua Internet. Người dùng trả tiền theo mức sử dụng. IaaS cung cấp máy chủ, mạng và lưu trữ; PaaS quản lý nền tảng ứng dụng; SaaS cung cấp phần mềm hoàn chỉnh. AWS Region là vùng địa lý độc lập, gồm nhiều Availability Zone. Thiết kế đa AZ giúp tăng khả năng sẵn sàng.'],
  ['Vận hành ứng dụng với Amazon EC2','Compute','Amazon EC2 cung cấp máy chủ ảo có thể thay đổi kích thước. Instance chạy backend NestJS và nginx bằng dịch vụ hệ thống. Security Group là tường lửa trạng thái ở cấp tài nguyên. Chỉ mở cổng cần thiết, sử dụng Systems Manager để quản trị thay SSH công khai. IAM Role cấp quyền tạm thời cho EC2 để truy cập dịch vụ AWS.'],
  ['Lưu trữ tài liệu với Amazon S3','Storage','Amazon S3 là dịch vụ lưu trữ đối tượng. Bucket giữ các object gồm dữ liệu, key và metadata. Bật Block Public Access, mã hóa SSE-S3 và giới hạn quyền IAM. Pre-signed URL cho phép tải tài liệu private trong thời gian ngắn. Versioning giúp khôi phục khi ghi đè hoặc xóa nhầm. CloudFront kết hợp Origin Access Control để phân phối frontend từ bucket private.'],
  ['Cơ sở dữ liệu và mạng riêng','Database & Networking','Amazon RDS quản lý PostgreSQL, backup và bảo trì hệ quản trị cơ sở dữ liệu. Đặt RDS trong private subnet với Public access bằng No. Security Group của RDS chỉ nhận TCP 5432 từ Security Group backend. VPC là mạng ảo riêng. Public subnet có route tới Internet Gateway; private subnet không có route Internet trực tiếp. pgvector lưu embedding và tìm kiếm tương đồng cosine.'],
  ['Bảo mật theo mô hình trách nhiệm chung','Security','AWS bảo vệ hạ tầng vật lý của cloud; khách hàng bảo vệ dữ liệu, danh tính và cấu hình tài nguyên trong cloud. Nguyên tắc đặc quyền tối thiểu chỉ cấp quyền cần thiết. Bật MFA cho tài khoản root, không lưu access key trong mã nguồn. JWT cần thời hạn ngắn, refresh token phải được băm và có thể thu hồi. Mật khẩu được băm bằng bcrypt.'],
  ['Quan sát và kiểm soát chi phí','Operations','Amazon CloudWatch thu thập logs, metrics và alarms. Theo dõi CPU, RAM, disk và lỗi HTTP 5xx. AWS Budgets gửi cảnh báo khi chi phí đạt ngưỡng, nhưng không tự dừng mọi tài nguyên. Backup phải có kế hoạch kiểm thử khôi phục. Cần xem giá hiện tại trong AWS Pricing Calculator và điều kiện tài khoản trước khi triển khai.']
 ]},
 {title:'Backend hiện đại với NestJS',description:'Xây API có phân quyền, giao dịch cơ sở dữ liệu và kiểm thử. Kết nối kiến thức TypeScript với bài toán LMS thực tế.',lessons:[
  ['Module, Controller và Service','NestJS','NestJS tổ chức ứng dụng theo Module, Controller và Service. Controller định tuyến HTTP; Service xử lý nghiệp vụ; Module khai báo thành phần. Dependency Injection giúp tách phụ thuộc và thuận tiện kiểm thử.'],
  ['JWT và phân quyền tài nguyên','Security','JWT access token chứng minh danh tính trong thời gian ngắn. Guard kiểm tra quyền truy cập ở backend. Kiểm tra vai trò chưa đủ: giảng viên phải sở hữu khóa học, sinh viên phải có enrollment. Refresh token được xoay vòng và băm trước khi lưu.'],
  ['Giao dịch cho hệ thống thi','Database','Transaction đảm bảo các thay đổi thành công cùng nhau hoặc hoàn tác cùng nhau. Row lock ngăn hai yêu cầu nộp bài đồng thời. Snapshot câu hỏi giữ nguyên đề thi đang làm khi ngân hàng câu hỏi được sửa. Đồng hồ máy chủ quyết định hạn nộp bài.']
 ]},
 {title:'AI ứng dụng trong giáo dục',description:'Hiểu RAG, đánh giá đầu ra mô hình và vai trò kiểm duyệt của giảng viên.',lessons:[
  ['RAG: truy xuất trước khi trả lời','RAG','Retrieval Augmented Generation kết hợp tìm kiếm tài liệu với mô hình ngôn ngữ. Tài liệu được chia đoạn, chuyển thành embedding và lưu vào vector database. Khi có câu hỏi, truy xuất các đoạn gần nhất và đưa vào ngữ cảnh. Câu trả lời cần dẫn nguồn và thừa nhận khi không đủ thông tin.'],
  ['Đánh giá và kiểm duyệt AI','Evaluation','Câu hỏi do AI tạo phải được giảng viên duyệt trước khi đưa vào bài thi. Điểm tự luận do AI đề xuất cần được kiểm tra theo rubric. So sánh điểm AI và điểm giảng viên trên tập bài làm thực tế để đo sai lệch. Không coi chế độ demo bằng quy tắc là mô hình AI thật.']
 ]}
];
async function seed(){
 if(process.env.SEED_DEMO!=='true')throw new Error('Demo seeding is disabled. Explicitly set SEED_DEMO=true to create published demo accounts.');
 await db.initialize();try{
  if(await one(db,"SELECT 1 FROM app_settings WHERE key='demo_seed_v1'")){console.log('Demo seed already applied');return;}
  const passwordHash=await bcrypt.hash('Demo@12345',12);const users:any={};
  for(const role of ['admin','teacher','student'])users[role]=await one(db,'INSERT INTO users(email,password_hash,full_name,role) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO UPDATE SET email=EXCLUDED.email RETURNING *',[`${role}@smartlms.local`,passwordHash,{admin:'Quản trị Smart LMS',teacher:'Nguyễn Minh Anh',student:'Trần Hoàng Nam'}[role],role]);
  for(const [index,c] of curricula.entries()){
   const course=await one(db,'INSERT INTO courses(teacher_id,title,description) VALUES($1,$2,$3) RETURNING *',[users.teacher.id,c.title,c.description]);
   for(const [i,[title,topic,content]] of c.lessons.entries()){const l=await one(db,'INSERT INTO lessons(course_id,title,topic,content,order_no) VALUES($1,$2,$3,$4,$5) RETURNING id',[course.id,title,topic,content,i+1]);if(index===0&&i<2)await db.query('INSERT INTO lesson_progress(lesson_id,student_id) VALUES($1,$2)',[l.id,users.student.id]);}
   if(index<2)await db.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)',[course.id,users.student.id]);
   const corpus=c.lessons.map(([title,topic,content])=>`${title}\nChủ đề: ${topic}\n${content}`).join('\n\n');const buffer=Buffer.from(corpus,'utf8');
   const stored=await storeUpload(course.id,{originalname:`giao-trinh-${index+1}.txt`,buffer,size:buffer.length,mimetype:'text/plain'} as Express.Multer.File);
   const doc=await one(db,"INSERT INTO documents(course_id,filename,storage_key,mime_type,status) VALUES($1,$2,$3,'text/plain','ready') RETURNING *",[course.id,stored.filename,stored.key]);const chunks=chunkText(corpus);
   for(const [i,chunk] of chunks.entries())await db.query('INSERT INTO document_chunks(document_id,chunk_index,content,embedding) VALUES($1,$2,$3,$4::vector)',[doc.id,i,chunk,vector(await embed(chunk))]);await db.query('UPDATE documents SET chunk_count=$1 WHERE id=$2',[chunks.length,doc.id]);
   if(index===0){
    const bank=[
     {topic:'Cloud fundamentals',content:'Mô hình nào cung cấp máy chủ, mạng và lưu trữ dưới dạng tài nguyên?',options:{A:'SaaS',B:'IaaS',C:'DNS',D:'CDN'},correct_answer:'B',explanation:'IaaS cung cấp hạ tầng theo nhu cầu.'},
     {topic:'Compute',content:'Dịch vụ nào cung cấp máy chủ ảo để chạy NestJS?',options:{A:'Amazon EC2',B:'Amazon S3',C:'AWS Budgets',D:'Route 53'},correct_answer:'A',explanation:'Amazon EC2 cung cấp compute instance.'},
     {topic:'Storage',content:'Cách phù hợp để tải file từ S3 private trong thời gian ngắn là gì?',options:{A:'Bật public toàn bộ bucket',B:'Gửi access key cho người dùng',C:'Sử dụng pre-signed URL',D:'Tắt mã hóa bucket'},correct_answer:'C',explanation:'Pre-signed URL giới hạn thời gian truy cập đối tượng.'},
     {topic:'Database & Networking',content:'Security Group RDS nên cho phép kết nối PostgreSQL từ đâu?',options:{A:'Mọi IP Internet',B:'Security Group backend',C:'Mọi bucket S3',D:'Trình duyệt sinh viên'},correct_answer:'B',explanation:'Chỉ backend cần kết nối database qua TCP 5432.'},
     {topic:'Security',content:'EC2 nên nhận quyền truy cập S3 bằng cách nào?',options:{A:'Root password',B:'Access key hard-code',C:'IAM Role',D:'Tắt IAM'},correct_answer:'C',explanation:'IAM Role cấp thông tin xác thực tạm thời.'},
     {topic:'Operations',content:'Dịch vụ nào thu thập logs và metrics?',options:{A:'CloudWatch',B:'S3 Glacier',C:'Amazon EC2',D:'VPC'},correct_answer:'A',explanation:'CloudWatch dùng cho quan sát và cảnh báo.'}
    ];const questions=[];for(const q of bank)questions.push(await insertQuestion(course.id,{...q,type:'mcq',status:'approved',document_id:doc.id}));
    const essay=await insertQuestion(course.id,{type:'essay',topic:'Security',content:'Mô tả ba biện pháp bảo vệ tài liệu và cơ sở dữ liệu của Smart LMS trên AWS.',options:{},correct_answer:'S3 private, pre-signed URL; RDS private subnet, Security Group chỉ backend; IAM Role đặc quyền tối thiểu.',rubric:'1 điểm: S3 private và pre-signed URL. 1 điểm: RDS private subnet, Security Group chỉ backend. 1 điểm: IAM Role và đặc quyền tối thiểu.',explanation:'Bảo vệ cả dữ liệu, mạng và danh tính.',status:'approved',document_id:doc.id});
    const exam=await one(db,"INSERT INTO exams(course_id,title,duration_min,open_at,close_at) VALUES($1,'Kiểm tra kiến thức AWS',30,now()-interval '1 day',now()+interval '365 days') RETURNING *",[course.id]);
    for(const [i,q] of [...questions.slice(0,4),essay].entries())await db.query('INSERT INTO exam_questions(exam_id,question_id,points,order_no) VALUES($1,$2,$3,$4)',[exam.id,q.id,q.type==='essay'?3:1.75,i]);
    await freezeExam(db,exam.id);
   }
  }
  await db.query("INSERT INTO app_settings(key,value) VALUES('demo_seed_v1','complete')");console.log('Demo seed complete: admin, teacher, student accounts created; change/remove published demo credentials before public deployment.');
 }finally{await db.destroy();}
}
seed().catch(error=>{console.error(error);process.exitCode=1;});
