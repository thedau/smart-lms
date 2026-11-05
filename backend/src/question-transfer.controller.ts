import {Body,Controller,Get,Param,Post,Query,Req,Res} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db} from './db';
import {accessCourse,parse} from './security';
import {exportQuestionBank,exportQuestionQuery,importQuestionBank,validateQuestionBank} from './question-transfer';
@ApiTags('Question bank transfer') @ApiBearerAuth() @Controller()
export class QuestionTransferController {
 @Post('courses/:id/questions/import/preview') async preview(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){await accessCourse(req.user,cid,true);return validateQuestionBank(body);}
 @Post('courses/:id/questions/import') import(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){const data=parse(z.object({request_id:z.uuid(),bank:z.unknown()}).strict(),body);return db.transaction(tx=>importQuestionBank(tx,req.user,cid,data.request_id,data.bank));}
 @Get('courses/:id/questions/export') async export(@Req() req:any,@Param('id') cid:string,@Query() query:unknown,@Res() res:any){await accessCourse(req.user,cid,true);const options=parse(exportQuestionQuery,query),file=await exportQuestionBank(db,cid,options);res.set({'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="smart-lms-questions.json"','Cache-Control':'private, no-store'}).send(file);}
}
