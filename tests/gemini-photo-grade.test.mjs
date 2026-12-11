import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL='data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64');
await import(serverURL);
const jobsCode=fs.readFileSync(new URL('src/app/lib/ai-jobs.js',root),'utf8');
const jobsURL='data:text/javascript;base64,'+Buffer.from(jobsCode).toString('base64');
// next/server 의 after() 는 테스트에서 즉시 실행 대기열에 넣거나 무시한다.
const afterURL='data:text/javascript;base64,'+Buffer.from('export const after=fn=>{if(typeof globalThis.__after==="function")globalThis.__after(fn);};').toString('base64');
const routeCode=fs.readFileSync(new URL('src/app/api/generate/route.js',root),'utf8').replace("'../../lib/ai-server'",JSON.stringify(serverURL)).replace("'next/server'",JSON.stringify(afterURL)).replace("'../../lib/ai-jobs'",JSON.stringify(jobsURL));
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(routeCode).toString('base64'));
const marksCode=fs.readFileSync(new URL('src/app/lib/photo-marks.js',root),'utf8');
const marks=await import('data:text/javascript;base64,'+Buffer.from(marksCode).toString('base64'));

const KEY='test-gemini-key-never-on-client';
let calls,geminiQueue,claudeQueue,row;
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
beforeEach(()=>{
 process.env.ANTHROPIC_API_KEY='test-only';
 process.env.GEMINI_API_KEY=KEY;
 delete process.env.GEMINI_MODEL;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
 process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';
 calls=[];geminiQueue=[];claudeQueue=[];row={daily_count:0,last_used_date:today()};
 globalThis.__client=()=>({auth:{getUser:async()=>({data:{user:{id:'test-user'}}})},from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{...row}}),update(v){const expected={};return {eq(k,val){expected[k]=val;return this;},is(k,val){expected[k]=val;return this;},async select(){if((expected.daily_count??null)!==(row.daily_count??null)||(expected.last_used_date??null)!==(row.last_used_date??null))return {data:[]};row={...row,...v};return {data:[{ip:'test'}]};}};}})});
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  const entry={url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}};
  calls.push(entry);
  if(url.includes('generativelanguage.googleapis.com')){
   const q=geminiQueue.shift();
   if(q instanceof Error)throw q;
   if(q instanceof Response)return q;
   return Response.json(q||geminiOk({results:[]}));
  }
  const q=claudeQueue.shift();
  if(q instanceof Error)throw q;
  return Response.json(q||{stop_reason:'end_turn',content:[{type:'text',text:'{}'}]});
 };
 });

const geminiOk=value=>({candidates:[{content:{parts:[{text:typeof value==='string'?value:JSON.stringify(value)}]},finishReason:'STOP'}]});
const req=b=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
const img={type:'image/png',base64:'iVBORw0KGgo='};
const body=(extra={})=>({operation:'grade_photo_beta',images:[img],supplement:'',...extra});
const box={x:.1,y:.2,width:.05,height:.03};
const item=(x={})=>({number:'1',pageIndex:0,status:'correct',studentAnswer:'②',correctAnswer:'②',explanation:'계산하면 ②입니다.',confident:true,studentAnswerState:'present',correctAnswerKnown:true,questionType:'multiple_choice',numberBoxCertain:true,answerBoxCertain:true,correctChoiceCertain:true,questionNumberBox:box,answerBox:{x:.2,y:.3,width:.12,height:.03},correctChoiceBox:{x:.2,y:.3,width:.12,height:.03},...x});
const claudeResult=v=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(v)}]});
const geminiCall=()=>calls.find(c=>c.url.includes('generativelanguage'));

test('photo grading goes to Gemini with the image, prompt and JSON schema',async()=>{
 geminiQueue.push(geminiOk({results:[item()]}));
 const r=await POST(req(body({supplement:'1번만'})));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(calls.length,1);
 const call=geminiCall();
 assert.match(call.url,/\/v1beta\/models\/gemini-4-hydrogen:generateContent$/);
 assert.ok(!call.url.includes(KEY),'the key must not travel in the URL');
 assert.equal(call.headers['x-goog-api-key'],KEY);
 assert.equal(call.body.contents[0].parts[0].inlineData.mimeType,'image/png');
 assert.equal(call.body.contents[0].parts[0].inlineData.data,img.base64);
 const prompt=JSON.parse(call.body.contents[0].parts[1].text);
 assert.equal(prompt.supplement,'1번만');
 assert.match(prompt.rules,/번호, 바로 이어지는 문제 본문과 첫 줄의 선택지/);
 assert.match(prompt.rules,/정규화 좌표/);
 assert.equal(call.body.generationConfig.responseMimeType,'application/json');
 const schema=call.body.generationConfig.responseJsonSchema;
 assert.equal(schema.properties.results.items.properties.questionNumberBox.type,'object');
 assert.deepEqual(schema.properties.results.items.properties.questionNumberBox.required,undefined,'Gemini may omit an uncertain box instead of returning null');
 assert.ok(!JSON.stringify(schema).includes('"type":"null"'));
 assert.equal(out.results[0].status,'correct');
 assert.deepEqual(out.results[0].questionNumberBox,box);
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(row.daily_count,12);
 assert.ok(!JSON.stringify(out).includes(KEY),'the key must never reach the client');
});

