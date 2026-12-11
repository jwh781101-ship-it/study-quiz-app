import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL='data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64');
const server=await import(serverURL);
const jobsCode=fs.readFileSync(new URL('src/app/lib/ai-jobs.js',root),'utf8');
const jobsURL='data:text/javascript;base64,'+Buffer.from(jobsCode).toString('base64');
// next/server 의 after() 는 테스트에서 즉시 실행 대기열에 넣거나 무시한다.
const afterURL='data:text/javascript;base64,'+Buffer.from('export const after=fn=>{if(typeof globalThis.__after==="function")globalThis.__after(fn);};').toString('base64');
const routeCode=fs.readFileSync(new URL('src/app/api/generate/route.js',root),'utf8').replace("'../../lib/ai-server'",JSON.stringify(serverURL)).replace("'next/server'",JSON.stringify(afterURL)).replace("'../../lib/ai-jobs'",JSON.stringify(jobsURL));
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(routeCode).toString('base64'));
const englishCode=fs.readFileSync(new URL('src/app/api/english/route.js',root),'utf8').replace("'../../lib/ai-server'",JSON.stringify(serverURL));
const english=await import('data:text/javascript;base64,'+Buffer.from(englishCode).toString('base64'));

const KEY='test-gemini-key-never-on-client';
let calls,gemini,claude,row;
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
beforeEach(()=>{
 process.env.ANTHROPIC_API_KEY='test-only';
 process.env.GEMINI_API_KEY=KEY;
 delete process.env.GEMINI_MODEL;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
 process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';
 calls=[];gemini=[];claude=[];row={daily_count:0,last_used_date:today()};
 globalThis.__client=()=>({auth:{getUser:async()=>({data:{user:{id:'test-user'}}})},from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{...row}}),insert(){return {select:async()=>({data:[{ip:'test'}]})};},update(v){const expected={};return {eq(k,val){expected[k]=val;return this;},is(k,val){expected[k]=val;return this;},select:async()=>{if((expected.daily_count??null)!==(row.daily_count??null)||(expected.last_used_date??null)!==(row.last_used_date??null))return {data:[]};row={...row,...v};return {data:[{ip:'test'}]};}};}})});
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  const entry={url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}};
  calls.push(entry);
  if(url.includes('generativelanguage.googleapis.com')){
   const q=gemini.shift();
   if(q instanceof Error)throw q;
   if(q instanceof Response)return q;
   if(typeof q==='string'&&q.startsWith('stream:'))return sseResponse(JSON.parse(q.slice(7)));
   if(url.includes('streamGenerateContent'))return sseResponse(q||[]);
   return Response.json(q||gem({}));
  }
  const q=claude.shift();
  if(q instanceof Error)throw q;
  if(q instanceof Response)return q;
  return Response.json(q||{stop_reason:'end_turn',content:[{type:'text',text:'{}'}]});
 };
});

const gem=value=>({candidates:[{content:{parts:[{text:typeof value==='string'?value:JSON.stringify(value)}]},finishReason:'STOP'}]});
const sseResponse=payloads=>new Response(payloads.map(p=>'data: '+JSON.stringify(p)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
const claudeResult=value=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(value)}]});
const req=b=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
const askReq=(b,accept='application/json')=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',...(accept?{accept}:{})},body:JSON.stringify(b)});
const geminiCalls=()=>calls.filter(c=>c.url.includes('generativelanguage'));
const claudeCalls=()=>calls.filter(c=>c.url.includes('api.anthropic.com'));
const image={type:'image/png',base64:'iVBORw0KGgo='};
const question=(id=1,extra={})=>({id,type:'객관식',question:'문제 '+id,options:['① 산소','② 물','③ 포도당','④ 빛','⑤ 질소'],answer:'① 산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.',...extra});
const quiz=()=>({error:'',topic:'광합성',questions:[question(1),question(2),question(3)]});
const quizBody=()=>({operation:'quiz',sourceText:'광합성에서 산소를 생성한다.',settings:{grade:'중2',subject:'과학',difficulty:'medium',scope:'image_only',questionCount:3,englishType:'mixed'}});
const passedReview=()=>({ok:true,issues:[],verified_ids:[1,2,3]});
const solution=()=>({is_valid:true,reject_reason:'',problem:'33번 도형 문제',subject:'수학',answer:'2',steps:[{step:1,title:'계산',content:'계산하면 2입니다.'}],key_concept:'도형',tip:''});
const photoSolution=(extra={})=>({number:'33',problem:'삼각형의 넓이',is_valid:true,reason:'',answer:'6',steps:[{title:'공식',content:'밑변×높이÷2'}],key_concept:'넓이',tip:'',...extra});
const photoQuizBody=(extra={})=>({operation:'quiz_photos',images:[image],supplement:'',settings:quizBody().settings,...extra});

