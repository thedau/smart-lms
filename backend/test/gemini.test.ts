import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geminiComplete, geminiEmbed, listGeminiModels } from '../src/gemini';

const settings = { apiKey: 'test-key-not-a-real-credential', model: 'gemini-3.1-flash-lite' };

test('Gemini sends server-side key and structured JSON settings without exposing reasoning', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');
    assert.equal((init!.headers as Record<string,string>)['x-goog-api-key'], settings.apiKey);
    assert.ok(!String(url).includes(settings.apiKey));
    const body = JSON.parse(String(init!.body));
    assert.deepEqual(body.systemInstruction.parts, [{ text: 'Return a quiz' }]);
    assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: 'Course document' }] }]);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.equal(body.generationConfig.maxOutputTokens, 8192);
    assert.deepEqual(body.generationConfig.thinkingConfig,{thinkingLevel:'minimal'});
    assert.ok(!('temperature' in body.generationConfig));
    return Response.json({ candidates: [{ content: { parts: [{ thought: true, text: 'internal reasoning' }, { text: '{"questions":[]}' }] } }] });
  };
  assert.equal(await geminiComplete(settings, 'Return a quiz', 'Course document', 8192, true), '{"questions":[]}');
});

test('Gemini embeddings request database dimensions and normalize a nonzero vector', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent');
    const body = JSON.parse(String(init!.body));
    assert.equal(body.outputDimensionality, 1024);
    assert.deepEqual(body.content.parts, [{ text: 'Course text' }]);
    return Response.json({ embedding: { values: [3, 4, ...Array(1022).fill(0)] } });
  };
  const values = await geminiEmbed({ ...settings, model: 'models/gemini-embedding-2' }, 'Course text', 1024);
  assert.equal(values.length, 1024);
  assert.equal(values[0], 0.6);
  assert.equal(values[1], 0.8);
  assert.ok(Math.abs(Math.hypot(...values) - 1) < 1e-12);
});

test('Gemini rejects failed HTTP responses and blocked or empty generated answers', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => Response.json({ error: { message: settings.apiKey } }, { status: 429 });
  await assert.rejects(geminiComplete(settings, 'system', 'input', 100), error => {
    assert.equal((error as Error).message, 'Gemini returned HTTP 429');
    assert.ok(!(error as Error).message.includes(settings.apiKey));
    return true;
  });
  globalThis.fetch = async () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } });
  await assert.rejects(geminiComplete(settings, 'system', 'input', 100), /no answer/);
});

test('Gemini fails on incompatible embedding dimensions and never accepts malformed model URLs', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => Response.json({ embedding: { values: Array(3072).fill(1) } });
  await assert.rejects(geminiEmbed(settings, 'input', 1024), /dimensions/);
  globalThis.fetch = async () => Response.json({ embedding: { values: Array(1024).fill(0) } });
  await assert.rejects(geminiEmbed(settings, 'input', 1024), /invalid embedding/);
  globalThis.fetch = async () => { throw new Error('Network must not be called for invalid settings'); };
  await assert.rejects(geminiComplete({ ...settings, model: '../unexpected?key=secret' }, '', '', 10), /model ID/);
  await assert.rejects(geminiComplete({ ...settings, apiKey: '' }, '', '', 10), /GEMINI_API_KEY/);
});

test('Gemini model discovery paginates with a private header and returns only valid model metadata',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});let calls=0;
 globalThis.fetch=async(url,init)=>{
  const parsed=new URL(String(url));assert.equal(parsed.origin,'https://generativelanguage.googleapis.com');
  assert.equal(parsed.pathname,'/v1beta/models');assert.ok(!String(url).includes(settings.apiKey));
  assert.equal((init!.headers as Record<string,string>)['x-goog-api-key'],settings.apiKey);
  if(calls++===0)return Response.json({models:[{name:'models/gemini-embedding-001',supportedGenerationMethods:['embedContent']},{name:'../invalid',supportedGenerationMethods:['embedContent']}],nextPageToken:'page-two'});
  assert.equal(parsed.searchParams.get('pageToken'),'page-two');
  return Response.json({models:[{name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent',7]}]});
 };
 assert.deepEqual(await listGeminiModels(settings.apiKey),[{name:'gemini-embedding-001',methods:['embedContent']},{name:'gemini-2.5-flash',methods:['generateContent']}]);
 assert.equal(calls,2);
});

test('Gemini model discovery does not expose provider error bodies or credentials',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async()=>Response.json({error:{message:settings.apiKey}},{status:403});
 await assert.rejects(listGeminiModels(settings.apiKey),error=>{assert.equal((error as Error).message,'Gemini model listing returned HTTP 403');return true;});
 await assert.rejects(listGeminiModels(''),/GEMINI_API_KEY is required/);
});

test('Gemini 3 text models use compatible thinking levels without adding Gemini 3 settings to older models',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});const requests:any[]=[];
 globalThis.fetch=async(_url,init)=>{requests.push(JSON.parse(String(init!.body)));return Response.json({candidates:[{content:{parts:[{text:'ok'}]}}]});};
 await geminiComplete({...settings,model:'gemini-3.8-flash'},'system','text',100);
 await geminiComplete({...settings,model:'gemini-2.5-flash'},'system','text',100);
 assert.deepEqual(requests[0].generationConfig.thinkingConfig,{thinkingLevel:'low'});
 assert.ok(!('thinkingConfig' in requests[1].generationConfig));
});

test('Gemini transport timeouts explain the operation deadline without leaking request details',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async()=>{throw new DOMException(settings.apiKey,'TimeoutError');};
 await assert.rejects(geminiComplete(settings,'system','text',100),/90 giây/);
 await assert.rejects(geminiEmbed(settings,'text',1024),/25 giây/);
});