test('Gemini 0~1000 coordinates are converted before photo-marks draws them',async()=>{
 geminiQueue.push(geminiOk({results:[item({questionNumberBox:{x:100,y:200,width:50,height:30},answerBox:{x:200,y:300,width:120,height:30},correctChoiceBox:{x:200,y:300,width:120,height:30}})]}));
 const out=await (await POST(req(body()))).json();
 assert.deepEqual(out.results[0].questionNumberBox,box);
 assert.deepEqual(out.results[0].answerBox,{x:.2,y:.3,width:.12,height:.03});
 const drawn=marks.buildMarks(out,{width:1200,height:1600});
 const circle=drawn.find(m=>m.kind==='number');
 assert.ok(circle);
 assert.equal(circle.mark,'circle');
 assert.deepEqual(marks.gradeCounts(out.results),{total:1,correct:1,incorrect:0,unanswered:0,unclear:0});
});

test('percent coordinates and array boxes from Gemini are accepted, mixed scales are dropped',async()=>{
 geminiQueue.push(geminiOk({results:[item({questionNumberBox:{x:10,y:20,width:5,height:3},answerBox:[20,30,12,3]}),item({number:'2',questionNumberBox:{x:.1,y:200,width:.05,height:.03}})]}));
 const {results}=await (await POST(req(body()))).json();
 assert.deepEqual(results[0].questionNumberBox,box);
 assert.deepEqual(results[0].answerBox,{x:.2,y:.3,width:.12,height:.03});
 assert.equal(results[1].questionNumberBox,null);
});

test('GEMINI_MODEL selects another model without a code change',async()=>{
 process.env.GEMINI_MODEL='gemini-3.8-flash';
 geminiQueue.push(geminiOk({results:[item()]}));
 const out=await (await POST(req(body()))).json();
 assert.match(geminiCall().url,/\/models\/gemini-3\.8-flash:generateContent$/);
 assert.equal(out.engine.model,'gemini-3.8-flash');
});

for(const missing of [undefined,'','   '])test('a missing Gemini key falls back to the Claude engine ('+JSON.stringify(missing)+')',async()=>{
 if(missing===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=missing;
 claudeQueue.push(claudeResult({results:[item()]}));
 const out=await (await POST(req(body()))).json();
 assert.equal(calls.length,1);
 assert.match(calls[0].url,/api\.anthropic\.com/);
 assert.equal(calls[0].body.model,'claude-sonnet-5-5');
 assert.equal(out.results[0].status,'correct');
 assert.deepEqual(out.engine,{provider:'claude',model:'claude-sonnet-5-5'});
 assert.equal(row.daily_count,12);
});

test('Gemini quota and server errors move to the next model, and Claude only when both fail',async()=>{
 geminiQueue.push(new Response(JSON.stringify({error:{code:429,message:'quota'}}),{status:429,headers:{'Content-Type':'application/json'}}));
 geminiQueue.push(geminiOk({results:[item()]}));
 const first=await POST(req(body()));
 assert.equal(first.status,200);
 const firstOut=await first.json();
 assert.deepEqual(firstOut.engine,{provider:'gemini',model:'gemini-3.5-flash'});
 assert.equal(calls.length,2);
 assert.match(calls[1].url,/\/models\/gemini-3\.5-flash:generateContent$/);
 assert.equal(row.daily_count,12);

 calls.length=0;row.daily_count=0;row.photo_daily_count=0;
 geminiQueue.push(Object.assign(new Error('socket closed'),{name:'TypeError'}));
 geminiQueue.push(new Response(JSON.stringify({error:{code:503}}),{status:503,headers:{'Content-Type':'application/json'}}));
 claudeQueue.push(claudeResult({results:[item({status:'incorrect'})]}));
 const second=await (await POST(req(body()))).json();
 assert.equal(second.results[0].status,'incorrect');
 assert.deepEqual(second.engine,{provider:'claude',model:'claude-sonnet-5-5'});
 assert.equal(calls.length,3);
});

test('a malformed or refused Gemini answer falls back instead of showing a broken result',async()=>{
 geminiQueue.push(geminiOk('{"results":[{"number":"1",'),geminiOk('{"results":['));
 claudeQueue.push(claudeResult({results:[item()]}));
 assert.equal((await (await POST(req(body()))).json()).engine.provider,'claude');

 calls.length=0;row.daily_count=0;row.photo_daily_count=0;
 geminiQueue.push({promptFeedback:{blockReason:'SAFETY'}},{promptFeedback:{blockReason:'SAFETY'}});
 claudeQueue.push(claudeResult({results:[item()]}));
 assert.equal((await (await POST(req(body()))).json()).engine.provider,'claude');

 calls.length=0;row.daily_count=0;row.photo_daily_count=0;
 geminiQueue.push({candidates:[{content:{parts:[]},finishReason:'SAFETY'}]},{candidates:[{content:{parts:[]},finishReason:'SAFETY'}]});
 claudeQueue.push(claudeResult({results:[item()]}));
 assert.equal((await (await POST(req(body()))).json()).engine.provider,'claude');
});

test('a timed out Gemini call ends the request instead of charging a second engine',async()=>{
 geminiQueue.push(Object.assign(new Error('aborted'),{name:'AbortError'}));
 const r=await POST(req(body()));
 assert.equal(r.status,504);
 assert.equal(calls.length,1);
 assert.ok(!calls.some(c=>/api\.anthropic\.com/.test(c.url)));
 assert.equal(row.daily_count,0);
});

test('Gemini output is normalized like Claude output and never echoes the image',async()=>{
 geminiQueue.push(geminiOk({results:[item({studentAnswerState:'blank',studentAnswer:'',status:'correct'}),item({number:'2',pageIndex:1}),{number:'3'}]}));
 const out=await (await POST(req(body()))).json();
 assert.deepEqual(out.results.map(x=>x.status),['unanswered','correct','unclear']);
 assert.equal(out.results[0].studentAnswer,'');
 assert.equal(out.results[0].confident,false);
 assert.ok(!JSON.stringify(out).includes(img.base64));
 assert.equal(out.verification.status,'not_reviewed');
});
