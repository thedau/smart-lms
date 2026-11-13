import {Injectable,NestInterceptor,ExecutionContext,CallHandler} from '@nestjs/common';
import {finalize} from 'rxjs';
import {HeavyBusy} from './heavy-work';
let active=0;
@Injectable() export class UploadCapacity implements NestInterceptor {
 intercept(_context:ExecutionContext,next:CallHandler){if(active>=2)throw new HeavyBusy();active++;try{return next.handle().pipe(finalize(()=>active--));}catch(e){active--;throw e;}}
}
