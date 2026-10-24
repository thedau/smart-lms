import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export type StorageSettings = {
  provider: 'local' | 's3' | 'r2';
  bucket: string;
  region: string;
  endpoint?: string;
  credentials?: { accessKeyId: string; secretAccessKey: string };
};

export function readStorageSettings(env: NodeJS.ProcessEnv = process.env): StorageSettings {
  const provider = env.STORAGE_PROVIDER || 'local';
  if (!['local', 's3', 'r2'].includes(provider)) throw new Error('STORAGE_PROVIDER must be local, s3 or r2');
  if (provider === 'local') return { provider, bucket: '', region: env.AWS_REGION || 'ap-southeast-1' };
  if (provider === 's3') {
    if (!env.S3_DOCS_BUCKET?.trim()) throw new Error('S3_DOCS_BUCKET is required for S3 storage');
    return { provider, bucket: env.S3_DOCS_BUCKET.trim(), region: env.AWS_REGION || 'ap-southeast-1' };
  }

  for (const name of ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']) {
    if (!env[name]?.trim()) throw new Error(`${name} is required for R2 storage`);
  }
  const accountId = env.R2_ACCOUNT_ID!.trim();
  if (!/^[a-f0-9]{32}$/i.test(accountId)) throw new Error('R2_ACCOUNT_ID must be a 32-character account ID');
  const bucket = env.R2_BUCKET!.trim();
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error('R2_BUCKET must be a valid bucket name');
  const endpoint = env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`;
  let url: URL;
  try { url = new URL(endpoint); } catch { throw new Error('Invalid R2_ENDPOINT'); }
  // An explicit endpoint supports jurisdiction-specific R2 buckets, not public r2.dev URLs.
  const hostPattern = new RegExp(`^${accountId}(?:\\.[a-z0-9-]+)?\\.r2\\.cloudflarestorage\\.com$`, 'i');
  if (url.protocol !== 'https:' || !hostPattern.test(url.hostname) || url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('R2_ENDPOINT must be an HTTPS S3 API endpoint belonging to R2_ACCOUNT_ID');
  }
  return { provider: 'r2', bucket, region: 'auto', endpoint: url.origin, credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID!.trim(), secretAccessKey: env.R2_SECRET_ACCESS_KEY!.trim(),
  } };
}

export function storageClientOptions(settings: StorageSettings): S3ClientConfig {
  if (settings.provider === 'local') throw new Error('Local storage does not use an S3 client');
  if (settings.provider === 's3') return { region: settings.region }; // AWS default credential chain / EC2 IAM Role.
  return {
    region: 'auto', endpoint: settings.endpoint, credentials: settings.credentials, forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  };
}

export class ObjectStorage {
  private readonly client: S3Client;
  constructor(private readonly settings: StorageSettings, client?: S3Client) {
    this.client = client || new S3Client(storageClientOptions(settings));
  }
  async put(key: string, body: Buffer, contentType: string, filename: string): Promise<void> {
    await this.client.send(new PutObjectCommand({
      Bucket: this.settings.bucket, Key: key, Body: body, ContentType: contentType,
      ContentDisposition: disposition(filename), CacheControl: 'private, no-store',
      // AWS SSE-S3 is explicit; R2 already encrypts at rest and does not use this AWS header.
      ...(this.settings.provider === 's3' ? { ServerSideEncryption: 'AES256' as const } : {}),
    }), { abortSignal: AbortSignal.timeout(30_000) });
  }
  async get(key: string): Promise<Buffer> {
    const object = await this.client.send(new GetObjectCommand({ Bucket: this.settings.bucket, Key: key }), { abortSignal: AbortSignal.timeout(30_000) });
    if (!object.Body) throw new Error('Object storage returned no document body');
    return Buffer.from(await object.Body.transformToByteArray());
  }
  downloadUrl(key: string, filename: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.settings.bucket, Key: key, ResponseContentDisposition: disposition(filename) }), { expiresIn: 300 });
  }
  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.settings.bucket, Key: key }), { abortSignal: AbortSignal.timeout(30_000) });
  }
}

function disposition(filename: string): string { return `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`; }