test('every structured path asks Gemini first, with the key in a header and a JSON schema',async()=>{
 gemini.push(gem(quiz()),gem(passedReview()));
 const r=await POST(req(quizBody()));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(geminiCalls().length,2,'generation and independent audit both go to Gemini');
 assert.equal(claudeCalls().length,0);
 assert.equal(out.meta.verified,true);
 assert.deepEqual(out.meta.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(out.meta.model,'gemini-4-hydrogen');
 const [generation,audit]=geminiCalls();
 assert.match(generation.url,/\/v1beta\/models\/gemini-4-hydrogen:generateContent$/);
 assert.ok(!generation.url.includes(KEY),'the key must not travel in the URL');
 assert.equal(generation.headers['x-goog-api-key'],KEY);
 assert.equal(generation.body.generationConfig.responseMimeType,'application/json');
 assert.equal(generation.body.generationConfig.responseJsonSchema.properties.questions.type,'array');
 assert.equal(generation.body.systemInstruction.parts[0].text,server.SYSTEM);
 const ask=JSON.parse(generation.body.contents[0].parts[0].text);
 assert.equal(ask.settings.grade,'중2');
 assert.match(ask.task,/연습 문제를 출제/);
 assert.equal(audit.body.generationConfig.responseJsonSchema.properties.ok.type,'boolean');
 assert.equal(row.daily_count,4);
 assert.ok(!JSON.stringify(out).includes(KEY));
});

test('GEMINI_MODEL overrides the model for every call',async()=>{
 process.env.GEMINI_MODEL='gemini-3.5-flash';
 gemini.push(gem(quiz()),gem(passedReview()));
 const out=await (await POST(req(quizBody()))).json();
 assert.ok(geminiCalls().every(c=>c.url.includes('/models/gemini-3.5-flash:generateContent')));
 assert.equal(out.meta.model,'gemini-3.5-flash');
});

test('a Gemini 503, 429 or broken JSON moves to the next model and the answer still arrives',async()=>{
 gemini.push(new Response(JSON.stringify({error:{code:503}}),{status:503,headers:{'Content-Type':'application/json'}}),gem(quiz()),gem(passedReview()));
 const first=await POST(req(quizBody()));
 assert.equal(first.status,200);
 assert.equal(claudeCalls().length,0,'the second Gemini model answers instead of Claude');
 assert.deepEqual(geminiCalls().map(c=>c.url.match(/\/models\/([^:]+):/)[1]),['gemini-4-hydrogen','gemini-3.5-flash','gemini-4-hydrogen']);
 assert.deepEqual((await first.json()).meta.engine,{provider:'gemini',model:'gemini-3.5-flash'});

 calls.length=0;gemini.length=0;claude.length=0;row={daily_count:0,last_used_date:today()};
 gemini.push(new Response(JSON.stringify({error:{code:429,message:'quota'}}),{status:429,headers:{'Content-Type':'application/json'}}),gem(quiz()),gem(passedReview()));
 assert.equal((await POST(req(quizBody()))).status,200);
 assert.equal(claudeCalls().length,0);

 calls.length=0;gemini.length=0;claude.length=0;row={daily_count:0,last_used_date:today()};
 gemini.push(gem('{"topic":'),gem(quiz()),gem(passedReview()));
 assert.equal((await POST(req(quizBody()))).status,200);
 assert.equal(claudeCalls().length,0);
});

test('when both Gemini models fail the request still lands on Claude',async()=>{
 gemini.push(new Response(JSON.stringify({error:{code:503}}),{status:503,headers:{'Content-Type':'application/json'}}),new Response(JSON.stringify({error:{code:503}}),{status:503,headers:{'Content-Type':'application/json'}}));
 claude.push(claudeResult(quiz()),claudeResult(passedReview()));
 const r=await POST(req(quizBody()));
 assert.equal(r.status,200);
 assert.equal(claudeCalls().length,2);
 assert.equal(claudeCalls()[0].body.model,'claude-sonnet-5-5');
 assert.deepEqual((await r.json()).meta.engine,{provider:'claude',model:'claude-sonnet-5-5'});
});

test('a Gemini schema violation or safety refusal reaches Claude only after both models fail',async()=>{
 gemini.push(gem({error:'',topic:'광합성'}),gem({error:'',topic:'광합성'}));
 claude.push(claudeResult(quiz()),claudeResult(passedReview()));
 const r=await POST(req(quizBody()));
 assert.equal(r.status,200);
 assert.equal(claudeCalls().length,2);
 assert.deepEqual((await r.json()).meta.engine,{provider:'claude',model:'claude-sonnet-5-5'});

 calls.length=0;gemini.length=0;claude.length=0;row={daily_count:0,last_used_date:today()};
 gemini.push({promptFeedback:{blockReason:'SAFETY'}},{promptFeedback:{blockReason:'SAFETY'}});
 claude.push(claudeResult(quiz()),claudeResult(passedReview()));
 assert.equal((await POST(req(quizBody()))).status,200);
 assert.equal(claudeCalls().length,2);
});

test('a Gemini timeout ends the request without charging a second engine',async()=>{
 gemini.push(Object.assign(new Error('aborted'),{name:'AbortError'}));
 const r=await POST(req(quizBody()));
 assert.equal(r.status,504);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
 assert.equal(row.daily_count,0);
});

test('short-answer and essay quizzes keep options null through Gemini',async()=>{
 const short=()=>({error:'',topic:'광합성',questions:[1,2,3].map(id=>({id,type:'단답형',question:'문제 '+id,options:null,answer:'산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.'}))});
 gemini.push(gem(short()),gem({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req({...quizBody(),settings:{...quizBody().settings,questionType:'short'}}));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.ok(out.questions.every(q=>q.type==='단답형'&&q.options===null));
 const schema=geminiCalls()[0].body.generationConfig.responseJsonSchema;
 assert.ok(schema.properties.questions.items.properties.options.anyOf,'the schema still allows options to be null');
});

test('extra helper fields from Gemini are pruned to the requested schema',async()=>{
 const noisy=quiz();
 noisy.questions[0].difficulty='easy';
 noisy.confidence=0.9;
 gemini.push(gem(noisy),gem(passedReview()));
 const out=await (await POST(req(quizBody()))).json();
 assert.equal(out.questions[0].difficulty,undefined);
 assert.equal(out.confidence,undefined);
 const target=out.questions.find(q=>q.question==='문제 1');
 assert.match(target.answer,/^[①②③④⑤] 산소$/);
 assert.ok(target.options.includes(target.answer));
});

test('text problems are solved and audited on Gemini with the photo attached',async()=>{
 gemini.push(gem(solution()),gem({ok:true,issues:[],verified_ids:[1]}));
 const body={operation:'solve',sourceText:'삼각형의 밑변은 4cm, 높이는 3cm',grade:'중2',hintOnly:false,images:[image]};
 const r=await POST(req(body));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(geminiCalls().length,2);
 assert.equal(claudeCalls().length,0);
 assert.deepEqual(out.meta.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(out.meta.verified,true);
 const parts=geminiCalls()[0].body.contents[0].parts;
 assert.equal(parts[0].inlineData.mimeType,'image/png');
 assert.equal(parts[0].inlineData.data,image.base64);
 assert.equal(JSON.parse(parts[1].text).source,'삼각형의 밑변은 4cm, 높이는 3cm');
});

test('short-answer grading goes to Gemini Lite first',async()=>{
 gemini.push(gem({result:'정답',score:100,feedback:'핵심을 정확히 짚었습니다.'}));
 const body={operation:'grade',question:{question:'광합성에서 생성되는 기체는?',answer:'산소',explanation:'광합성에서 산소를 생성한다.'},studentAnswer:'산소'};
 const r=await POST(req(body));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(out.result,'정답');
 assert.equal(geminiCalls().length,1);
 assert.equal(geminiCalls()[0].body.generationConfig.responseJsonSchema.properties.result.enum.includes('부분정답'),true);
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-3.5-flash-lite'});
});

test('photo text extraction goes to Gemini and keeps its usable flag',async()=>{
 gemini.push(gem({usable:false,text:'1 + [판독 불가] = 3',warnings:['수식 일부가 흐립니다.']}));
 const r=await POST(req({operation:'extract',images:[image]}));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(out.usable,false);
 assert.equal(geminiCalls().length,1);
 assert.equal(geminiCalls()[0].body.generationConfig.responseJsonSchema.properties.usable.type,'boolean');
});

test('photo quiz generation runs on Gemini and is balanced server-side',async()=>{
 gemini.push(gem({error:'',...quiz()}));
 const r=await POST(req(photoQuizBody()));
 const out=await r.json();
 assert.equal(r.status,200);
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
 assert.deepEqual(out.meta.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(out.meta.model,'gemini-4-hydrogen');
 assert.equal(out.questions.length,3);
 assert.ok(out.questions.every(q=>/^[①②③④⑤]/.test(q.answer)));
});

test('photo chat answers with Gemini text instead of Claude',async()=>{
 gemini.push({candidates:[{content:{parts:[{text:'정답은 2입니다.'}]},finishReason:'STOP'}]});
 const r=await POST(req({operation:'photo_chat_solve',images:[image],supplement:'33번만',grade:'중2',hintOnly:false}));
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{response:'정답은 2입니다.',reviewed:false,truncated:false});
 assert.equal(geminiCalls().length,1);
 assert.equal(claudeCalls().length,0);
 const call=geminiCalls()[0];
 assert.match(call.url,/streamGenerateContent|generateContent$/);
 assert.equal(call.body.generationConfig.responseMimeType,undefined,'natural text keeps no JSON mode');
 assert.equal(call.body.contents[0].parts[0].inlineData.data,image.base64);
});

test('photo chat streaming relays Gemini text deltas',async()=>{
 gemini.push([{candidates:[{content:{parts:[{text:'정답은 '}]}}]},{candidates:[{content:{parts:[{text:'2입니다.'}]},finishReason:'STOP'}]}]);
 const r=await POST(askReq({operation:'photo_chat_solve',images:[image],supplement:'',grade:'중2',hintOnly:false},'application/x-ndjson'));
 assert.equal(r.status,200);
 assert.match(r.headers.get('content-type'),/ndjson/);
 const events=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.deepEqual(events,[{type:'text_delta',delta:'정답은 '},{type:'text_delta',delta:'2입니다.'},{type:'complete',reviewed:false,truncated:false}]);
 assert.equal(geminiCalls().length,1);
 assert.match(geminiCalls()[0].url,/streamGenerateContent\?alt=sse/);
});

test('photo chat streaming falls back to Claude only when Gemini fails before any text',async()=>{
 gemini.push(new Response('{"error":{"message":"boom"}}',{status:500,headers:{'content-type':'application/json'}}));
 const events=[{type:'message_start',message:{id:'x'}},{type:'content_block_start',index:0,content_block:{type:'text'}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:'클로드 답변'}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}];
 const body=events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('');
 globalThis.fetch=async(u,o)=>{
  const url=typeof u==='string'?u:u.url;
  calls.push({url,body:o?.body?JSON.parse(o.body):null,headers:o?.headers||{}});
  if(url.includes('generativelanguage'))return new Response('{"error":{"message":"boom"}}',{status:500,headers:{'content-type':'application/json'}});
  return new Response(body,{headers:{'content-type':'text/event-stream'}});
 };
 const r=await POST(askReq({operation:'photo_chat_solve',images:[image],supplement:'',grade:'중2',hintOnly:false},'application/x-ndjson'));
 const wire=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.deepEqual(wire,[{type:'text_delta',delta:'클로드 답변'},{type:'complete',reviewed:false,truncated:false}]);
 assert.equal(claudeCalls().length,1);
});

test('english material generation and its audit also run on Gemini',async()=>{
 const words=()=>({theme:'학습',words:Array.from({length:8},(_,i)=>({word:'word'+i,pronunciation:'발음',meaning:'뜻',example:'Example sentence.',example_kr:'예문',tip:'예문을 복습하세요.'}))});
 gemini.push(gem(words()),gem({ok:true}));
 const r=await english.POST(new Request('https://app.test/api/english',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'영어 단어 JSON "words"'})}));
 assert.equal(r.status,200);
 assert.equal((await r.json()).words.length,8);
 assert.equal(geminiCalls().length,2);
 assert.equal(claudeCalls().length,0);
 assert.equal(geminiCalls()[0].body.generationConfig.responseJsonSchema.properties.words.type,'array');
});

