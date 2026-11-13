import {ClassroomScale1794700800000} from './classroom-scale.migration';
import {SecurityPerformance1794614400000} from './security-performance.migration';
import {CourseTools1794528000001} from './course-tools.migration';
import {Workflows1794528000000} from './workflows.migration';
import {AssignmentDrafts1794441600001} from './assignment-drafts.migration';
import {TeachingWorkflows1794441600000} from './teaching.migration';
import {ReleaseReadiness1794182400000} from './readiness.migration';
import 'reflect-metadata';
import { DataSource, EntityManager, MigrationInterface, QueryRunner } from 'typeorm';
import { config } from './config';
import { embeddingIdentity, ensureEmbeddingState } from './embedding-state';
export class InitialSchema1792713600000 implements MigrationInterface {
 async up(r:QueryRunner) {
  if(!Number.isInteger(config.dimensions) || config.dimensions<16 || config.dimensions>2000) throw new Error('Invalid vector dimensions');
  await r.query(`CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE app_settings (key text PRIMARY KEY,value text NOT NULL);
CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL UNIQUE,password_hash text NOT NULL,full_name text NOT NULL,role text NOT NULL CHECK(role IN ('student','teacher','admin')),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE refresh_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,token_hash text NOT NULL UNIQUE,expires_at timestamptz NOT NULL,revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE courses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),teacher_id uuid NOT NULL REFERENCES users(id),title text NOT NULL,description text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE enrollments (course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(course_id,student_id));
CREATE TABLE lessons (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,title text NOT NULL,topic text NOT NULL,content text NOT NULL,order_no integer NOT NULL DEFAULT 0);
CREATE TABLE lesson_progress (lesson_id uuid NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,completed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(lesson_id,student_id));
CREATE TABLE documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,filename text NOT NULL,storage_key text NOT NULL,mime_type text NOT NULL,status text NOT NULL DEFAULT 'uploaded' CHECK(status IN ('uploaded','processing','ready','failed')),error text,chunk_count integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE document_chunks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,chunk_index integer NOT NULL,content text NOT NULL,embedding vector(${config.dimensions}) NOT NULL,UNIQUE(document_id,chunk_index));
CREATE INDEX idx_chunks_embedding ON document_chunks USING hnsw (embedding vector_cosine_ops);
CREATE TABLE questions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL,type text NOT NULL CHECK(type IN ('mcq','essay')),topic text NOT NULL,content text NOT NULL,options jsonb NOT NULL DEFAULT '{}',correct_answer text NOT NULL DEFAULT '',rubric text NOT NULL DEFAULT '',explanation text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved')),ai_generated boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE exams (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,title text NOT NULL,duration_min integer NOT NULL CHECK(duration_min BETWEEN 1 AND 240),open_at timestamptz NOT NULL,close_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK(close_at>open_at));
CREATE TABLE exam_questions (exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,question_id uuid NOT NULL REFERENCES questions(id),points double precision NOT NULL CHECK(points>0 AND points<=100),order_no integer NOT NULL,PRIMARY KEY(exam_id,question_id));
CREATE TABLE submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES users(id),status text NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress','submitted','graded')),started_at timestamptz NOT NULL DEFAULT now(),deadline_at timestamptz NOT NULL,submitted_at timestamptz,total_score double precision NOT NULL DEFAULT 0,max_score double precision NOT NULL,snapshot jsonb NOT NULL,UNIQUE(exam_id,student_id));
CREATE TABLE answers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),submission_id uuid NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,question_id uuid NOT NULL,answer_text text NOT NULL DEFAULT '',score double precision,feedback text,graded_by text CHECK(graded_by IN ('auto','ai','teacher')),ai_suggestion jsonb,UNIQUE(submission_id,question_id));
CREATE TABLE ai_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id),course_id uuid REFERENCES courses(id) ON DELETE CASCADE,type text NOT NULL CHECK(type IN ('quiz','grade','document','chat')),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','done','failed')),payload jsonb NOT NULL DEFAULT '{}',result jsonb,error text,created_at timestamptz NOT NULL DEFAULT now(),started_at timestamptz,finished_at timestamptz);
CREATE INDEX idx_jobs_status ON ai_jobs(status,created_at);
CREATE TABLE chat_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE chat_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,role text NOT NULL CHECK(role IN ('user','assistant')),content text NOT NULL,sources jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX idx_submissions_student ON submissions(student_id);
CREATE INDEX idx_lessons_course ON lessons(course_id);
CREATE INDEX idx_questions_course ON questions(course_id);
CREATE INDEX idx_documents_course ON documents(course_id);`);
 await r.query('INSERT INTO app_settings(key,value) VALUES ($1,$2),($3,$4)',['embedding_dimensions',String(config.dimensions),'embedding_identity',embeddingIdentity(config.embedding,process.env.EMBEDDING_MODEL_ID)]);
 }
 async down():Promise<void> {throw new Error('Restore a reviewed backup rather than dropping production tables');}
}
export class DraftAnswers1792713600001 implements MigrationInterface {
 async up(r:QueryRunner){await r.query("ALTER TABLE submissions ADD COLUMN draft_answers jsonb NOT NULL DEFAULT '[]'");}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than dropping saved answers');}
}
export class ChatHistory1793606400000 implements MigrationInterface {
 async up(r:QueryRunner){
  await r.query('ALTER TABLE chat_messages ADD COLUMN provider text');
  await r.query('CREATE INDEX idx_chat_messages_session_order ON chat_messages(session_id,created_at,id)');
  await r.query('CREATE INDEX idx_chat_sessions_owner_course ON chat_sessions(user_id,course_id,created_at,id)');
  await r.query("CREATE INDEX idx_chat_jobs_session ON ai_jobs(user_id,(payload->>'session_id'),started_at) WHERE type='chat'");
  await r.query("CREATE INDEX idx_chat_jobs_request ON ai_jobs(user_id,(payload->>'request_id')) WHERE type='chat'");
 }
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than dropping chat history metadata');}
}
export class ExamDraftVersion1793664000000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query('ALTER TABLE submissions ADD COLUMN draft_version integer NOT NULL DEFAULT 0, ADD COLUMN draft_saved_at timestamptz');}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than removing exam draft revisions');}
}
export class Classroom1793664000001 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`CREATE TABLE course_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),title text NOT NULL,body text NOT NULL,revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  request_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),archived_at timestamptz,
  UNIQUE(author_id,request_id));
 CREATE INDEX idx_announcements_course_order ON course_announcements(course_id,updated_at DESC,id DESC);
 CREATE TABLE announcement_reads(announcement_id uuid NOT NULL REFERENCES course_announcements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,revision integer NOT NULL CHECK(revision>0),read_at timestamptz NOT NULL,
  PRIMARY KEY(announcement_id,user_id));
 CREATE INDEX idx_announcement_reads_user ON announcement_reads(user_id,announcement_id);
 CREATE INDEX idx_submissions_exam_roster ON submissions(exam_id,student_id);`);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than deleting classroom announcements');}
}
export class PersonalStudy1793836800000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`ALTER TABLE courses ADD COLUMN visibility text NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','private')),
  ADD COLUMN enrollment_open boolean NOT NULL DEFAULT true,ADD COLUMN access_version integer NOT NULL DEFAULT 0,
  ADD COLUMN invite_hash text,ADD COLUMN invite_version integer NOT NULL DEFAULT 0;
 CREATE UNIQUE INDEX idx_course_invite_hash ON courses(invite_hash) WHERE invite_hash IS NOT NULL;
 CREATE TABLE study_notes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,lesson_id uuid REFERENCES lessons(id) ON DELETE SET NULL,
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,source_kind text NOT NULL CHECK(source_kind IN ('course','lesson','document')),source_label text NOT NULL,
  title text NOT NULL,body text NOT NULL,revision integer NOT NULL DEFAULT 1,request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),archived_at timestamptz,
  CHECK(lesson_id IS NULL OR document_id IS NULL),UNIQUE(user_id,request_id));
 CREATE INDEX idx_notes_owner_course ON study_notes(user_id,course_id,updated_at DESC,id DESC);
 CREATE TABLE wrong_answer_reviews(answer_id uuid NOT NULL REFERENCES answers(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewed_at timestamptz NOT NULL,PRIMARY KEY(answer_id,user_id));`);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than deleting private study data');}
}
export class QuestionImports1793836800001 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`CREATE TABLE question_imports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,request_id uuid NOT NULL,digest text NOT NULL,question_ids jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,request_id));`);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than deleting question import receipts');}
}
export class ExamAuthoring1793836800002 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`ALTER TABLE exams ADD COLUMN revision integer NOT NULL DEFAULT 0,
  ADD COLUMN created_by uuid REFERENCES users(id) ON DELETE SET NULL,ADD COLUMN create_request_id uuid,ADD COLUMN create_digest text;
 CREATE UNIQUE INDEX idx_exam_create_request ON exams(created_by,create_request_id) WHERE create_request_id IS NOT NULL;`);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than deleting exam creation receipts');}
}
export const db = new DataSource({type:'postgres',url:config.databaseUrl,ssl:config.ssl,synchronize:false,migrations:[InitialSchema1792713600000,DraftAnswers1792713600001,ChatHistory1793606400000,ExamDraftVersion1793664000000,Classroom1793664000001,PersonalStudy1793836800000,QuestionImports1793836800001,ExamAuthoring1793836800002,ReleaseReadiness1794182400000,TeachingWorkflows1794441600000,AssignmentDrafts1794441600001,Workflows1794528000000,CourseTools1794528000001,SecurityPerformance1794614400000,ClassroomScale1794700800000],extra:{max:Number(process.env.DB_POOL_SIZE || 15),statement_timeout:30000,connectionTimeoutMillis:10000}});
export type Sql=Pick<EntityManager,'query'>;
export const one=async(sql:Sql,query:string,params:unknown[]=[]):Promise<any> => (await sql.query(query,params))[0];
export async function connect() {
 await db.initialize();
 if(process.env.RUN_MIGRATIONS==='true') await db.runMigrations();
 try {
  await db.transaction(tx=>ensureEmbeddingState(tx,config.embedding,process.env.EMBEDDING_MODEL_ID,config.dimensions));
 } catch (error) {
  await db.destroy();
  throw error;
 }
}
