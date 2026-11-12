import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { readStorageSettings } from './object-storage';
import { validateAwsProfile } from './aws-profile';
const objectStorage = readStorageSettings();
export const config = {
 host:process.env.HOST||'0.0.0.0',port: Number(process.env.PORT || 3000), databaseUrl: process.env.DATABASE_URL || 'postgresql://lms:lms@localhost:5432/lms',
 ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true, ...(process.env.DB_SSL_CA ? {ca:readFileSync(process.env.DB_SSL_CA,'utf8')} : {}) } : false as false,
 jwtSecret: process.env.JWT_SECRET || '', accessTtl:Number(process.env.JWT_ACCESS_TTL_SECONDS || 900), refreshDays:Number(process.env.REFRESH_TTL_DAYS || 7),
 llm:process.env.LLM_PROVIDER || 'demo', embedding:process.env.EMBEDDING_PROVIDER || 'demo', dimensions:Number(process.env.EMBEDDING_DIMENSIONS || 1024),
 storage:objectStorage.provider, objectStorage, uploadDir:process.env.UPLOAD_DIR || './uploads', bucket:objectStorage.bucket, region:process.env.AWS_REGION || 'ap-southeast-1', aiDailyLimit:Number(process.env.AI_DAILY_LIMIT_PER_USER || 30)
};
export function validateConfig() {
 validateAwsProfile();
 for(const [name,value,min,max] of [['PORT',config.port,1,65535],['JWT_ACCESS_TTL_SECONDS',config.accessTtl,60,3600],['REFRESH_TTL_DAYS',config.refreshDays,1,30],['AI_DAILY_LIMIT_PER_USER',config.aiDailyLimit,1,10000]] as const){if(!Number.isInteger(value)||value<min||value>max)throw new Error(`Invalid ${name}`);}
 if(config.jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
 if(!['demo','http','bedrock','gemini'].includes(config.llm) || !['demo','http','bedrock','gemini'].includes(config.embedding)) throw new Error('Unsupported AI provider');
 if(!Number.isInteger(config.dimensions) || config.dimensions < 16 || config.dimensions > 2000) throw new Error('Invalid embedding dimensions');
 if(config.llm==='http' && (!process.env.LLM_API_URL || !process.env.LLM_MODEL || !process.env.LLM_API_KEY)) throw new Error('HTTP LLM requires URL, model and key');
 if(config.embedding==='http' && (!process.env.EMBEDDING_API_URL || !process.env.EMBEDDING_MODEL_ID || !process.env.EMBEDDING_API_KEY)) throw new Error('HTTP embeddings require URL, model and key');
 if(config.llm==='bedrock' && !process.env.BEDROCK_MODEL_ID) throw new Error('BEDROCK_MODEL_ID is required');
 if(config.embedding==='bedrock' && !process.env.EMBEDDING_MODEL_ID) throw new Error('EMBEDDING_MODEL_ID is required');
 if((config.llm==='gemini'||config.embedding==='gemini')&&!process.env.GEMINI_API_KEY?.trim())throw new Error('GEMINI_API_KEY is required');
 if(config.llm==='gemini'&&!process.env.LLM_MODEL?.trim())throw new Error('LLM_MODEL is required for Gemini');
 if(config.embedding==='gemini'&&!process.env.EMBEDDING_MODEL_ID?.trim())throw new Error('EMBEDDING_MODEL_ID is required for Gemini');
}
