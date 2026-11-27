import {MigrationInterface,QueryRunner} from 'typeorm';
export class TeachingEfficiency1795737600000 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`ALTER TABLE questions ADD COLUMN rubric_criteria jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE answers ADD COLUMN criteria_scores jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE grade_events ADD COLUMN before_criteria_scores jsonb NOT NULL DEFAULT '[]',ADD COLUMN after_criteria_scores jsonb NOT NULL DEFAULT '[]',ADD COLUMN rubric_snapshot jsonb NOT NULL DEFAULT '[]';`);}
 async down():Promise<void>{throw Error('Restore a reviewed backup rather than deleting grading details');}
}
