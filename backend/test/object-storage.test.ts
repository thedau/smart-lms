import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import { ObjectStorage, readStorageSettings, storageClientOptions } from '../src/object-storage';

const env = {
  STORAGE_PROVIDER: 'r2', R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'lms-documents',
  R2_ACCESS_KEY_ID: 'test-access-key', R2_SECRET_ACCESS_KEY: 'test-secret-for-sdk-tests-only',
};
const supabaseEnv = {
  STORAGE_PROVIDER: 'supabase',
  SUPABASE_S3_ENDPOINT: 'https://test-project.storage.supabase.co/storage/v1/s3',
  SUPABASE_STORAGE_REGION: 'ap-southeast-1', SUPABASE_STORAGE_BUCKET: 'lms-documents',
  SUPABASE_S3_ACCESS_KEY_ID: 'test-supabase-key', SUPABASE_S3_SECRET_ACCESS_KEY: 'test-supabase-secret-only',
};

test('Supabase uses its S3 credentials and project region independently of AWS/R2', () => {
  const settings = readStorageSettings({ ...env, ...supabaseEnv, AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'wrong-aws-key' });
  assert.equal(settings.provider, 'supabase');
  assert.equal(settings.region, 'ap-southeast-1');
  assert.equal(settings.endpoint, supabaseEnv.SUPABASE_S3_ENDPOINT);
  assert.equal(settings.credentials?.accessKeyId, supabaseEnv.SUPABASE_S3_ACCESS_KEY_ID);
  assert.equal(storageClientOptions(settings).requestChecksumCalculation, 'WHEN_REQUIRED');
  assert.equal(readStorageSettings({ ...supabaseEnv, SUPABASE_S3_ENDPOINT: 'https://test-project.supabase.co/storage/v1/s3/' }).endpoint,
    'https://test-project.supabase.co/storage/v1/s3');
});

test('Supabase rejects missing settings, unsafe endpoints and invalid buckets or regions', () => {
  for (const name of Object.keys(supabaseEnv).filter(name => name !== 'STORAGE_PROVIDER')) {
    assert.throws(() => readStorageSettings({ ...supabaseEnv, [name]: '' }), new RegExp(name));
  }
  for (const endpoint of [
    'not a URL', 'http://test-project.supabase.co/storage/v1/s3',
    'https://example.com/storage/v1/s3', 'https://test-project.supabase.co.evil.com/storage/v1/s3',
    'https://test-project.supabase.co/storage/v1/object',
    'https://user:password@test-project.supabase.co/storage/v1/s3',
    `${supabaseEnv.SUPABASE_S3_ENDPOINT}?key=secret`, `${supabaseEnv.SUPABASE_S3_ENDPOINT}#fragment`,
  ]) assert.throws(() => readStorageSettings({ ...supabaseEnv, SUPABASE_S3_ENDPOINT: endpoint }), /SUPABASE_S3_ENDPOINT/);
  assert.throws(() => readStorageSettings({ ...supabaseEnv, SUPABASE_STORAGE_BUCKET: '../private' }), /SUPABASE_STORAGE_BUCKET/);
  assert.throws(() => readStorageSettings({ ...supabaseEnv, SUPABASE_STORAGE_REGION: 'auto' }), /SUPABASE_STORAGE_REGION/);
});

test('R2 configuration is separate from AWS/Bedrock region and credentials', () => {
  const settings = readStorageSettings({ ...env, AWS_REGION: 'ap-southeast-1', AWS_ACCESS_KEY_ID: 'wrong-aws-key' });
  assert.equal(settings.region, 'auto');
  assert.equal(settings.endpoint, `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`);
  assert.equal(settings.credentials?.accessKeyId, env.R2_ACCESS_KEY_ID);
  assert.equal(storageClientOptions(settings).requestChecksumCalculation, 'WHEN_REQUIRED');
});

test('missing R2 secrets and unexpected endpoint hosts fail closed', () => {
  assert.throws(() => readStorageSettings({ ...env, R2_SECRET_ACCESS_KEY: '' }), /R2_SECRET_ACCESS_KEY/);
  assert.throws(() => readStorageSettings({ ...env, R2_ENDPOINT: 'https://example.com' }), /R2_ENDPOINT/);
  assert.throws(() => readStorageSettings({ ...env, R2_ENDPOINT: `http://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` }), /R2_ENDPOINT/);
  assert.throws(() => readStorageSettings({ ...env, R2_ACCOUNT_ID: 'invalid/host' }), /R2_ACCOUNT_ID/);
  assert.throws(() => readStorageSettings({ ...env, R2_BUCKET: '../private' }), /R2_BUCKET/);
  assert.equal(readStorageSettings({ ...env, R2_ENDPOINT: `https://${env.R2_ACCOUNT_ID}.eu.r2.cloudflarestorage.com` }).region, 'auto');
});

