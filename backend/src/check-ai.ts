import 'dotenv/config';
import { config, validateConfig } from './config';
import { completeJson, embed } from './ai.provider';

async function main() {
  if (process.argv.includes('--help')) {
    console.log('ai:check: make one embedding request and one JSON generation request using synthetic text. Uses the configured provider quota; never prints keys or vectors. Configure the backend environment first.');
    return;
  }
  validateConfig();
  if (config.llm === 'demo' || config.embedding === 'demo') throw new Error('Configure real LLM and embedding providers before running ai:check');
  const vector = await embed('Học tập với tài liệu của khóa học.');
  console.log(`PASS: real embedding provider returned ${vector.length} dimensions`);
  const response = await completeJson('Chỉ trả đối tượng JSON {"status":"ok"}.', 'Kiểm tra kết nối Smart LMS.');
  if (response.status !== 'ok') throw new Error('AI did not return the expected JSON object');
  console.log('PASS: real model returned valid JSON');
}

main().catch(() => {
  console.error('FAIL: verify provider settings, model IDs, API key, quota and embedding dimensions. No credentials were logged.');
  process.exitCode = 1;
});
