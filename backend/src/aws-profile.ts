// Explicit production profile: local development can still run without an AWS account.
export function validateAwsProfile(env: NodeJS.ProcessEnv = process.env) {
 if (env.DEPLOYMENT_TARGET !== 'aws') return;
 const required = ['DATABASE_URL','DB_SSL_CA','JWT_SECRET','AWS_REGION','S3_DOCS_BUCKET','ORIGIN_SECRET','BACKEND_LOG_GROUP'];
 for (const key of required) {
  const value = env[key]?.trim();
  if (!value || /REPLACE|RDS_ENDPOINT|URL_ENCODED_PASSWORD|YOUR_/i.test(value)) throw new Error(`AWS profile requires a configured ${key}`);
 }
 if (env.NODE_ENV !== 'production') throw new Error('AWS profile requires NODE_ENV=production');
 if (env.AWS_REGION !== 'ap-southeast-2') throw new Error('AWS profile requires the selected Region ap-southeast-2');
 if (env.AWS_DEFAULT_REGION && env.AWS_DEFAULT_REGION !== env.AWS_REGION) throw new Error('AWS_DEFAULT_REGION must match the selected Region');
 if (env.DB_SSL !== 'true') throw new Error('AWS profile requires DB_SSL=true with the RDS CA');
 if (env.STORAGE_PROVIDER !== 's3') throw new Error('AWS profile requires STORAGE_PROVIDER=s3');
 if (!/^[a-zA-Z0-9]{40,100}$/.test(env.ORIGIN_SECRET!)) throw new Error('ORIGIN_SECRET must match the CloudFormation secret: 40-100 letters/digits');
 if (env.TRUST_PROXY !== '1') throw new Error('AWS profile requires TRUST_PROXY=1 behind nginx');
 if (env.SEED_DEMO === 'true') throw new Error('AWS profile must not enable SEED_DEMO');
 let url: URL;
 try { url = new URL(env.DATABASE_URL!); } catch { throw new Error('Invalid AWS DATABASE_URL'); }
 if (!['postgres:','postgresql:'].includes(url.protocol) || !url.username || !url.password || !url.hostname.endsWith('.rds.amazonaws.com')) throw new Error('AWS DATABASE_URL must use an authenticated RDS PostgreSQL endpoint');
 if (!url.hostname.endsWith('.ap-southeast-2.rds.amazonaws.com')) throw new Error('RDS endpoint must be in the selected Region ap-southeast-2');
 // pg URL SSL parameters can replace the explicit ssl object and its CA validation.
 if ([...url.searchParams.keys()].some(key => key.toLowerCase().startsWith('ssl'))) throw new Error('Configure RDS TLS with DB_SSL and DB_SSL_CA, without SSL query parameters in DATABASE_URL');
}