test('english audit failure repairs once, still on Gemini, then verifies again',async()=>{
 const words=()=>({theme:'학습',words:Array.from({length:8},(_,i)=>({word:'word'+i,pronunciation:'발음',meaning:'뜻',example:'Example sentence.',example_kr:'예문',tip:'예문을 복습하세요.'}))});
 gemini.push(gem(words()),gem({ok:false}),gem(words()),gem({ok:true}));
 const r=await english.POST(new Request('https://app.test/api/english',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:'영어 단어 JSON "words"'})}));
 assert.equal(r.status,200);
 assert.equal(geminiCalls().length,4);
 assert.equal(claudeCalls().length,0);
});

test('without GEMINI_API_KEY every path keeps using Claude',async()=>{
 delete process.env.GEMINI_API_KEY;
 claude.push(claudeResult(quiz()),claudeResult(passedReview()));
 const out=await (await POST(req(quizBody()))).json();
 assert.equal(geminiCalls().length,0);
 assert.equal(claudeCalls().length,2);
 assert.deepEqual(out.meta.engine,{provider:'claude',model:'claude-sonnet-5-5'});
 assert.equal(out.meta.model,'claude-sonnet-5-5');
});

test('photo grading still prefers Gemini and reports the engine',async()=>{
 const box={x:.1,y:.2,width:.05,height:.03};
 gemini.push(gem({results:[{number:'1',pageIndex:0,status:'correct',studentAnswer:'②',correctAnswer:'②',explanation:'맞습니다.',confident:true,studentAnswerState:'present',correctAnswerKnown:true,questionType:'multiple_choice',numberBoxCertain:true,answerBoxCertain:true,correctChoiceCertain:true,questionNumberBox:box,answerBox:box,correctChoiceBox:box}]}));
 const out=await (await POST(req({operation:'grade_photo_beta',images:[image],supplement:''}))).json();
 assert.equal(out.results[0].status,'correct');
 assert.deepEqual(out.engine,{provider:'gemini',model:'gemini-4-hydrogen'});
 assert.equal(geminiCalls().length,1);
});
