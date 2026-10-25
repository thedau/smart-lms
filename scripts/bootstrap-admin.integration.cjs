// Exercise the first-admin SQL against connection-local temporary tables only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('../backend/node_modules/pg');
const source = fs.readFileSync(path.join(__dirname,'../deploy/bootstrap-first-admin.sql'),'utf8');
const withEmail = email => source.replace("VALUES ('REPLACE_WITH_YOUR_EXISTING_ACCOUNT_EMAIL')", `VALUES ('${email}')`);

async function verify(sql) {
 await sql.query(`CREATE TEMP TABLE users (id uuid PRIMARY KEY, email text UNIQUE, role text NOT NULL);
  CREATE TEMP TABLE refresh_tokens (user_id uuid, revoked_at timestamptz);
  INSERT INTO users VALUES ('11111111-1111-4111-8111-111111111111','owner@example.test','student'),
   ('22222222-2222-4222-8222-222222222222','another@example.test','student');
  INSERT INTO refresh_tokens (user_id) SELECT id FROM users`);
 async function rejected(text, expected) {
  try { await assert.rejects(sql.query(text), expected); }
  finally { await sql.query('ROLLBACK'); }
  assert.equal((await sql.query("SELECT role FROM users WHERE email='another@example.test'"))[0].role,'student');
 }
 await rejected(source,/Replace the placeholder/);
 await rejected(withEmail('missing@example.test'),/Account not found/);
 assert.equal((await sql.query("SELECT count(*)::int AS n FROM users WHERE role='admin'"))[0].n,0);
 await sql.query(withEmail('owner@example.test'));
 assert.deepEqual(await sql.query("SELECT email FROM users WHERE role='admin'"),[{email:'owner@example.test'}]);
 const refresh=await sql.query('SELECT u.email,t.revoked_at IS NOT NULL AS revoked FROM refresh_tokens t JOIN users u ON u.id=t.user_id ORDER BY u.email');
 assert.deepEqual(refresh,[{email:'another@example.test',revoked:false},{email:'owner@example.test',revoked:true}]);
 await rejected(withEmail('another@example.test'),/administrator already exists/);
 console.log('PASS: 4 first-admin bootstrap database regression checks');
}
module.exports = { verify };
if(require.main===module){
 const client=new Client({connectionString:process.env.DATABASE_URL,ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true}:false});
 (async()=>{await client.connect();try{await verify({query:async(text,params)=>{
  const result=await client.query(text,params);return (Array.isArray(result)?result.at(-1):result).rows;
 }});}finally{await client.end();}})().catch(error=>{console.error(error);process.exitCode=1;});
}
