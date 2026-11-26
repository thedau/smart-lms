import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { readStorageSettings } from './object-storage';
import { validateAwsProfile } from './aws-profile';
const objectStorage = readStorageSettings();
export const config = {
 host:process.env.HOST||'0.0.0.0',port: Number(process.env.PORT || 3000), databaseUrl: process.env.DATABASE_URL || 'postgresql://lms:lms@localhost:5432/lms',
 ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true, ...(process.env.DB_SSL_CA ? {ca:readFileSync(process.env.DB_SSL_CA,'utf8')} : {}) } : false as false,
 jwtSecret: process.env.JWT_SECRET || '', accessTtl:Number(process.env.JWT_ACCESS_TTL_SECONDS || 900), refreshDays:Number(process.env.REFRESH_TTL_DAYS || 7),
 storage:objectStorage.provider, objectStorage, uploadDir:process.env.UPLOAD_DIR || './uploads', bucket:objectStorage.bucket, region:process.env.AWS_REGION || 'ap-southeast-1'
};
export function validateConfig() {
 validateAwsProfile();
 for(const [name,value,min,max] of [['PORT',config.port,1,65535],['JWT_ACCESS_TTL_SECONDS',config.accessTtl,60,3600],['REFRESH_TTL_DAYS',config.refreshDays,1,30]] as const){if(!Number.isInteger(value)||value<min||value>max)throw new Error(`Invalid ${name}`);}
 if(config.jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
}
