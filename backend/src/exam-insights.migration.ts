import {MigrationInterface,QueryRunner} from 'typeorm';
export class ExamInsights1795737600001 implements MigrationInterface {
 async up(r:QueryRunner){await r.query(`ALTER TABLE exams ADD COLUMN shuffle_questions boolean NOT NULL DEFAULT false,ADD COLUMN shuffle_options boolean NOT NULL DEFAULT false;`);}
 async down():Promise<void>{throw Error('Restore a reviewed backup rather than altering saved exam presentation');}
}
