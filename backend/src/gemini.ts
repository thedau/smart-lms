type GeminiSettings = { apiKey: string; model: string };

export async function listGeminiModels(apiKey:string):Promise<{name:string;methods:string[]}[]> {
 if(!apiKey.trim())throw new Error('GEMINI_API_KEY is required');
 const models:{name:string;methods:string[]}[]=[];
 let token='';
 for(let page=0;page<5;page++){
  const url=new URL('https://generativelanguage.googleapis.com/v1beta/models');
  url.searchParams.set('pageSize','1000');if(token)url.searchParams.set('pageToken',token);
  const response=await fetch(url,{headers:{'x-goog-api-key':apiKey.trim()},signal:AbortSignal.timeout(25_000)});
  if(!response.ok)throw new Error(`Gemini model listing returned HTTP ${response.status}`);
  const data=await response.json() as any;
  for(const model of data.models || []){
   if(typeof model.name==='string'&&/^models\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(model.name)&&Array.isArray(model.supportedGenerationMethods)){
    models.push({name:model.name.slice(7),methods:model.supportedGenerationMethods.filter((m:unknown)=>typeof m==='string')});
   }
  }
  if(!data.nextPageToken)return models;
  if(typeof data.nextPageToken!=='string')throw new Error('Invalid Gemini model listing');
  token=data.nextPageToken;
 }
 throw new Error('Gemini model listing exceeded pagination limit');
}

async function request(settings: GeminiSettings, operation: string, body: unknown): Promise<any> {
  const model = settings.model.trim().replace(/^models\//, '');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(model)) throw new Error('Invalid Gemini model ID');
  if (!settings.apiKey.trim()) throw new Error('GEMINI_API_KEY is required');
  const timeout = operation === 'generateContent' ? 90_000 : 25_000;
  let response:Response;
  try { response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:${operation}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.apiKey.trim() },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  }); } catch(error:any) {
    if(error?.name==='TimeoutError'||error?.name==='AbortError')throw new Error(`Gemini chưa phản hồi trong ${timeout/1000} giây. Hãy thử lại với ít câu hỏi hơn.`);
    throw error;
  }
  if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}`);
  return response.json();
}

export async function geminiComplete(settings: GeminiSettings, system: string, user: string, maxTokens: number, json = false): Promise<string> {
  const model=settings.model.trim().replace(/^models\//,'');
  const isGemini3Text=/^gemini-3[.-]/.test(model)&&!/(image|tts|live)/.test(model);
  const thinkingLevel=model.startsWith('gemini-3.1-flash-lite')?'minimal':'low';
  const result = await request(settings, 'generateContent', {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { maxOutputTokens: maxTokens, ...(isGemini3Text?{thinkingConfig:{thinkingLevel}}:{}), ...(json ? { responseMimeType: 'application/json' } : {}) },
  });
  const text = result.candidates?.[0]?.content?.parts
    ?.filter((part: any) => !part.thought && typeof part.text === 'string').map((part: any) => part.text).join('');
  if (!text?.trim()) throw new Error('Gemini returned no answer; check model access and safety blocking');
  return text;
}

export async function geminiEmbed(settings: GeminiSettings, text: string, dimensions: number): Promise<number[]> {
  const result = await request(settings, 'embedContent', {
    content: { parts: [{ text }] }, outputDimensionality: dimensions,
  });
  const values: unknown = result.embedding?.values;
  if (!Array.isArray(values) || values.length !== dimensions || values.some(v => typeof v !== 'number' || !Number.isFinite(v))) {
    throw new Error('Gemini embedding dimensions or values do not match the database configuration');
  }
  const norm = Math.hypot(...values);
  if (!Number.isFinite(norm) || norm === 0) throw new Error('Gemini returned an invalid embedding');
  return values.map(value => value / norm);
}
