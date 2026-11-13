import {Controller,Get,Query,Req} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {Public,User,fail,parse} from './security';
import {courseListQuery,courseVisibilitySql} from './core.controller';
export const catalogFilter=z.object({q:z.string().trim().max(120).default(''),scope:z.enum(['all','mine']).default('all'),state:z.enum(['active','archived','all']).default('active'),sort:z.enum(['newest','oldest','title']).default('newest'),limit:z.coerce.number().int().min(1).max(50).default(12),cursor:z.string().max(1500).optional()});
export async function courseCatalog(sql:Sql,u:User|undefined,v:z.infer<typeof catalogFilter>){
 if(v.scope==='mine'&&!u)fail(401,'Vui lòng đăng nhập');
 const fingerprint=createHash('sha256').update(JSON.stringify([u?.id,u?.role,v.q,v.scope,v.state,v.sort,v.limit])).digest('hex');let cursor:{key:string;id:string}|undefined;
 if(v.cursor){try{const c=z.object({key:z.string().max(500),id:z.uuid(),context:z.literal(fingerprint)}).parse(JSON.parse(Buffer.from(v.cursor,'base64url').toString('utf8')));if(v.sort!=='title')z.iso.datetime({offset:true}).parse(c.key);cursor=c;}catch{fail(400,'Trang tiếp không hợp lệ hoặc bộ lọc đã đổi. Hãy về trang đầu.');}}
 const order=v.sort==='title'?'lower(c.title),c.id':`c.created_at ${v.sort==='newest'?'DESC':'ASC'},c.id ${v.sort==='newest'?'DESC':'ASC'}`;
 const key=v.sort==='title'?'lower(c.title)':`to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
 const boundary=v.sort==='title'?'(lower(c.title),c.id)>($9::text,$10::uuid)':`(c.created_at,c.id)${v.sort==='newest'?'<':'>'}($9::timestamptz,$10::uuid)`;
 const where=`${courseVisibilitySql} AND ($5='all' OR $2='admin' OR $2='teacher' AND c.teacher_id=$1 OR $2='student' AND EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1)) AND ($6='all' OR $6='active' AND c.archived_at IS NULL OR $6='archived' AND c.archived_at IS NOT NULL) AND (c.title ILIKE $7 ESCAPE E'\\\\' OR c.description ILIKE $7 ESCAPE E'\\\\')`;
 const params=[u?.id||null,u?.role||'',null,false,v.scope,v.state,'%'+v.q.replace(/[\\%_]/g,'\\$&')+'%'];
 const rows=await sql.query(`WITH selected AS(SELECT c.*,${key} AS _cursor_key FROM courses c WHERE ${where} AND ($9::text IS NULL OR ${boundary}) ORDER BY ${order} LIMIT $8) `+courseListQuery('selected',order,'c._cursor_key,'),[...params,v.limit+1,cursor?.key||null,cursor?.id||null]);
 const more=rows.length>v.limit,items=rows.slice(0,v.limit),last=items.at(-1),next_cursor=more?Buffer.from(JSON.stringify({key:last._cursor_key,id:last.id,context:fingerprint})).toString('base64url'):null;
 for(const item of items)delete item._cursor_key;
 return {items,total:(await one(sql,`SELECT count(*)::int AS n FROM courses c WHERE ${where}`,params)).n,next_cursor,limit:v.limit};
}
@Controller() export class CatalogController {@Public() @Get('course-catalog') list(@Req() req:any,@Query() raw:unknown){const v=parse(catalogFilter,raw);return db.transaction('REPEATABLE READ',tx=>courseCatalog(tx,req.user,v));}}
