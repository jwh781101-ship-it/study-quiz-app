import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// 사진 풀이를 Claude 먼저 보내는 설정(PHOTO_SOLVE_ENGINE=claude)과 기본(Gemini 먼저)의 동작을 확인한다.
// 운영에서는 Vercel 환경 변수 PHOTO_SOLVE_ENGINE=claude 를 Production에 두면 켜지고, 변수를 지우면 Gemini 우선으로 돌아간다.
const root=new URL('../',import.meta.url);
const serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL='data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64');
const jobsCode=fs.readFileSync(new URL('src/app/lib/ai-jobs.js',root),'utf8');
const jobsURL='data:text/javascript;base64,'+Buffer.from(jobsCode).toString('base64');
const afterURL='data:text/javascript;base64,'+Buffer.from('export const after=fn=>{if(typeof globalThis.__after==="function")globalThis.__after(fn);};').toString('base64');
const routeCode=fs.readFileSync(new URL('src/app/api/generate/route.js',root),'utf8').replace("'../../lib/ai-server'",JSON.stringify(serverURL)).replace("'next/server'",JSON.stringify(afterURL)).replace("'../../lib/ai-jobs'",JSON.stringify(jobsURL));
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(routeCode).toString('base64'));

const KEY='test-gemini-key-never-on-client';
let calls,gemini,claude,row;
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
beforeEach(()=>{
 process.env.ANTHROPIC_API_KEY='test-only';
 process.env.GEMINI_API_KEY=KEY;
 delete process.env.GEMINI_MODEL;
 delete process.env.PHOTO_SOLVE_ENGINE;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
 process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';
 calls=[];gemini=[];claude=[];row={daily_count:0,last_used_date:today()};
 globalThis.__client=()=>({auth:{getUser:async()=>({data:{user:{id:'test-user'}}})},from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{...row}}),insert(){return {select:async()=>({data:[{ip:'test'}]})};},update(v){const expected={};return {eq(k,val){expected[k]=val;return this;},is(k,val){expected[k]=val;return this;},select:async()=>{if((expected.daily_count??null)!==(row.daily_count??null)||(expected.last_used_date??null)!==(row.last_used_date??null))return {data:[]};row={...row,...v};return {data:[{ip:'test'}]};}};}})});
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  calls.push({url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}});
  if(url.includes('generativelanguage.googleapis.com')){
   const q=gemini.shift();
   if(q instanceof Error)throw q;
   if(q instanceof Response)return q;
   if(url.includes('streamGenerateContent'))return sseResponse(q||[]);
   return Response.json(q||gem('{}'));
  }
  const q=claude.shift();
  if(q instanceof Error)throw q;
  if(q instanceof Response)return q;
  return Response.json(q||{stop_reason:'end_turn',content:[{type:'text',text:'{}'}]});
 };
});

const gem=value=>({candidates:[{content:{parts:[{text:value}]},finishReason:'STOP'}]});
const sseResponse=payloads=>new Response(payloads.map(p=>'data: '+JSON.stringify(p)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
const claudeText=text=>({stop_reason:'end_turn',content:[{type:'text',text}]});
const claudeSse=text=>{const events=[{type:'message_start',message:{id:'x'}},{type:'content_block_start',index:0,content_block:{type:'text'}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}];return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});};
const failure=()=>new Response('{"error":{"message":"boom"}}',{status:500,headers:{'content-type':'application/json'}});
const image={type:'image/png',base64:'iVBORw0KGgo='};
const solveBody={operation:'photo_chat_solve',images:[image],supplement:'',grade:'중2',hintOnly:false};
const req=(b,accept)=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',...(accept?{accept}:{})},body:JSON.stringify(b)});
const geminiCalls=()=>calls.filter(c=>c.url.includes('generativelanguage'));
const claudeCalls=()=>calls.filter(c=>c.url.includes('api.anthropic.com'));

test('설정이 없으면 사진 풀이는 기존처럼 Gemini가 먼저다',async()=>{
 gemini.push(gem('제미나이 풀이'));
 const r=await POST(req(solveBody));
 assert.deepEqual(await r.json(),{response:'제미나이 풀이',reviewed:false,truncated:false});
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
});

test('PHOTO_SOLVE_ENGINE=claude 이면 사진 풀이는 Claude가 먼저이고 Gemini는 부르지 않는다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 claude.push(claudeText('클로드 풀이'));
 const r=await POST(req(solveBody));
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{response:'클로드 풀이',reviewed:false,truncated:false});
 assert.equal(claudeCalls().length,1);
 assert.equal(geminiCalls().length,0);
 assert.deepEqual(claudeCalls()[0].body.output_config,{effort:'medium'});
});

test('Claude가 실패하면 Gemini가 이어받고 Claude는 다시 부르지 않는다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 claude.push(failure());
 gemini.push(gem('제미나이 대신 풀이'));
 const r=await POST(req(solveBody));
 assert.equal(r.status,200);
 assert.equal((await r.json()).response,'제미나이 대신 풀이');
 assert.equal(claudeCalls().length,1);
 assert.equal(geminiCalls().length,1);
});

test('Claude와 Gemini가 모두 실패하면 오류를 돌려주고 Claude를 두 번 부르지 않는다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 claude.push(failure());
 gemini.push(failure(),failure());
 const r=await POST(req(solveBody));
 assert.ok(r.status>=500);
 assert.equal(claudeCalls().length,1);
 assert.equal(geminiCalls().length,2);
});

test('스트리밍도 Claude가 먼저이고 글자가 나가기 전에 실패하면 Gemini로 넘어간다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  calls.push({url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}});
  if(url.includes('generativelanguage'))return sseResponse([{candidates:[{content:{parts:[{text:'제미나이 스트림'}]},finishReason:'STOP'}]}]);
  return failure();
 };
 const r=await POST(req(solveBody,'application/x-ndjson'));
 const wire=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.deepEqual(wire,[{type:'text_delta',delta:'제미나이 스트림'},{type:'complete',reviewed:false,truncated:false}]);
 assert.equal(claudeCalls().length,1);
 assert.equal(geminiCalls().length,1);
});

test('스트리밍에서 Claude가 성공하면 Gemini를 부르지 않는다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  calls.push({url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}});
  if(url.includes('generativelanguage'))throw new Error('Gemini must not be called');
  return claudeSse('클로드 스트림');
 };
 const r=await POST(req(solveBody,'application/x-ndjson'));
 const wire=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.deepEqual(wire,[{type:'text_delta',delta:'클로드 스트림'},{type:'complete',reviewed:false,truncated:false}]);
 assert.equal(geminiCalls().length,0);
 assert.equal(claudeCalls()[0].body.stream,true);
});

test('설정을 켜도 사진 풀이가 아닌 요청은 그대로 Gemini가 먼저다',async()=>{
 process.env.PHOTO_SOLVE_ENGINE='claude';
 gemini.push(gem('문제 모음'));
 const r=await POST(req({operation:'photo_chat_quiz',images:[image],supplement:'',settings:{grade:'중2',subject:'과학',difficulty:'medium',scope:'image_only',questionCount:3,englishType:'mixed'}}));
 assert.equal(r.status,200);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
});
