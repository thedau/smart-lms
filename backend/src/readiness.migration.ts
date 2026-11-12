import type {MigrationInterface,QueryRunner} from 'typeorm';
export class ReleaseReadiness1794182400000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`
 ALTER TABLE courses ADD COLUMN archived_at timestamptz,ADD COLUMN lifecycle_version integer NOT NULL DEFAULT 0;
 ALTER TABLE exams ADD COLUMN publication_state text NOT NULL DEFAULT 'published' CHECK(publication_state IN ('draft','published','archived')),
 ADD COLUMN published_at timestamptz,ADD COLUMN content_snapshot jsonb NOT NULL DEFAULT '[]';
 UPDATE exams e SET content_snapshot=COALESCE((SELECT s.snapshot FROM submissions s WHERE s.exam_id=e.id ORDER BY s.started_at,s.id LIMIT 1),
 (SELECT jsonb_agg(jsonb_build_object('id',q.id,'type',q.type,'topic',q.topic,'content',q.content,'options',q.options,'correct_answer',q.correct_answer,'rubric',q.rubric,'explanation',q.explanation,'points',eq.points) ORDER BY eq.order_no,q.id)
 FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=e.id),'[]'::jsonb),published_at=created_at;
 ALTER TABLE answers ADD COLUMN grade_revision integer NOT NULL DEFAULT 0;
 CREATE TABLE grade_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),answer_id uuid NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
 actor_id uuid REFERENCES users(id) ON DELETE SET NULL,actor_name text NOT NULL,before_score double precision,after_score double precision NOT NULL,
 before_feedback text,after_feedback text NOT NULL,reason text NOT NULL,revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(answer_id,revision));
 ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0;
 CREATE TABLE password_resets(token_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,session_version integer NOT NULL,
 expires_at timestamptz NOT NULL,used_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX idx_password_resets_user ON password_resets(user_id);
 CREATE TABLE recovery_limits(key_hash text PRIMARY KEY,window_at timestamptz NOT NULL,last_at timestamptz NOT NULL,requests integer NOT NULL);
 CREATE TABLE mail_outbox(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payload text NOT NULL,attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),sent_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
 `);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup to roll back release readiness data');}
}
