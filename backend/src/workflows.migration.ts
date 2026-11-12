import type {MigrationInterface,QueryRunner} from 'typeorm';
export class Workflows1794528000000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`
 ALTER TABLE assignments ADD COLUMN rubric jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE assignment_submissions ADD COLUMN rubric_scores jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE assignment_attempts ADD COLUMN rubric_scores jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE assignment_grade_events ADD COLUMN before_criteria jsonb NOT NULL DEFAULT '[]',ADD COLUMN after_criteria jsonb NOT NULL DEFAULT '[]';
 CREATE VIEW assignment_deadlines AS SELECT a.id AS assignment_id,en.student_id,a.due_at,a.close_at FROM assignments a JOIN enrollments en ON en.course_id=a.course_id;
 `);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup to preserve workflow history');}
}
