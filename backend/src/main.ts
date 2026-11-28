import {CatalogController} from './catalog.controller';
import {SessionsController} from './sessions';
import {AuthenticationMaintenance} from './login-limits';
import {CourseCopyController} from './course-copy.controller';
import {AssignmentToolsController} from './assignment-tools.controller';
import {ExtensionsController} from './extensions.controller';
import {WorkItemsController,DeadlineReminderWorker} from './work-items.controller';
import {AppealsController} from './appeals.controller';
import {AssignmentsController} from './assignments.controller';
import {WeightedGradesController} from './weighted-grades.controller';
import {DiscussionsController} from './discussions.controller';
import 'reflect-metadata';
import {Module} from '@nestjs/common';
import {APP_GUARD} from '@nestjs/core';
import {NestFactory} from '@nestjs/core';
import {DocumentBuilder,SwaggerModule} from '@nestjs/swagger';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {json} from 'express';
import {randomUUID} from 'node:crypto';
import {config,validateConfig} from './config';
import {db,connect} from './db';
import {AuthGuard,ErrorFilter} from './security';
import {ReviewNotificationsController} from './review-notifications.controller';
import {ReadinessController} from './readiness.controller';
import {CoreController} from './core.controller';
import {ExamsController} from './exams.controller';
import {DocumentsController} from './documents.controller';
import {AdminController} from './admin.controller';
import {ClassroomController} from './classroom.controller';
import {StudyToolsController} from './study-tools.controller';
import {ScheduleController} from './schedule.controller';
import {QuestionTransferController} from './question-transfer.controller';
import {CourseProgressController} from './course-progress.controller';
import {MailWorker} from './account-security';
import {DocumentWorker} from './document-jobs';
@Module({controllers:[CatalogController,SessionsController,CourseCopyController,AssignmentToolsController,ExtensionsController,WorkItemsController,AppealsController,AssignmentsController,WeightedGradesController,DiscussionsController,ReviewNotificationsController,ReadinessController,CoreController,ExamsController,DocumentsController,AdminController,ClassroomController,StudyToolsController,ScheduleController,QuestionTransferController,CourseProgressController],providers:[AuthenticationMaintenance,DeadlineReminderWorker,MailWorker,DocumentWorker,{provide:APP_GUARD,useClass:AuthGuard}]})
class AppModule{}
async function bootstrap(){
 validateConfig();await connect();
 const app=await NestFactory.create(AppModule,{bodyParser:false});
 const express=app.getHttpAdapter().getInstance();if(process.env.TRUST_PROXY==='1')express.set('trust proxy',1);
 app.use(helmet());
 app.enableCors({origin:(process.env.CORS_ORIGINS || (process.env.DEPLOYMENT_TARGET==='aws'?process.env.PUBLIC_APP_URL:'') || 'http://localhost:5173').split(',').map(v=>v.trim()),methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS'],credentials:false});
 app.use((req:any,res:any,next:any)=>{const started=Date.now();const requestId=randomUUID();res.setHeader('X-Request-ID',requestId);res.setHeader('Cache-Control','no-store');res.on('finish',()=>console.log(JSON.stringify({event:'http_request',request_id:requestId,user_id:req.user?.id,method:req.method,path:req.path,status:res.statusCode,latency_ms:Date.now()-started})));next();});
 const limited={error:{code:'RATE_LIMITED',message:'Quá nhiều yêu cầu, vui lòng thử lại sau.'}};
 app.use(rateLimit({windowMs:60000,limit:150,standardHeaders:'draft-8',legacyHeaders:false,message:limited}));
 app.use('/api/v1/auth',rateLimit({windowMs:60000,limit:20,skip:(req)=>req.method==='GET',standardHeaders:'draft-8',legacyHeaders:false,message:limited}));
 app.use(json({limit:'256kb'}));
 app.setGlobalPrefix('api/v1');app.useGlobalFilters(new ErrorFilter());app.enableShutdownHooks();
 if(process.env.ENABLE_SWAGGER==='true'){
  const swagger=SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('Smart LMS API').setDescription('JWT Bearer auth. Roles admin / teacher / student. All payloads snake_case. Essay grades are reviewed by the teacher.').setVersion('1.0').addBearerAuth().build());
  SwaggerModule.setup('api/v1/docs',app,swagger);
 }
 await app.listen(config.port,config.host);console.log(JSON.stringify({event:'started',port:config.port,storage:config.storage}));
 for(const signal of ['SIGTERM','SIGINT'] as const)process.once(signal,()=>{void db.destroy().catch(()=>undefined);});
}
bootstrap().catch(error=>{console.error(error);process.exitCode=1;});
