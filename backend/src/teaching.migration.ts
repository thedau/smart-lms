import type {MigrationInterface,QueryRunner} from 'typeorm';
export class TeachingWorkflows1794441600000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`
 ALTER TABLE exams ADD COLUMN feedback_policy text NOT NULL DEFAULT 'immediate' CHECK(feedback_policy IN ('immediate','after_close','manual')),ADD COLUMN feedback_released_at timestamptz;
 CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 event_key text NOT NULL,title text NOT NULL,body text NOT NULL DEFAULT '',path text NOT NULL,read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,event_key));
 CREATE INDEX idx_notifications_owner ON notifications(user_id,created_at DESC,id DESC);
 CREATE TABLE assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,created_by uuid REFERENCES users(id),title text NOT NULL,description text NOT NULL DEFAULT '',
 due_at timestamptz NOT NULL,close_at timestamptz NOT NULL,max_score double precision NOT NULL CHECK(max_score>0 AND max_score<=100),allow_resubmit boolean NOT NULL DEFAULT true,
 publication_state text NOT NULL DEFAULT 'draft' CHECK(publication_state IN ('draft','published','archived')),revision integer NOT NULL DEFAULT 0,request_id uuid NOT NULL,digest text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK(close_at>=due_at),UNIQUE(created_by,request_id));
 CREATE TABLE assignment_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES users(id),
 text_answer text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','graded')),revision integer NOT NULL DEFAULT 0,attempt_no integer NOT NULL DEFAULT 0,
 submitted_at timestamptz,score double precision,feedback text,grade_revision integer NOT NULL DEFAULT 0,UNIQUE(assignment_id,student_id));
 CREATE TABLE assignment_files(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),submission_id uuid NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,filename text NOT NULL,storage_key text NOT NULL,size integer NOT NULL CHECK(size>0),
 request_id uuid NOT NULL,digest text NOT NULL,removed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(submission_id,request_id));
 CREATE TABLE assignment_attempts(submission_id uuid NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,attempt_no integer NOT NULL,text_answer text NOT NULL,files jsonb NOT NULL,submitted_at timestamptz NOT NULL,late boolean NOT NULL,score double precision,feedback text,PRIMARY KEY(submission_id,attempt_no));
 CREATE TABLE assignment_grade_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),submission_id uuid NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,attempt_no integer NOT NULL,actor_id uuid REFERENCES users(id),actor_name text NOT NULL,
 before_score double precision,after_score double precision NOT NULL,before_feedback text,after_feedback text NOT NULL,reason text NOT NULL,revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(submission_id,revision));
 CREATE TABLE course_grade_schemes(course_id uuid PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,revision integer NOT NULL DEFAULT 0,pass_score double precision NOT NULL DEFAULT 50,updated_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE course_grade_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES course_grade_schemes(course_id) ON DELETE CASCADE,exam_id uuid REFERENCES exams(id),assignment_id uuid REFERENCES assignments(id),weight integer NOT NULL CHECK(weight>0 AND weight<=10000),CHECK((exam_id IS NULL)!=(assignment_id IS NULL)));
 CREATE UNIQUE INDEX idx_grade_item_exam ON course_grade_items(course_id,exam_id) WHERE exam_id IS NOT NULL;
 CREATE UNIQUE INDEX idx_grade_item_assignment ON course_grade_items(course_id,assignment_id) WHERE assignment_id IS NOT NULL;
 CREATE TABLE discussion_threads(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,lesson_id uuid REFERENCES lessons(id) ON DELETE SET NULL,source_label text NOT NULL,
 author_id uuid NOT NULL REFERENCES users(id),title text NOT NULL,body text NOT NULL,pinned boolean NOT NULL DEFAULT false,resolved boolean NOT NULL DEFAULT false,locked boolean NOT NULL DEFAULT false,revision integer NOT NULL DEFAULT 0,
 request_id uuid NOT NULL,digest text NOT NULL,archived_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(author_id,request_id));
 CREATE TABLE discussion_replies(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),thread_id uuid NOT NULL REFERENCES discussion_threads(id) ON DELETE CASCADE,author_id uuid NOT NULL REFERENCES users(id),body text NOT NULL,revision integer NOT NULL DEFAULT 0,
 request_id uuid NOT NULL,digest text NOT NULL,removed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(author_id,request_id));
 CREATE TABLE grade_appeals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,student_id uuid NOT NULL REFERENCES users(id),answer_id uuid REFERENCES answers(id),assignment_submission_id uuid REFERENCES assignment_submissions(id),
 reason text NOT NULL,status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','accepted','rejected')),original_score double precision NOT NULL,original_grade_revision integer NOT NULL,revision integer NOT NULL DEFAULT 0,
 decision text,decided_by uuid REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,CHECK((answer_id IS NULL)!=(assignment_submission_id IS NULL)));
 CREATE UNIQUE INDEX idx_appeal_answer ON grade_appeals(student_id,answer_id,original_grade_revision) WHERE answer_id IS NOT NULL;
 CREATE UNIQUE INDEX idx_appeal_assignment ON grade_appeals(student_id,assignment_submission_id,original_grade_revision) WHERE assignment_submission_id IS NOT NULL;
 CREATE INDEX idx_assignments_course ON assignments(course_id,created_at DESC);
 CREATE INDEX idx_assignment_submissions_owner ON assignment_submissions(student_id);
 CREATE INDEX idx_discussion_course ON discussion_threads(course_id,updated_at DESC,id);
 CREATE INDEX idx_appeals_course ON grade_appeals(course_id,created_at DESC);
 `);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than deleting teaching workflow history');}
}
