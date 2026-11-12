import type {MigrationInterface,QueryRunner} from 'typeorm';
export class AssignmentDrafts1794441600001 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`ALTER TABLE assignment_submissions ADD COLUMN draft_changed boolean NOT NULL DEFAULT false;
 UPDATE assignment_submissions SET status='submitted',draft_changed=true WHERE status='draft' AND attempt_no>0;`);}
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than removing assignment draft state');}
}
