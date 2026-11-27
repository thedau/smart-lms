import {UploadCapacity} from './upload-capacity';
import {FileInterceptor} from '@nestjs/platform-express';
import {memoryStorage} from 'multer';
import {extname,resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {runFileTask} from './file-tasks';
import {HeavyBusy,withHeavyWork} from './heavy-work';
import {fail} from './security';
import {Body,Controller,Get,Param,Post,Query,Req,Res,UploadedFile,UseInterceptors} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db} from './db';
import {accessCourse,parse} from './security';
import {exportQuestionBank,exportQuestionQuery,importQuestionBank,validateQuestionBank} from './question-transfer';
@ApiTags('Question bank transfer') @ApiBearerAuth() @Controller()
export class QuestionTransferController {
 @Post('courses/:id/questions/import/file-preview') @UseInterceptors(UploadCapacity,FileInterceptor('file',{storage:memoryStorage(),limits:{fileSize:256*1024,files:1}}))
 async filePreview(@Req() req:any,@Param('id') cid:string,@UploadedFile() file:Express.Multer.File){
  await accessCourse(req.user,cid,true);if(!file)fail(400,'Chọn tệp Excel/CSV');
  let parsed:any;try{parsed=await withHeavyWork('document',signal=>runFileTask('question-sheet',{buffer:file.buffer,ext:extname(file.originalname).toLowerCase()},15000,signal));}catch(error){if(error instanceof HeavyBusy)throw error;fail(400,(error as Error).message);}
  const preview=validateQuestionBank(parsed.bank);if(!preview.valid)return {...preview,errors:preview.errors.map(message=>message.replace(/Câu (\d+)/g,(_,n)=>`Dòng ${parsed.lines[Number(n)-1]??n}`))};
  const existing=await db.query('SELECT DISTINCT lower(btrim(content)) AS content FROM questions WHERE course_id=$1 AND lower(btrim(content))=ANY($2::text[])',[cid,preview.bank.questions.map((q:any)=>q.content.trim().normalize('NFC').toLowerCase())]),seen=new Set(existing.map((q:any)=>q.content.trim().normalize('NFC').toLowerCase()));
  const warnings=preview.bank.questions.flatMap((q:any,i:number)=>seen.has(q.content.trim().normalize('NFC').toLowerCase())?[`Dòng ${parsed.lines[i]} trùng nội dung một câu trong lớp; xác nhận sẽ tạo thêm câu riêng.`]:[]);
  return {...preview,warnings:[...preview.warnings,...warnings].slice(0,100)};
 }
 @Get('courses/:id/questions/import/template.xlsx') async template(@Req() req:any,@Param('id') cid:string,@Res() res:any){await accessCourse(req.user,cid,true);res.set({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="mau-cau-hoi.xlsx"','Cache-Control':'private, no-store'}).send(await readFile(resolve(__dirname,'../assets/question-template.xlsx')));}
 @Post('courses/:id/questions/import/preview') async preview(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){await accessCourse(req.user,cid,true);return validateQuestionBank(body);}
 @Post('courses/:id/questions/import') import(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){const data=parse(z.object({request_id:z.uuid(),bank:z.unknown()}).strict(),body);return db.transaction(tx=>importQuestionBank(tx,req.user,cid,data.request_id,data.bank));}
 @Get('courses/:id/questions/export') async export(@Req() req:any,@Param('id') cid:string,@Query() query:unknown,@Res() res:any){await accessCourse(req.user,cid,true);const options=parse(exportQuestionQuery,query),file=await exportQuestionBank(db,cid,options);res.set({'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="smart-lms-questions.json"','Cache-Control':'private, no-store'}).send(file);}
}