test('AWS S3 retains its default credential chain and local mode needs no cloud secrets', () => {
  const aws = storageClientOptions(readStorageSettings({ STORAGE_PROVIDER: 's3', S3_DOCS_BUCKET: 'aws-lms-docs', AWS_REGION: 'ap-southeast-1' }));
  assert.equal(aws.region, 'ap-southeast-1');
  assert.equal(aws.credentials, undefined);
  assert.equal(aws.endpoint, undefined);
  assert.equal(readStorageSettings({}).provider, 'local');
  assert.throws(() => readStorageSettings({ STORAGE_PROVIDER: 's3' }), /S3_DOCS_BUCKET/);
});

for (const providerEnv of [env, supabaseEnv]) {
test(`real SDK signs ${providerEnv.STORAGE_PROVIDER} PUT/GET/DELETE without AWS SSE or optional checksum headers`, async () => {
  const settings = readStorageSettings(providerEnv);
  const endpoint = new URL(settings.endpoint!);
  const requests: any[] = [];
  const payload = Buffer.from('private lesson content');
  const client = new S3Client({ ...storageClientOptions(settings), maxAttempts: 1, requestHandler: {
    handle: async (request: any) => {
      requests.push(request);
      return { response: { statusCode: request.method === 'DELETE' ? 204 : 200, headers: { 'content-type': 'text/plain', 'content-length': request.method === 'GET' ? String(payload.length) : '0' }, body: Readable.from(request.method === 'GET' ? [payload] : []) } };
    },
  } });
  try {
    const storage = new ObjectStorage(settings, client);
    const key = 'courses/course-id/lesson.txt';
    await storage.put(key, payload, 'text/plain', 'Bài giảng.txt');
    assert.deepEqual(await storage.get(key), payload);
    await storage.remove(key);
    assert.deepEqual(requests.map(r => r.method), ['PUT', 'GET', 'DELETE']);
    for (const request of requests) {
      assert.equal(request.hostname, endpoint.hostname);
      assert.equal(request.path, `${endpoint.pathname.replace(/\/$/, '')}/lms-documents/${key}`);
      assert.ok(request.headers.authorization.includes(settings.credentials!.accessKeyId));
      assert.ok(request.headers.authorization.includes(`/${settings.region}/s3/aws4_request`));
      assert.equal(request.headers['x-amz-server-side-encryption'], undefined);
      assert.equal(request.headers['x-amz-sdk-checksum-algorithm'], undefined);
    }
    assert.equal(requests[0].headers['cache-control'], 'private, no-store');
    assert.deepEqual(Buffer.from(requests[0].body), payload);
    assert.equal(requests[0].headers['content-type'], 'text/plain');
    assert.equal(requests[0].headers['x-amz-acl'], undefined);
    assert.match(requests[0].headers['content-disposition'], /^attachment;/);
    const count = requests.length;
    const url = new URL(await storage.downloadUrl(key, 'Bài giảng.txt'));
    assert.equal(requests.length, count, 'Signing does not upload data or make files public');
    assert.equal(url.protocol, 'https:');
    assert.equal(url.hostname, endpoint.hostname);
    assert.equal(url.pathname, `${endpoint.pathname.replace(/\/$/, '')}/lms-documents/${key}`);
    assert.ok(url.searchParams.get('X-Amz-Credential')!.includes(`/${settings.region}/s3/aws4_request`));
    assert.match(url.searchParams.get('response-content-disposition')!, /^attachment;/);
    assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
    assert.equal(url.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
    assert.ok(url.searchParams.get('X-Amz-Signature'));
    assert.ok(!url.toString().includes(settings.credentials!.secretAccessKey));
  } finally { client.destroy(); }
});
}

test('AWS upload keeps AES256 SSE-S3 and missing remote objects propagate an error', async () => {
  const settings = readStorageSettings({ STORAGE_PROVIDER: 's3', S3_DOCS_BUCKET: 'aws-docs', AWS_REGION: 'ap-southeast-1' });
  let encryption: string | undefined;
  const client = new S3Client({ ...storageClientOptions(settings), credentials: { accessKeyId: 'test', secretAccessKey: 'test' }, maxAttempts: 1, requestHandler: {
    handle: async (request: any) => {
      encryption = request.headers['x-amz-server-side-encryption'];
      return { response: { statusCode: request.method === 'GET' ? 404 : 200, headers: {}, body: Readable.from([]) } };
    },
  } });
  try {
    const storage = new ObjectStorage(settings, client);
    await storage.put('lesson.txt', Buffer.from('lesson'), 'text/plain', 'lesson.txt');
    assert.equal(encryption, 'AES256');
    await assert.rejects(storage.get('missing.txt'));
  } finally { client.destroy(); }
});
