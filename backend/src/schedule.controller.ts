import {unifiedItems as scheduleItems,unifiedList as scheduleList} from './unified-schedule';
import {Controller,Get,Query,Req,Res} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {db,one} from './db';
import {fail,parse} from './security';
import {scheduleCalendar,scheduleQuery} from './schedule';
@ApiTags('Exam schedule') @ApiBearerAuth() @Controller()
export class ScheduleController {
 @Get('schedule') list(@Req() req:any,@Query() query:unknown){const options=parse(scheduleQuery,query);return db.transaction(async tx=>{const clock=await one(tx,'SELECT clock_timestamp() AS now');return scheduleList(tx,req.user,options,new Date(clock.now));});}
 @Get('schedule.ics') async calendar(@Req() req:any,@Query() query:unknown,@Res() res:any){
  const options=parse(scheduleQuery,query),calendar=await db.transaction(async tx=>{
   const clock=await one(tx,'SELECT clock_timestamp() AS now'),now=new Date(clock.now),items=await scheduleItems(tx,req.user,options,now,true);
   if(items.length>2000)fail(409,'Lịch có hơn 2.000 bài. Hãy chọn khoảng ngày ngắn hơn hoặc lọc theo lớp trước khi xuất.');
   return scheduleCalendar(items,now);
  });
  res.set({'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="smart-lms.ics"','Cache-Control':'private, no-store'}).send(calendar);
 }
}
