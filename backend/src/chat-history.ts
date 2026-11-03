import {Sql} from './db';
import {fail} from './security';

const roleOrder="CASE role WHEN 'user' THEN 0 ELSE 1 END";
export const runningChat="type='chat' AND status='running' AND started_at>now()-interval '10 minutes'";

export async function listChatSessions(sql:Sql,userId:string,courseId:string,limit:number,before?:string){
 const rows=await sql.query(`WITH scoped AS (
  SELECT s.id,s.course_id,s.created_at,
   COALESCE((SELECT left(content,80) FROM chat_messages WHERE session_id=s.id AND role='user' ORDER BY created_at,id LIMIT 1),'Cuộc trò chuyện mới') AS title,
   GREATEST(s.created_at,(SELECT max(created_at) FROM chat_messages WHERE session_id=s.id),
    (SELECT max(started_at) FROM ai_jobs WHERE user_id=s.user_id AND type='chat' AND payload->>'session_id'=s.id::text)) AS updated_at,
   EXISTS(SELECT 1 FROM ai_jobs WHERE user_id=s.user_id AND payload->>'session_id'=s.id::text AND ${runningChat}) AS active
  FROM chat_sessions s WHERE s.user_id=$1 AND s.course_id=$2
 ) SELECT * FROM scoped WHERE ($3::uuid IS NULL OR (updated_at,id)<(SELECT updated_at,id FROM scoped WHERE id=$3))
 ORDER BY updated_at DESC,id DESC LIMIT $4`,[userId,courseId,before||null,limit+1]);
 const more=rows.length>limit,items=rows.slice(0,limit);
 return {items,next_cursor:more?items[items.length-1].id:null};
}

export async function readChatMessages(sql:Sql,sessionId:string,limit:number,before?:string){
 if(before&&!(await sql.query('SELECT 1 FROM chat_messages WHERE id=$1 AND session_id=$2',[before,sessionId])).length)fail(400,'Mốc lịch sử không thuộc cuộc trò chuyện này');
 const rows=await sql.query(`SELECT id,role,content,sources,provider,created_at FROM chat_messages WHERE session_id=$1
  AND ($2::uuid IS NULL OR (created_at,${roleOrder},id)<(SELECT created_at,${roleOrder},id FROM chat_messages WHERE id=$2 AND session_id=$1))
  ORDER BY created_at DESC,${roleOrder} DESC,id DESC LIMIT $3`,[sessionId,before||null,limit+1]);
 const more=rows.length>limit,items=rows.slice(0,limit).reverse();
 return {items,next_cursor:more?items[0].id:null};
}

export async function recentChatTurns(sql:Sql,sessionId:string){
 const rows=await sql.query(`SELECT role,content FROM chat_messages WHERE session_id=$1 ORDER BY created_at DESC,${roleOrder} DESC,id DESC LIMIT 12`,[sessionId]);
 return rows.reverse();
}
