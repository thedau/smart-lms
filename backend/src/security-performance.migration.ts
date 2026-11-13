import type {MigrationInterface,QueryRunner} from 'typeorm';
export class SecurityPerformance1794614400000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`
 CREATE TABLE login_limits(key_hash text PRIMARY KEY,window_at timestamptz NOT NULL,attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 10),revision uuid NOT NULL,last_at timestamptz NOT NULL);
 CREATE INDEX idx_login_limits_last ON login_limits(last_at);
 CREATE INDEX idx_refresh_tokens_expiry ON refresh_tokens(expires_at);
 CREATE INDEX idx_refresh_tokens_user_active ON refresh_tokens(user_id) WHERE revoked_at IS NULL;
 CREATE INDEX idx_enrollments_student_course ON enrollments(student_id,course_id);
 CREATE INDEX idx_progress_student_lesson ON lesson_progress(student_id,lesson_id);
 CREATE INDEX idx_courses_teacher_order ON courses(teacher_id,created_at DESC,id);
 CREATE INDEX idx_exams_course_publication ON exams(course_id,publication_state);
 `);}
 async down():Promise<void>{throw Error('Restore a reviewed backup rather than removing authentication protections');}
}
