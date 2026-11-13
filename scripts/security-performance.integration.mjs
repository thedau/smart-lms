import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
process.env.JWT_SECRET='isolated-security-performance-test-secret';
process.env.STORAGE_PROVIDER='local';
const require=createRequire(import.meta.url),{db}=require('../backend/dist/db.js'),{beginLogin,finishLogin,pruneAuthentication}=require('../backend/dist/login-limits.js'),{login}=require('../backend/dist/security.js'),{listCourses}=require('../backend/dist/core.controller.js');
const database=await PGlite.create({extensions:{vector}}),q=async(t,p)=>(await database.query(t,p)).rows;
db.query=q;db.transaction=(...args)=>database.transaction(tx=>args.at(-1)({query:async(t,p)=>(await tx.query(t,p)).rows}));
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},ok=v=>{assert.ok(v);checks++;},reject=async(fn,status)=>{await assert.rejects(fn,e=>e.getStatus?.()===status);checks++;};
try{
 for(const M of db.options.migrations)await new M().up({query:(t,p)=>p?q(t,p):database.exec(t)});
 const email='account@example.test';let ticket;
 for(let i=0;i<10;i++)ticket=await beginLogin(db,email);
 await reject(()=>beginLogin(db,email),429);await reject(()=>beginLogin(db,email.toUpperCase()),429);
 eq((await q('SELECT attempts FROM login_limits'))[0].attempts,10);
 await q("UPDATE login_limits SET window_at=now()-interval '6 minutes'");const renewed=await beginLogin(db,email);eq((await q('SELECT attempts FROM login_limits'))[0].attempts,1);
 await finishLogin(db,ticket);eq((await q('SELECT count(*)::int AS n FROM login_limits'))[0].n,1);await finishLogin(db,renewed);eq((await q('SELECT count(*)::int AS n FROM login_limits'))[0].n,0);
 const concurrent=await Promise.allSettled(Array.from({length:18},()=>beginLogin(db,'parallel@example.test')));eq(concurrent.filter(v=>v.status==='fulfilled').length,10);eq(concurrent.filter(v=>v.status==='rejected'&&v.reason.getStatus()===429).length,8);
 const user=randomUUID(),teacher=randomUUID(),otherTeacher=randomUUID(),student=randomUUID();const bcrypt=require('../backend/node_modules/bcryptjs');
 for(const [id,role] of [[user,'student'],[teacher,'teacher'],[otherTeacher,'teacher'],[student,'student']])await q('INSERT INTO users(id,email,password_hash,full_name,role) VALUES($1,$2,$3,$4,$5)',[id,id+'@example.test',await bcrypt.hash('Password@12345',4),'Test '+role,role]);
 const address=user+'@example.test';await reject(()=>login({email:address,password:'Incorrect@12345'}),401);ok((await q('SELECT count(*)::int AS n FROM login_limits'))[0].n>1);const result=await login({email:address,password:'Password@12345'});eq(result.user.id,user);eq((await q('SELECT count(*)::int AS n FROM login_limits WHERE key_hash=$1',[require('node:crypto').createHash('sha256').update(address).digest('hex')]))[0].n,0);
 const old=await beginLogin(db,'old@example.test');await q("UPDATE login_limits SET last_at=now()-interval '2 days' WHERE key_hash=$1",[old.key]);await q("INSERT INTO refresh_tokens(user_id,token_hash,expires_at) VALUES($1,'old-expired',now()-interval '2 days'),($1,'keep-valid',now()+interval '1 day')",[user]);await pruneAuthentication(db);eq((await q('SELECT count(*)::int AS n FROM login_limits WHERE key_hash=$1',[old.key]))[0].n,0);eq((await q("SELECT count(*)::int AS n FROM refresh_tokens WHERE token_hash='old-expired'"))[0].n,0);eq((await q("SELECT count(*)::int AS n FROM refresh_tokens WHERE token_hash='keep-valid'"))[0].n,1);
 // Seed unrelated public classes. Scope is applied before the correlated aggregates.
 const course=randomUUID(),enrolled=randomUUID(),archived=randomUUID();
 for(const [id,owner] of [[course,teacher],[enrolled,otherTeacher],[archived,teacher]])await q("INSERT INTO courses(id,teacher_id,title) VALUES($1,$2,'Visible class')",[id,owner]);
 await q('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)',[enrolled,student]);await q('UPDATE courses SET archived_at=now() WHERE id=$1',[archived]);
 await q("INSERT INTO courses(teacher_id,title) SELECT $1,'Unrelated '||n FROM generate_series(1,500) n",[otherTeacher]);
 for(const u of [{id:teacher,role:'teacher'},{id:student,role:'student'},{id:user,role:'student'},{id:user,role:'admin'}]){const before=(await listCourses(u)).filter(c=>!c.archived_at&&(u.role==='admin'||(u.role==='teacher'?c.teacher_id===u.id:c.enrolled))),after=await listCourses(u,undefined,db,true);eq(after,before);}
 const beforeIds=(await listCourses({id:student,role:'student'})).map(c=>c.id);ok(beforeIds.length>500);eq((await listCourses({id:student,role:'student'},undefined,db,true)).length,1);
 const explain=async dashboard=>{const [row]=await listCourses({id:student,role:'student'},undefined,{query:(t,p)=>q('EXPLAIN (ANALYZE, FORMAT JSON) '+t,p)},dashboard);let loops=0;const walk=node=>{if(node['Node Type']==='Aggregate'&&node['Parent Relationship']==='SubPlan')loops+=node['Actual Loops'];for(const child of node.Plans||[])walk(child);};walk(row['QUERY PLAN'][0].Plan);return loops;};
 const beforeLoops=await explain(false),afterLoops=await explain(true);ok(beforeLoops>0&&afterLoops<beforeLoops);console.log(`Dashboard EXPLAIN: correlated aggregate executions ${beforeLoops} -> ${afterLoops} on the same 502-class fixture.`);
 const indexes=await q("SELECT indexname FROM pg_indexes WHERE tablename IN ('enrollments','lesson_progress','courses','exams','refresh_tokens')");for(const name of ['idx_enrollments_student_course','idx_progress_student_lesson','idx_courses_teacher_order','idx_exams_course_publication','idx_refresh_tokens_user_active','idx_refresh_tokens_expiry'])ok(indexes.some(i=>i.indexname===name));
 console.log(`PASS: ${checks} security/performance checks: atomic login limits, expiry, successful reset, cleanup, role-scoped dashboard and supporting indexes. Dashboard counts run on 1 relevant class instead of ${beforeIds.length} accessible public classes in the student fixture.`);
}finally{await database.close();}
