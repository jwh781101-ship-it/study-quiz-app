import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const server=await import('data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64'));

const KEY='test-gemini-key';
let calls,gemini,claude;
beforeEach(()=>{
 process.env.ANTHROPIC_API_KEY='test-only';
 process.env.GEMINI_API_KEY=KEY;
 delete process.env.GEMINI_MODEL;
 delete process.env.GEMINI_MODELS;
 calls=[];gemini=[];claude=[];
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  calls.push({url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}});
  if(url.includes('generativelanguage.googleapis.com')){
   const q=gemini.shift();
   if(q instanceof Error)throw q;
   if(q instanceof Response)return q;
   if(url.includes('streamGenerateContent'))return sseResponse(q||[]);
   return Response.json(q||gem());
  }
  const q=claude.shift();
  if(q instanceof Error)throw q;
  if(q instanceof Response)return q;
  return Response.json(q||{stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({ok:true})}]});
 };
});

const gem=value=>({candidates:[{content:{parts:[{text:typeof value==='string'?value:JSON.stringify(value)}]},finishReason:'STOP'}]});
const sseResponse=payloads=>new Response(payloads.map(p=>'data: '+JSON.stringify(p)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
const failure=(status,message='upstream')=>new Response(JSON.stringify({error:{code:status,message}}),{status,headers:{'Content-Type':'application/json'}});
const geminiCalls=()=>calls.filter(c=>c.url.includes('generativelanguage'));
const claudeCalls=()=>calls.filter(c=>c.url.includes('api.anthropic.com'));
const modelOf=call=>decodeURIComponent(call.url.match(/\/models\/([^:]+):/)[1]);
const schema=server.obj({ok:{type:'boolean'}});
const structured=extra=>({schema,system:server.SYSTEM,content:'검사',maxTokens:100,...extra});

test('the default Gemini chain is hydrogen then 3.5-flash, deduplicated',()=>{
 assert.deepEqual(server.geminiModels({}),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.deepEqual(server.geminiModels({GEMINI_MODEL:'gemini-3.5-flash'}),['gemini-3.5-flash','gemini-4-hydrogen']);
 assert.deepEqual(server.geminiModels({GEMINI_MODELS:' gemini-4-hydrogen , gemini-3.5-flash '}),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.deepEqual(server.geminiModels({GEMINI_MODEL:'gemini-4-hydrogen',GEMINI_MODELS:'gemini-3.5-flash,gemini-4-hydrogen'}),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.deepEqual(server.geminiModels({GEMINI_MODEL:'',GEMINI_MODELS:''}),['gemini-4-hydrogen','gemini-3.5-flash']);
});

test('the first model answering ends the call: one request, engine names the real model',async()=>{
 gemini.push(gem({ok:true}));
 const out=await server.askAI(structured());
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(out.data.ok,true);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
 assert.equal(modelOf(geminiCalls()[0]),'gemini-4-hydrogen');
});

for(const [label,failure_] of [
 ['a 503','503'],
 ['a 429','429'],
 ['a connection error','network'],
 ['broken JSON','json'],
 ['a schema violation','schema'],
 ['a safety block','safety'],
]){
 test('a failed hydrogen call moves straight to 3.5-flash without calling Claude ('+label+')',async()=>{
  if(failure_==='network')gemini.push(Object.assign(new Error('socket hang up'),{name:'TypeError'}));
  else if(failure_==='json')gemini.push(gem('{"ok":'));
  else if(failure_==='schema')gemini.push(gem({wrong:1}));
  else if(failure_==='safety')gemini.push({promptFeedback:{blockReason:'SAFETY'}});
  else gemini.push(failure(Number(failure_)));
  gemini.push(gem({ok:true}));
  const out=await server.askAI(structured());
  assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-3.5-flash'});
  assert.deepEqual(geminiCalls().map(modelOf),['gemini-4-hydrogen','gemini-3.5-flash']);
  assert.equal(claudeCalls().length,0);
 });
}

test('when the whole Gemini chain fails the Claude engine answers',async()=>{
 gemini.push(failure(503),failure(429));
 const out=await server.askAI(structured());
 assert.deepEqual(out.engine,{provider:'claude',model:'claude-sonnet-5-5'});
 assert.deepEqual(geminiCalls().map(modelOf),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.equal(claudeCalls().length,1);
 assert.equal(claudeCalls()[0].body.model,'claude-sonnet-5-5');
});

test('a timeout ends with 504 and never charges a second model or Claude',async()=>{
 gemini.push(Object.assign(new Error('aborted'),{name:'AbortError'}));
 await assert.rejects(()=>server.askAI(structured()),e=>e.status===504);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
});

test('an upstream 504 is treated as a timeout, not as a fallback reason',async()=>{
 gemini.push(failure(504));
 await assert.rejects(()=>server.askAI(structured()),e=>e.status===504||e.status===502);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
});

test('natural text answers follow the same chain',async()=>{
 gemini.push(failure(500));
 gemini.push({candidates:[{content:{parts:[{text:'플래시 답변'}]},finishReason:'STOP'}]});
 const out=await server.askTextAI({system:server.SYSTEM,content:'질문',maxTokens:100});
 assert.equal(out.response,'플래시 답변');
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-3.5-flash'});
 assert.deepEqual(geminiCalls().map(modelOf),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.equal(claudeCalls().length,0);
});

test('streaming falls back to the next model only before the first chunk',async()=>{
 gemini.push(failure(503));
 gemini.push([{candidates:[{content:{parts:[{text:'플래시 '}]}}]},{candidates:[{content:{parts:[{text:'답변'}]},finishReason:'STOP'}]}]);
 const chunks=[];
 const out=await server.askTextStreamAI({system:server.SYSTEM,content:'질문',maxTokens:100,onTextChunk:c=>chunks.push(c)});
 assert.deepEqual(chunks,['플래시 ','답변']);
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-3.5-flash'});
 assert.deepEqual(geminiCalls().map(modelOf),['gemini-4-hydrogen','gemini-3.5-flash']);
 assert.equal(claudeCalls().length,0);
});

test('streaming never switches engine after a chunk already reached the user',async()=>{
 gemini.push([{candidates:[{content:{parts:[{text:'나간 답'}]}}]},{error:{message:'boom'}}]);
 const chunks=[];
 await assert.rejects(()=>server.askTextStreamAI({system:server.SYSTEM,content:'질문',maxTokens:100,onTextChunk:c=>chunks.push(c)}));
 assert.deepEqual(chunks,['나간 답']);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
});

test('GEMINI_MODEL still pins the first model of the chain',async()=>{
 process.env.GEMINI_MODEL='gemini-3.8-flash';
 gemini.push(failure(503));
 gemini.push(gem({ok:true}));
 const out=await server.askAI(structured());
 assert.deepEqual(geminiCalls().map(modelOf),['gemini-3.8-flash','gemini-4-hydrogen']);
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
});
