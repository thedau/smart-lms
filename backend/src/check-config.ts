import { config, validateConfig } from './config';

try {
 validateConfig();
 console.log(`PASS: ${process.env.DEPLOYMENT_TARGET || 'local/custom'} configuration; storage=${config.storage}, AI=${config.llm}, embeddings=${config.embedding}/${config.dimensions}. No cloud requests made.`);
} catch (error) {
 console.error(error instanceof Error ? error.message : 'Invalid backend configuration');
 process.exitCode = 1;
}
