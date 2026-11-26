import {MigrationInterface,QueryRunner} from 'typeorm';
// Preserve historical question provenance, grades and chat records. The runtime
// no longer reads AI tables or requires a vector extension for new databases.
export class CoreLms1795651200000 implements MigrationInterface {
 async up(r:QueryRunner){
  await r.query(`DROP INDEX IF EXISTS idx_chunks_embedding;
   ALTER TABLE document_chunks ALTER COLUMN embedding DROP NOT NULL;
   ALTER TABLE document_chunks ALTER COLUMN embedding TYPE real[] USING translate(embedding::text,'[]','{}')::real[];
   CREATE TABLE document_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id),
    course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','done','failed')),
    result jsonb,error text,created_at timestamptz NOT NULL DEFAULT now(),started_at timestamptz,finished_at timestamptz);
   CREATE INDEX idx_document_jobs_status ON document_jobs(status,created_at,id);
   CREATE UNIQUE INDEX idx_document_jobs_active ON document_jobs(document_id) WHERE status IN ('pending','running');
   INSERT INTO document_jobs(id,user_id,course_id,document_id,status,result,error,created_at,started_at,finished_at)
    SELECT j.id,j.user_id,j.course_id,d.id,CASE WHEN j.status='running' THEN 'pending' ELSE j.status END,j.result,j.error,j.created_at,
     CASE WHEN j.status='running' THEN NULL ELSE j.started_at END,j.finished_at
    FROM ai_jobs j JOIN documents d ON j.payload->>'document_id'=d.id::text AND j.course_id=d.course_id WHERE j.type='document'
     AND (j.status IN ('done','failed') OR NOT EXISTS(SELECT 1 FROM ai_jobs newer WHERE newer.type='document' AND newer.payload->>'document_id'=d.id::text AND newer.status IN ('pending','running') AND (newer.created_at,newer.id)>(j.created_at,j.id)));
   UPDATE documents SET status='uploaded',error=NULL WHERE id IN (SELECT document_id FROM document_jobs WHERE status='pending');
   UPDATE ai_jobs SET status='failed',error='AI features retired; document processing moved to document_jobs.',finished_at=now() WHERE status IN ('pending','running');`);
 }
 async down():Promise<void>{throw new Error('Restore a reviewed backup rather than reverting the LMS migration');}
}
