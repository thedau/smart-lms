import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { S3Client } from '@aws-sdk/client-s3';
import { ObjectStorage, readStorageSettings, storageClientOptions } from '../src/object-storage';

const env = {
  STORAGE_PROVIDER: 'r2', R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'lms-documents',
  R2_ACCESS_KEY_ID: 'test-access-key', R2_SECRET_ACCESS_KEY: 'test-secret-for-sdk-tests-only',
};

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

test('real SDK signs R2 PUT/GET/DELETE without AWS SSE or optional checksum headers', async () => {
  const settings = readStorageSettings(env);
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
      assert.equal(request.hostname, `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`);
      assert.equal(request.path, `/lms-documents/${key}`);
      assert.match(request.headers.authorization, /test-access-key/);
      assert.match(request.headers.authorization, /\/auto\/s3\/aws4_request/);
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
    assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
    assert.equal(url.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
    assert.ok(url.searchParams.get('X-Amz-Signature'));
    assert.ok(!url.toString().includes(env.R2_SECRET_ACCESS_KEY));
  } finally { client.destroy(); }
});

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
