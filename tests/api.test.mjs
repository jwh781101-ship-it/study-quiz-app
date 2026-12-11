import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
let serverCode=fs.readFileSync(new URL('src/app/lib/ai-server.js',root),'utf8').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL='data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64');
const server=await import(serverURL);
const jobsCode=fs.readFileSync(new URL('src/app/lib/ai-jobs.js',root),'utf8');
const jobsURL='data:text/javascript;base64,'+Buffer.from(jobsCode).toString('base64');
// next/server 의 after() 는 테스트에서 즉시 실행 대기열에 넣거나 무시한다.
const afterURL='data:text/javascript;base64,'+Buffer.from('export const after=fn=>{if(typeof globalThis.__after==="function")globalThis.__after(fn);};').toString('base64');
const routeCode=fs.readFileSync(new URL('src/app/api/generate/route.js',root),'utf8').replace("'../../lib/ai-server'",JSON.stringify(serverURL)).replace("'next/server'",JSON.stringify(afterURL)).replace("'../../lib/ai-jobs'",JSON.stringify(jobsURL));
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(routeCode).toString('base64'));
let calls,queue,row;
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
beforeEach(()=>{process.env.ANTHROPIC_API_KEY='test-only';process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';calls=[];queue=[];row={daily_count:0,last_used_date:today()};globalThis.__client=()=>({auth:{getUser:async()=>({data:{user:{id:'test-user'}}})},from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{...row}}),update(v){const expected={};return {eq(k,val){expected[k]=val;return this;},is(k,val){expected[k]=val;return this;},async select(){if((expected.daily_count??null)!==(row.daily_count??null)||(expected.last_used_date??null)!==(row.last_used_date??null))return {data:[]};row={...row,...v};return {data:[{ip:'test'}]};}};}})});globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));let q=queue.shift();if(q instanceof Error)throw q;if(!q){const body=JSON.parse(o.body);const content=body.messages?.[0]?.content;const last=Array.isArray(content)?content.at(-1)?.text:'';try{const review=JSON.parse(last);if(review.solutions)q={stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({issues:[],reviewed_numbers:review.solutions.map(x=>x.number),missing_numbers:[]})}]};}catch{}}return Response.json(q||{content:[{type:'text',text:'{}'}],stop_reason:'end_turn'});};});
const req=b=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});
const model=v=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(v)}]});
const q=(id=1)=>({id,type:'객관식',question:'문제 '+id,options:['① 산소','② 물','③ 포도당','④ 빛','⑤ 질소'],answer:'① 산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.'});
const quiz=()=>({topic:'광합성',questions:[q(1),q(2),q(3)]});
const quizBody=()=>({operation:'quiz',sourceText:'광합성에서 산소를 생성한다.',settings:{grade:'중2',subject:'과학',difficulty:'medium',scope:'image_only',questionCount:3,englishType:'mixed'}});
test('valid quiz accepted',()=>assert.ok(server.validQuiz(quiz(),3,'광합성에서 산소를 생성한다.')));
for(const [name,change] of [['count',v=>v.questions.pop()],['duplicate id',v=>v.questions[1].id=1],['duplicate question',v=>v.questions[1].question=v.questions[0].question],['missing source',v=>v.questions[0].source_quote='없는 인용'],['answer mismatch',v=>v.questions[0].answer='① 없는 답'],['duplicate option',v=>v.questions[0].options[1]='② 산소'],['wrong type',v=>v.questions[0].type='참거짓'],['empty explanation',v=>v.questions[0].explanation='']])test('reject '+name,()=>{const v=quiz();change(v);assert.equal(server.validQuiz(v,3,'광합성에서 산소를 생성한다.'),false);});
for(const [name,b] of [['legacy',{prompt:'x'}],['too many questions',{...quizBody(),settings:{...quizBody().settings,questionCount:100}}],['empty source',{...quizBody(),sourceText:''}],['bad image',{operation:'extract',images:[{type:'image/png',base64:'AAAA'}]}],['ambiguous grade',{operation:'grade',question:{},studentAnswer:'x'}]])test('400 before upstream '+name,async()=>{const r=await POST(req(b));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('cross-origin rejected',async()=>{const r=await POST(new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',origin:'https://evil.test'},body:JSON.stringify(quizBody())}));assert.equal(r.status,403);});
test('invalid JSON rejected',async()=>{const r=await POST(new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:'{'}));assert.equal(r.status,400);});
test('missing type rejected',async()=>assert.equal((await POST(new Request('https://app.test/api/generate',{method:'POST',body:'{}'}))).status,415));
test('quota enforced before AI',async()=>{row.daily_count=77;assert.equal((await POST(req(quizBody()))).status,429);assert.equal(calls.length,0);});
test('verified quiz accepted with schema and new model',async()=>{queue.push(model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2,3]}));const r=await POST(req(quizBody()));assert.equal(r.status,200);assert.equal((await r.json()).meta.verified,true);assert.equal(calls.length,2);assert.equal(calls[0].model,'claude-sonnet-5-5');assert.ok(calls[0].output_config.format.schema);assert.equal(row.daily_count,4);});
test('AI reviewer failure blocks result',async()=>{queue.push(model({error:'',...quiz()}),model({ok:false,issues:[{id:2,reason:'multiple answers'}],verified_ids:[1,3]}),model({error:'',...quiz()}),model({ok:false,issues:[{id:2,reason:'multiple answers'}],verified_ids:[1,3]}));assert.equal((await POST(req(quizBody()))).status,422);});
test('단원·주제만 입력해도 주제 모드로 출제한다',async()=>{const topic='일차부등식의 활용';const quizTopic={...quiz(),questions:quiz().questions.map(item=>({...item,source_quote:topic}))};queue.push(model({error:'',...quizTopic}),model({ok:true,issues:[],verified_ids:[1,2,3]}));const body={...quizBody(),sourceText:topic,settings:{...quizBody().settings,subject:'수학',scope:'image_plus'}};const r=await POST(req(body));assert.equal(r.status,200);const prompt=JSON.stringify(calls[0]);assert.match(prompt,/사용자가 학습 원문 대신 주제/);assert.match(prompt,/학년·과목 설정과 주제\(단원\) 문구에 맞춰/);assert.equal(calls.length,2);});

test('단원만 골라 10문제 객관식을 내도 자료 인용 검사를 요구하지 않는다',async()=>{
 const topic='전기와 자기';
 const options=['① 전류의 세기','② 전압의 크기','③ 저항의 크기','④ 전류의 방향','⑤ 전력의 양'];
 const questions=Array.from({length:10},(_,i)=>({id:i+1,type:'객관식',question:'전기와 자기 '+(i+1)+'번 문항',options,answer:'① 전류의 세기',explanation:'전류의 세기는 1초 동안 도선을 지난 전하의 양이다.',source_quote:i%2?'전기 회로에서 전류는 +극에서 -극으로 흐른다.':''}));
 queue.push(model({error:'',topic:'전기와 자기',questions}),model({ok:true,issues:[],verified_ids:questions.map(q=>q.id)}));
 const body={operation:'quiz',sourceText:topic,settings:{grade:'중2',subject:'과학',difficulty:'medium',scope:'image_only',questionCount:10,questionType:'choice',englishType:'mixed'}};
 const r=await POST(req(body));
 assert.equal(r.status,200);
 const d=await r.json();
 assert.equal(d.questions.length,10);
 assert.ok(d.questions.every(q=>q.type==='객관식'&&q.source_quote===topic),'자료 근거 자리에는 고른 단원 이름을 남긴다');
 assert.equal(calls.length,2);
 const task=JSON.parse(calls[0].messages[0].content).task;
 assert.match(task,/사용자가 학습 원문 대신 주제/);
 assert.match(task,/핵심 개념 안에 두고/);
 const reviewTask=JSON.parse(calls[1].messages[0].content).task;
 assert.doesNotMatch(reviewTask,/정확한 원문 인용/);
 assert.match(reviewTask,/객관식 5개 보기/);
});

test('관련 개념 포함 설정의 단원 출제도 인용 없이 끝까지 진행한다',async()=>{
 const topic='전기와 자기';
 const questions=Array.from({length:3},(_,i)=>({id:i+1,type:'객관식',question:'전기와 자기 확장 '+(i+1),options:['① 자기장','② 전압','③ 저항','④ 전류','⑤ 전력'],answer:'① 자기장',explanation:'전류가 흐르는 도선 주위에는 자기장이 생긴다.',source_quote:'전류가 흐르는 도선 주위에는 자기장이 생긴다.'}));
 queue.push(model({error:'',topic:'전기와 자기',questions}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const body={operation:'quiz',sourceText:topic,settings:{grade:'중2',subject:'과학',difficulty:'medium',scope:'image_plus',questionCount:3,questionType:'choice',englishType:'mixed'}};
 const r=await POST(req(body));
 assert.equal(r.status,200);
 assert.equal((await r.json()).questions.length,3);
 assert.match(JSON.parse(calls[0].messages[0].content).task,/관련된 개념까지 넓혀서/);
});

test('긴 학습 자료에서는 원문에 없는 인용을 계속 거부한다',async()=>{
 const bad=quiz();bad.questions[0].source_quote='원문에 전혀 없는 문장';
 queue.push(model({error:'',...bad}));
 const r=await POST(req({...quizBody(),sourceText:material}));
 assert.equal(r.status,422);
 assert.equal(calls.length,1);
 assert.match((await r.json()).error,/자료 인용/);
});
test('missing verification id blocks result',async()=>{queue.push(model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2]}),model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2]}));assert.equal((await POST(req(quizBody()))).status,422);});
test('max tokens blocks partial data',async()=>{queue.push({stop_reason:'max_tokens',content:[{type:'text',text:JSON.stringify({error:'',...quiz()})}]});assert.equal((await POST(req(quizBody()))).status,502);});
test('refusal is not a quiz',async()=>{queue.push({stop_reason:'refusal',content:[{type:'text',text:'no'}]});assert.equal((await POST(req(quizBody()))).status,502);});
test('malformed JSON blocked',async()=>{queue.push({stop_reason:'end_turn',content:[{type:'text',text:'{"topic":'}]});assert.equal((await POST(req(quizBody()))).status,502);});
test('unreadable image blocked',async()=>{queue.push(model({usable:false,text:'',warnings:['흐림']}));const r=await POST(req({operation:'extract',images:[{type:'image/png',base64:'iVBORw0KGgo='}]}));assert.equal(r.status,422);});
test('extract accepted and no image persisted',async()=>{queue.push(model({usable:true,text:'확인한 원문',warnings:[]}));const r=await POST(req({operation:'extract',images:[{type:'image/png',base64:'iVBORw0KGgo='}]}));assert.equal(r.status,200);assert.equal((await r.json()).text,'확인한 원문');});
test('grading score consistency enforced',async()=>{queue.push(model({result:'정답',score:0,feedback:'x'}),model({result:'정답',score:0,feedback:'x'}));assert.equal((await POST(req({operation:'grade',question:{question:'1+1',answer:'2',explanation:'더하기'},studentAnswer:'2'}))).status,422);});
test('grading succeeds',async()=>{queue.push(model({result:'정답',score:100,feedback:'맞습니다.'}));assert.equal((await POST(req({operation:'grade',question:{question:'1+1',answer:'2',explanation:'더하기'},studentAnswer:'2'}))).status,200);});
test('upstream timeout returns useful 504',async()=>{queue.push(Object.assign(new Error('timeout'),{name:'TimeoutError'}));assert.equal((await POST(req(quizBody()))).status,504);});
test('compare-and-swap limits concurrent reservations',async()=>{row.daily_count=8;const outcomes=await Promise.allSettled(Array.from({length:8},()=>server.usage(req(quizBody()),true)));assert.equal(row.daily_count,20);assert.equal(outcomes.filter(o=>o.status==='fulfilled').length,3);});

test('one repair recovers rejected candidate and is reviewed again',async()=>{queue.push(model({error:'',...quiz()}),model({ok:false,issues:[{id:1,reason:'recheck'}],verified_ids:[]}),model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2,3]}));const r=await POST(req(quizBody()));assert.equal(r.status,200);assert.equal(calls.length,4);assert.equal(row.daily_count,4);});

const extractBody=(extra={})=>({operation:'extract',images:[{type:'image/png',base64:'iVBORw0KGgo='}],...extra});
test('partial extract returns readable text and original warnings even when unusable',async()=>{const data={usable:false,text:'1 + [판독 불가] = 3',warnings:['수식의 일부가 흐립니다.']};queue.push(model(data));const r=await POST(req(extractBody()));assert.equal(r.status,200);assert.deepEqual(await r.json(),data);const prompt=calls[0].messages[0].content;assert.match(prompt[1].text,/추측/);assert.match(prompt[1].text,/\[판독 불가\]/);});
test('extract separates user supplement from photo transcription',async()=>{queue.push(model({usable:true,text:'사진 원문',warnings:[]}));const r=await POST(req(extractBody({supplement:'삼각형의 변은 3cm'})));assert.equal(r.status,200);const prompt=calls[0].messages[0].content;assert.match(prompt[1].text,/사진 원문이 아니라/);assert.deepEqual(JSON.parse(prompt[2].text),{구분:'사용자 보충 설명 (사진 원문 아님)',내용:'삼각형의 변은 3cm'});});
for(const supplement of [null,42,{},'x'.repeat(5001)])test('invalid supplement rejected before quota and AI '+typeof supplement,async()=>{const r=await POST(req(extractBody({supplement})));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('maximum supplement accepted',async()=>{queue.push(model({usable:false,text:'[판독 불가]',warnings:['흐림']}));const r=await POST(req(extractBody({supplement:'가'.repeat(5000)})));assert.equal(r.status,200);});
test('empty and oversized extractions yield distinct 422 errors',async()=>{queue.push(model({usable:false,text:'  ',warnings:['흐림']}),model({usable:false,text:'가'.repeat(24001),warnings:['길이 초과']}));const empty=await POST(req(extractBody()));const long=await POST(req(extractBody()));assert.equal(empty.status,422);assert.equal(long.status,422);const a=await empty.json(),b=await long.json();assert.match(a.error,/찾지 못했습니다/);assert.match(b.error,/24,000자/);assert.notEqual(a.error,b.error);});

test('unreadable marker overrides usable true and preserves text and warnings',async()=>{const data={usable:true,text:'문제 1: x + [판독 불가] = 5',warnings:['숫자 확인 필요']};queue.push(model(data));const r=await POST(req(extractBody()));assert.equal(r.status,200);assert.deepEqual(await r.json(),{...data,usable:false});assert.match(calls[0].messages[0].content[1].text,/불확실한 지점이 하나라도/);});
test('extract without unreadable marker keeps usable true',async()=>{const data={usable:true,text:'문제 1: 1 + 2 = ?',warnings:['사진 가장자리 확인']};queue.push(model(data));const r=await POST(req(extractBody()));assert.equal(r.status,200);assert.deepEqual(await r.json(),data);});

const solveBody=(extra={})=>({operation:'solve',sourceText:'확인한 33번 문제와 도형 조건',grade:'중2',hintOnly:false,...extra});
const sampleImage={type:'image/png',base64:'iVBORw0KGgo='};
const solution=()=>({is_valid:true,reject_reason:'',problem:'33번 도형 문제',subject:'수학',answer:'2',steps:[{step:1,title:'계산',content:'계산하면 2입니다.'}],key_concept:'도형',tip:''});
const passedReview=()=>({ok:true,issues:[],verified_ids:[1]});
test('solve sends photo and corrected text to initial solution and independent review',async()=>{queue.push(model(solution()),model(passedReview()));const r=await POST(req(solveBody({images:[sampleImage]})));assert.equal(r.status,200);assert.equal((await r.json()).meta.verified,true);assert.equal(calls.length,2);for(const call of calls){const content=call.messages[0].content;assert.equal(content[0].source.data,sampleImage.base64);const data=JSON.parse(content[1].text);assert.equal(data.source,'확인한 33번 문제와 도형 조건');assert.match(data.photoRules,/정정한 source 텍스트를 우선/);assert.match(data.photoRules,/추측하지 말고/);} });
test('solve sends images to repair and second review after failed verification',async()=>{queue.push(model(solution()),model({ok:false,issues:[{id:1,reason:'계산 확인'}],verified_ids:[]}),model(solution()),model(passedReview()));const r=await POST(req(solveBody({images:[sampleImage,sampleImage]})));assert.equal(r.status,200);assert.equal(calls.length,4);for(const c of calls){const content=c.messages[0].content;assert.equal(content.length,3);assert.equal(content[0].type,'image');assert.equal(content[1].type,'image');assert.equal(JSON.parse(content[2].text).source,'확인한 33번 문제와 도형 조건');}});
test('text-only solve keeps string requests and review',async()=>{queue.push(model(solution()),model(passedReview()));const r=await POST(req(solveBody()));assert.equal(r.status,200);for(const c of calls){assert.equal(typeof c.messages[0].content,'string');assert.equal(JSON.parse(c.messages[0].content).source,'확인한 33번 문제와 도형 조건');}});
test('hint with photo receives the image without independent review',async()=>{queue.push(model({is_valid:true,reject_reason:'',problem:'33번',hint1:'힌트 1',hint2:'힌트 2',hint3:'힌트 3',key_concept:'도형'}));const r=await POST(req(solveBody({hintOnly:true,images:[sampleImage]})));assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].messages[0].content[0].source.data,sampleImage.base64);});
for(const bad of [null,[],[{type:'image/png',base64:'AAAA'}],Array(6).fill(sampleImage)])test('solve invalid images rejected before usage and AI',async()=>{const r=await POST(req(solveBody({images:bad})));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('solve request body limit applies before usage and AI',async()=>{const r=await POST(req(solveBody({images:[sampleImage],padding:'x'.repeat(14*1024*1024)})));assert.equal(r.status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

const photosBody=(extra={})=>({operation:'solve_photos',images:[sampleImage],grade:'중2',hintOnly:false,...extra});
const photoSolution=(extra={})=>({number:'33',problem:'1+1은?',is_valid:true,reason:'',answer:'2',steps:[{title:'덧셈',content:'1과 1을 더합니다.'}],key_concept:'덧셈',tip:'',...extra});

const jpegDetail=(page=1,part='top-left',extra={})=>({page,part,type:'image/jpeg',base64:Buffer.from([255,216,255,224,0,16,Number(page)||0,1]).toString('base64'),...extra});
const photoQuizBody=(extra={})=>({operation:'quiz_photos',images:[sampleImage],supplement:'',settings:quizBody().settings,...extra});
const photoQuizCandidate=()=>({error:'',...quiz()});
const streamReq=(body,signal)=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},body:JSON.stringify(body),signal});
test('photo solve makes one direct image request and reports no review',async()=>{const data={solutions:[photoSolution(),photoSolution({number:'34',is_valid:false,reason:'도형 길이 판독 불가',answer:'',steps:[]})]};queue.push(model(data));const r=await POST(req(photosBody({supplement:'33번과 34번'})));const out=await r.json();assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].model,'claude-sonnet-5-5');assert.equal(row.daily_count,12);assert.equal(out.verification.status,'not_reviewed');assert.match(out.verification.warning,/재검토를 하지 않았/);assert.equal(out.solutions[1].is_valid,false);const c=calls[0].messages[0].content;assert.equal(c.filter(x=>x.type==='image').length,1);assert.match(JSON.parse(c.at(-1).text).rules,/추측하지 말고/);assert.equal(JSON.parse(c.at(-1).text).supplement,'33번과 34번');assert.ok(!JSON.stringify(out).includes(sampleImage.base64));});
test('photo hint strips possible answer leaks in model hints and metadata',async()=>{queue.push(model({solutions:[photoSolution({answer:'',steps:[{title:'정답은 2',content:'2입니다'}],key_concept:'정답 2',tip:'2'})]}));const r=await POST(req(photosBody({hintOnly:true})));const d=await r.json();assert.equal(r.status,200);assert.equal(calls.length,1);const x=d.solutions[0];assert.equal(x.answer,'');assert.equal(x.key_concept,'');assert.equal(x.tip,'');assert.doesNotMatch(JSON.stringify(x.steps),/정답은 2|2입니다/);});
test('hint containing an answer field is invalidated',async()=>{queue.push(model({solutions:[photoSolution()]}));const d=await (await POST(req(photosBody({hintOnly:true})))).json();assert.equal(d.solutions[0].is_valid,false);assert.equal(d.solutions[0].answer,'');assert.deepEqual(d.solutions[0].steps,[]);});
test('NDJSON candidate and complete are consistent and not reviewed',async()=>{queue.push(model({solutions:[photoSolution()]}));const r=await POST(streamReq(photosBody()));assert.match(r.headers.get('content-type'),/ndjson/);const events=(await r.text()).trim().split('\n').map(JSON.parse);assert.deepEqual(events.map(x=>x.type),['candidate','complete']);assert.deepEqual(events[0].data,events[1].data);assert.equal(events[1].data.verification.status,'not_reviewed');assert.equal(calls.length,1);});
test('photo solve errors do not expose upstream secrets in stream',async()=>{queue.push(new Error('secret string'));const events=(await (await POST(streamReq(photosBody()))).text()).trim();assert.match(events,/"type":"error"/);assert.doesNotMatch(events,/secret string/);assert.equal(calls.length,1);});
for(const bad of [null,[],Array(6).fill(sampleImage),[{type:'image/png',base64:'AAAA'}]])test('photo solve invalid image rejected before quota',async()=>{assert.equal((await POST(req(photosBody({images:bad})))).status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
for(const bad of [null,0,{},'x'.repeat(5001)])test('photo solve invalid supplement rejected',async()=>{assert.equal((await POST(req(photosBody({supplement:bad})))).status,400);assert.equal(calls.length,0);});
for(const solutions of [[],Array.from({length:31},(_,i)=>photoSolution({number:String(i)}))])test('photo solve empty or over 30 rejected',async()=>{queue.push(model({solutions}));assert.equal((await POST(req(photosBody()))).status,422);assert.equal(calls.length,1);});
test('photo solve preserves unaffected valid items when one malformed',async()=>{queue.push(model({solutions:[photoSolution(),photoSolution({number:'34',answer:''})]}));const d=await (await POST(req(photosBody()))).json();assert.equal(d.solutions[0].is_valid,true);assert.equal(d.solutions[1].is_valid,false);});
test('photo solve detects explicit choice contradiction',async()=>{queue.push(model({solutions:[photoSolution({answer:'①',steps:[{title:'결론',content:'정답은 ③'}]})]}));const d=await (await POST(req(photosBody()))).json();assert.equal(d.solutions[0].is_valid,false);assert.equal(d.solutions[0].answer,'');});
test('photo quiz one call accepts no exact photo quote and disclaims review',async()=>{const v=photoQuizCandidate();v.questions[0].source_quote='';queue.push(model(v));const r=await POST(req(photoQuizBody({supplement:'그림 중심'})));const d=await r.json();assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].model,'claude-sonnet-5-5');assert.equal(d.meta.verified,false);assert.equal(d.meta.review_method,'not_reviewed');assert.match(d.verification_warning,/재검토를 하지 않았/);assert.equal(d.questions[0].source_quote,'');assert.equal(row.daily_count,12);assert.ok(!JSON.stringify(d).includes(sampleImage.base64));const content=calls[0].messages[0].content;assert.equal(content.filter(x=>x.type==='image').length,1);assert.match(JSON.parse(content.at(-1).text).rules,/지어내지 마세요/);});
test('photo quiz normalizes an unambiguous choice',async()=>{const v=photoQuizCandidate();v.questions[0].answer='①';queue.push(model(v));const d=await (await POST(req(photoQuizBody()))).json();const body=x=>x.replace(/^[①②③④⑤]\s*/,'');assert.equal(body(d.questions[0].answer),body(v.questions[0].options[0]));assert.ok(d.questions[0].options.includes(d.questions[0].answer));assert.equal(calls.length,1);});
test('photo quiz excludes unsafe ambiguous choice without another call',async()=>{const v=photoQuizCandidate();v.questions[0].answer='① 물';queue.push(model(v));const r=await POST(req(photoQuizBody()));assert.equal(r.status,200);const d=await r.json();assert.equal(d.questions.length,2);assert.equal(d.meta.partial,true);assert.equal(calls.length,1);});
test('photo quiz retains fewer usable questions without repair or review',async()=>{const v=photoQuizCandidate();v.questions.pop();queue.push(model(v));const r=await POST(req(photoQuizBody()));assert.equal(r.status,200);assert.equal((await r.json()).meta.partial,true);assert.equal(calls.length,1);});
test('photo quiz reports unreadable photo without extra call',async()=>{queue.push(model({error:'도형이 잘려 있습니다.',topic:'',questions:[]}));const r=await POST(req(photoQuizBody()));assert.equal(r.status,422);assert.match(JSON.stringify(await r.json()),/도형이 잘려/);assert.equal(calls.length,1);});
test('original plus four detail views are sent once in order for both operations',async()=>{const details=['bottom-right','top-right','bottom-left','top-left'].map(x=>jpegDetail(1,x));for(const body of [photosBody({detailImages:details}),photoQuizBody({detailImages:details})]){row.daily_count=0;row.photo_daily_count=0;queue.push(model(body.operation==='solve_photos'?{solutions:[photoSolution()]}:photoQuizCandidate()));const r=await POST(req(body));assert.equal(r.status,200);const c=calls.at(-1).messages[0].content;assert.equal(c.filter(x=>x.type==='image').length,5);assert.deepEqual(c.filter(x=>x.type==='text').slice(0,-1).map(x=>x.text),['페이지 1: 원본 전체 사진','페이지 1: 같은 원본의 왼쪽 위 상세 사진','페이지 1: 같은 원본의 오른쪽 위 상세 사진','페이지 1: 같은 원본의 왼쪽 아래 상세 사진','페이지 1: 같은 원본의 오른쪽 아래 상세 사진']);}assert.equal(calls.length,2);});
for(const details of [null,{},[jpegDetail(0)],[jpegDetail(1,'center')],[jpegDetail(),jpegDetail()]])test('invalid details rejected before quota',async()=>{assert.equal((await POST(req(photosBody({detailImages:details})))).status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
for(const operation of ['solve_photos','quiz_photos'])test('3.9MB photo payload limit before quota '+operation,async()=>{const body=operation==='solve_photos'?photosBody():photoQuizBody();body.padding='x'.repeat(4*1024*1024);assert.equal((await POST(req(body))).status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
for(const operation of ['solve_photos','quiz_photos'])test('photo quota enforced '+operation,async()=>{row.daily_count=77;assert.equal((await POST(req(operation==='solve_photos'?photosBody():photoQuizBody()))).status,429);assert.equal(calls.length,0);});
test('photo upstream timeout remains 504',async()=>{queue.push(Object.assign(new Error('timeout'),{name:'TimeoutError'}));assert.equal((await POST(req(photosBody()))).status,504);assert.equal(calls.length,1);});
test('already aborted photo request avoids quota and AI',async()=>{const ac=new AbortController();ac.abort();await POST(streamReq(photosBody(),ac.signal));assert.equal(row.daily_count,0);assert.equal(calls.length,0);});

test('photo hints preserve problem-specific hints without exposing answer fields',async()=>{queue.push(model({solutions:[photoSolution({answer:'',steps:[{title:'힌트',content:'두 항을 각각 이항해 보세요.'}],key_concept:'',tip:''})]}));const d=await (await POST(req(photosBody({hintOnly:true})))).json();assert.match(d.solutions[0].steps[0].content,/이항/);assert.equal(d.solutions[0].answer,'');assert.match(d.verification.warning,/정답이 드러날 가능성/);});

test('photo solve accepts five images and maximum supplement',async()=>{queue.push(model({solutions:[photoSolution()]}));assert.equal((await POST(req(photosBody({images:Array(5).fill(sampleImage),supplement:'가'.repeat(5000)})))).status,200);});
for(const bad of [{grade:'대1'},{hintOnly:'yes'},{hintOnly:null}])test('photo solve invalid settings before usage',async()=>{assert.equal((await POST(req(photosBody(bad)))).status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

test('photo solve accepts exactly 30',async()=>{queue.push(model({solutions:Array.from({length:30},(_,i)=>photoSolution({number:String(i+1)}))}));assert.equal((await POST(req(photosBody()))).status,200);});
test('photo solve rejects truncated model output',async()=>{queue.push({stop_reason:'max_tokens',content:[{type:'text',text:JSON.stringify({solutions:[photoSolution()]})}]});assert.equal((await POST(req(photosBody()))).status,502);});
test('photo solve body limit applies before usage',async()=>{assert.equal((await POST(req(photosBody({padding:'x'.repeat(14*1024*1024)})))).status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

for(const [name,details] of [
 ['null',null],['non-array',{}],['page zero',[jpegDetail(0)]],['page past originals',[jpegDetail(2)]],['fractional page',[jpegDetail(1.5)]],['string page',[jpegDetail('1')]],['bad part',[jpegDetail(1,'center')]],['duplicate',[jpegDetail(),jpegDetail()]],['wrong mime',[jpegDetail(1,'top',{type:'image/png'})]],['bad signature',[jpegDetail(1,'top',{base64:Buffer.from([255,216,0,1]).toString('base64')})]],['invalid base64',[jpegDetail(1,'top',{base64:'!!=='})]],['too many',Array.from({length:11},()=>jpegDetail())]
])test('invalid detail '+name+' rejected before usage',async()=>{const r=await POST(req(photosBody({detailImages:details})));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('all ten page detail slots accepted',async()=>{queue.push(model({solutions:[photoSolution()]}));const details=Array.from({length:5},(_,i)=>[jpegDetail(i+1,'top'),jpegDetail(i+1,'bottom')]).flat();const r=await POST(req(photosBody({images:Array(5).fill(sampleImage),detailImages:details})));assert.equal(r.status,200);assert.equal(calls[0].messages[0].content.filter(x=>x.type==='image').length,15);});
test('oversize combined photo payload rejected before usage',async()=>{const big=Buffer.alloc(1570000,1);big.set([255,216,255],0);const image={type:'image/jpeg',base64:big.toString('base64')};const r=await POST(req(photosBody({images:[image,image]})));assert.equal(r.status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('oversize individual detail rejected before usage',async()=>{const big=Buffer.alloc(2100003,1);big.set([255,216,255],0);const r=await POST(req(photosBody({detailImages:[jpegDetail(1,'top',{base64:big.toString('base64')})]})));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const readStreamEvent=async reader=>{const item=await reader.read();if(item.done)return null;const line=new TextDecoder().decode(item.value);assert.ok(line.endsWith('\n'));return JSON.parse(line);};
const observeTimers=()=>{const originalSet=globalThis.setTimeout,originalClear=globalThis.clearTimeout;const pending=new Map(),cleared=[];globalThis.setTimeout=(fn,ms,...args)=>{const id=originalSet(fn,ms,...args);if(ms>=89000)pending.set(id,{fn,ms});return id;};globalThis.clearTimeout=id=>{if(pending.has(id)){cleared.push(id);pending.delete(id);}return originalClear(id);};return {pending,cleared,restore(){for(const id of pending.keys())originalClear(id);globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear;}};};

test('NDJSON first candidate failure uses safe error event',async()=>{queue.push(new Error('secret data must never appear'));const r=await POST(streamReq(photosBody()));const events=(await r.text()).trim().split('\n').map(JSON.parse);assert.equal(events.length,1);assert.equal(events[0].type,'error');assert.doesNotMatch(events[0].message,/secret/);assert.equal(row.daily_count,0);assert.equal(calls.length,1);});
test('NDJSON invalid input and quota failures emit safe errors before candidate',async()=>{let r=await POST(streamReq(photosBody({detailImages:[jpegDetail(0)]})));assert.equal((await r.json()).type,'error');assert.equal(row.daily_count,0);assert.equal(calls.length,0);row.daily_count=77;r=await POST(streamReq(photosBody()));assert.equal((await r.json()).type,'error');assert.equal(row.daily_count,77);assert.equal(calls.length,0);});
test('stream opt-in is restricted to photo solves and JSON stays compatible',async()=>{queue.push(model({solutions:[photoSolution()]}));let r=await POST(req(photosBody()));assert.match(r.headers.get('content-type'),/application\/json/);let data=await r.json();assert.ok(data.solutions);assert.ok(data.verification);assert.equal(row.daily_count,12);row.daily_count=0;queue.push(model({result:'정답',score:100,feedback:'좋아요'}));r=await POST(streamReq({operation:'grade',question:{question:'1+1?',answer:'2',explanation:'더하기'},studentAnswer:'2'}));assert.match(r.headers.get('content-type'),/application\/json/);assert.equal((await r.json()).result,'정답');});
test('already aborted signal never reserves or calls AI',async()=>{const ac=new AbortController();ac.abort();const r=await POST(streamReq(photosBody(),ac.signal));const event=await r.json();assert.equal(event.type,'error');assert.equal(row.daily_count,0);assert.equal(calls.length,0);});
test('reader cancel before candidate aborts upstream and cleans ownership once',async()=>{const timers=observeTimers();let upstream;globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));upstream=o.signal;return new Promise(()=>{});};try{const r=await POST(streamReq(photosBody()));const reader=r.body.getReader();assert.equal(calls.length,1);assert.equal(timers.pending.size,1);await reader.cancel();await tick();assert.equal(upstream.aborted,true);assert.equal(timers.pending.size,0);assert.equal(new Set(timers.cleared).size,timers.cleared.length);assert.equal(calls.length,1);assert.equal(row.daily_count,0);}finally{timers.restore();}});

test('NDJSON malformed request receives error without usage',async()=>{const r=await POST(new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},body:'{'}));assert.match(r.headers.get('content-type'),/application\/x-ndjson/);assert.equal((await r.json()).type,'error');assert.equal(row.daily_count,0);assert.equal(calls.length,0);});
test('deadline before candidate emits error and cleans stream',async()=>{const timers=observeTimers();globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));};try{const r=await POST(streamReq(photosBody()));const reader=r.body.getReader();assert.equal(timers.pending.size,1);[...timers.pending.values()][0].fn();const event=await readStreamEvent(reader);assert.equal(event.type,'error');assert.match(event.message,/초과/);assert.equal(await readStreamEvent(reader),null);assert.equal(timers.pending.size,0);assert.equal(calls.length,1);}finally{timers.restore();}});

test('request abort while reserving usage does not start an AI call',async()=>{const ac=new AbortController(),gate=deferred(),started=deferred();globalThis.__client=()=>({from:()=>({select(){return this},eq(){return this},async maybeSingle(){started.resolve();await gate.promise;return {data:{...row}}},update(v){return {eq(){return this},is(){return this},async select(){row={...row,...v};return {data:[{}]}}}}})});const pending=POST(streamReq(photosBody(),ac.signal));await started.promise;ac.abort();gate.resolve();const r=await pending;assert.equal((await r.json()).type,'error');assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

for(const [name,body] of [
 ['missing supplement',photoQuizBody({supplement:undefined})],['invalid supplement',photoQuizBody({supplement:{}})],['large supplement',photoQuizBody({supplement:'a'.repeat(5001)})],['invalid image',photoQuizBody({images:[]})],['duplicate detail',photoQuizBody({detailImages:[jpegDetail(),jpegDetail()]})],['bad settings',photoQuizBody({settings:{...quizBody().settings,questionCount:100}})]
])test('quiz_photos invalid '+name+' before usage',async()=>{const r=await POST(req(body));assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

test('quiz_photos rejects combined oversized image payload before reservation',async()=>{const big=Buffer.alloc(1570000,1);big.set([255,216,255],0);const image={type:'image/jpeg',base64:big.toString('base64')};const r=await POST(req(photoQuizBody({images:[image,image]})));assert.equal(r.status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

test('quiz_photos timeout before first result aborts and releases timer',async()=>{const timers=observeTimers();let upstream;globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));upstream=o.signal;return new Promise(()=>{});};try{const pending=POST(req(photoQuizBody()));while(!calls.length)await tick();assert.equal(timers.pending.size,1);[...timers.pending.values()][0].fn();const r=await pending;assert.equal(r.status,504);assert.equal(upstream.aborted,true);assert.equal(timers.pending.size,0);assert.equal(calls.length,1);assert.equal(row.daily_count,0);}finally{timers.restore();}});

for(const [name,details] of [
 ['five on one page',['top','bottom','top-left','top-right','bottom-left'].map(part=>jpegDetail(1,part))],
 ['duplicate quadrant',[jpegDetail(1,'top-left'),jpegDetail(1,'top-left')]],
 ['more than twenty',Array.from({length:21},()=>jpegDetail())]
])test('detail limits reject '+name+' before usage',async()=>{const r=await POST(req(photoQuizBody({images:Array(5).fill(sampleImage),detailImages:details})));assert.equal(r.status,400);assert.equal(row.daily_count,0);assert.equal(calls.length,0);});
test('legacy top and bottom detail images remain supported with quadrants',async()=>{queue.push(model(photoQuizCandidate()));const r=await POST(req(photoQuizBody({detailImages:[jpegDetail(1,'top'),jpegDetail(1,'bottom'),jpegDetail(1,'top-left'),jpegDetail(1,'bottom-right')]})));assert.equal(r.status,200);});

test('five originals and twenty quadrant views remain supported in one request',async()=>{const parts=['top-left','top-right','bottom-left','bottom-right'];const details=Array.from({length:5},(_,i)=>parts.map(part=>jpegDetail(i+1,part))).flat();queue.push(model({solutions:[photoSolution()]}));const r=await POST(req(photosBody({images:Array(5).fill(sampleImage),detailImages:details})));assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].messages[0].content.filter(x=>x.type==='image').length,25);});

for(const options of [['① 서울','② 서울','③ 부산','④ 대구','⑤ 인천'],['1. 서울','2. 서울','3. 부산','4. 대구','5. 인천'],['① 서울','②  서울 ','③ 부산','④ 대구','⑤ 인천']])test('duplicate choice content excludes only affected photo quiz question',async()=>{const v=photoQuizCandidate();v.questions[0].options=options;v.questions[0].answer=options[0];queue.push(model(v));const r=await POST(req(photoQuizBody()));const d=await r.json();assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(d.questions.length,2);assert.deepEqual(d.questions.map(q=>q.question),['문제 2','문제 3']);assert.equal(d.meta.partial,true);assert.match(d.verification_warning,/2문제/);});
test('unambiguous numbered choice remains normalized to exact option',async()=>{const v=photoQuizCandidate();v.questions[0].options=['① 서울','② 부산','③ 대구','④ 인천','⑤ 광주'];v.questions[0].answer='②';queue.push(model(v));const r=await POST(req(photoQuizBody()));const d=await r.json();assert.equal(r.status,200);assert.equal(d.questions.length,3);assert.equal(d.questions[0].answer.replace(/^[①②③④⑤]\s*/,''),'부산');assert.ok(d.questions[0].options.includes(d.questions[0].answer));assert.equal(calls.length,1);});
test('hint with explicit x = 3 is replaced with safe general hint',async()=>{queue.push(model({solutions:[photoSolution({answer:'',steps:[{title:'힌트',content:'계산하면 x = 3입니다.'}],key_concept:'',tip:''})]}));const d=await (await POST(req(photosBody({hintOnly:true})))).json();assert.doesNotMatch(JSON.stringify(d.solutions[0].steps),/x\s*=\s*3/);assert.match(d.verification.warning,/정답이 드러날 가능성/);assert.equal(calls.length,1);});
for(const [englishType,badType] of [['multiple','서술형'],['essay','객관식']])test('English mismatched type removed and remainder returned '+englishType,async()=>{const v=photoQuizCandidate();const good=englishType==='multiple'?'객관식':'서술형';for(const [i,q] of v.questions.entries()){q.type=i===0?badType:good;q.options=q.type==='객관식'?['① one','② two']:null;q.answer=q.type==='객관식'?'① one':'one';}queue.push(model(v));const r=await POST(req(photoQuizBody({settings:{...quizBody().settings,subject:'영어',englishType}})));const d=await r.json();assert.equal(r.status,200);assert.equal(d.questions.length,2);assert.ok(d.questions.every(q=>q.type===good));assert.equal(d.meta.partial,true);assert.equal(calls.length,1);});
test('photo quiz caps returned questions at requested count and warns',async()=>{const v=photoQuizCandidate();v.questions.push(q(4));queue.push(model(v));const r=await POST(req(photoQuizBody()));const d=await r.json();assert.equal(r.status,200);assert.equal(d.questions.length,3);assert.equal(d.meta.partial,true);assert.equal(calls.length,1);});
test('photo quiz rejects when all English types mismatch',async()=>{const v=photoQuizCandidate();queue.push(model(v));const r=await POST(req(photoQuizBody({settings:{...quizBody().settings,subject:'영어',englishType:'essay'}})));assert.equal(r.status,422);assert.equal(calls.length,1);});

test('direct photo solve prompt permits sufficient readable evidence without inventing missing conditions',async()=>{const details=['top-left','top-right','bottom-left','bottom-right'].map(part=>jpegDetail(1,part));queue.push(model({solutions:[photoSolution()]}));const r=await POST(req(photosBody({detailImages:details})));assert.equal(r.status,200);assert.equal(calls.length,1);const content=calls[0].messages[0].content;assert.equal(content.filter(x=>x.type==='image').length,5);const prompt=JSON.parse(content.at(-1).text);assert.match(prompt.task,/필수일 때만 해당 항목을 무효/);assert.match(prompt.rules,/필수가 아니고 답이 확실하면 is_valid true/);assert.match(prompt.rules,/정답 확정에 필수인 조건이 불명확/);assert.match(prompt.rules,/추측하지 말고 확인된 사실처럼 지어내지/);assert.match(prompt.rules,/가정과 그 한계/);assert.match(prompt.rules,/번호를 추측하지 말고 answer에는 정답 내용만/);assert.doesNotMatch(prompt.rules,/문제의 모든 지문, 숫자, 보기, 도형 관계가 판독 가능/);});
test('partly unreadable nonessential content may be solved and essential missing condition remains invalid',async()=>{const data={solutions:[photoSolution({number:'33',problem:'[판독 불가] 부분은 답에 불필요',answer:'산소',steps:[{title:'근거',content:'읽힌 조건과 교과 개념으로 산소입니다. 선택지 번호는 미확인입니다.'}]}),photoSolution({number:'34',problem:'도형 문제',is_valid:false,reason:'각도의 크기가 판독되지 않아 답을 결정할 수 없습니다.',answer:'',steps:[]})]};queue.push(model(data));const r=await POST(req(photosBody()));const d=await r.json();assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(d.solutions[0].is_valid,true);assert.equal(d.solutions[0].answer,'산소');assert.match(d.solutions[0].steps[0].content,/번호는 미확인/);assert.equal(d.solutions[1].is_valid,false);assert.match(d.solutions[1].reason,/각도/);assert.equal(d.solutions[1].answer,'');assert.deepEqual(d.solutions[1].steps,[]);assert.equal(d.verification.status,'not_reviewed');});
test('malformed invalid photo response still cannot expose an answer',async()=>{queue.push(model({solutions:[photoSolution({is_valid:false,reason:'필수 조건 미확인',answer:'추정 답',steps:[{title:'추정',content:'잘못된 내용'}]})]}));const d=await (await POST(req(photosBody()))).json();assert.equal(d.solutions[0].is_valid,false);assert.equal(d.solutions[0].answer,'');assert.deepEqual(d.solutions[0].steps,[]);assert.equal(calls.length,1);});

const clientCode=fs.readFileSync(new URL('src/app/lib/client.js',root),'utf8').replace(/^import[^\n]+\n/,"const supabase={};\n");
const client=await import('data:text/javascript;base64,'+Buffer.from(clientCode).toString('base64'));
test('addDetailImages leaves original photos unchanged without generating tiles',async()=>{
 for(const operation of ['solve_photos','quiz_photos','photo_chat_solve','photo_chat_quiz']){
  const originals=[{...sampleImage},{...sampleImage}],body={operation,images:originals,supplement:'원본 유지'};
  const result=await client.addDetailImages(body,[{source:{}}]);
  assert.strictEqual(result,body);assert.strictEqual(result.images,originals);assert.deepEqual(result.images,[sampleImage,sampleImage]);assert.equal(Object.hasOwn(result,'detailImages'),false);
 }
});
for(const operation of ['solve_photos','quiz_photos'])test('legacy photo operation rejects middle tiles '+operation,async()=>{const body=operation==='solve_photos'?photosBody():photoQuizBody();assert.equal((await POST(req({...body,detailImages:[jpegDetail(1,'middle-left')]}))).status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});

const chatBody=(operation='photo_chat_solve',extra={})=>({operation,images:[sampleImage,sampleImage],supplement:'33번만 차근차근 풀어 줘',...(operation==='photo_chat_solve'?{grade:'중2',hintOnly:false}:{settings:quizBody().settings}),...extra});
for(const operation of ['photo_chat_solve','photo_chat_quiz'])test('photo chat direct one call '+operation,async()=>{
 const raw='  판독 불가라고 단정하지 않고\n정답은 2입니다.  ';queue.push({stop_reason:'end_turn',content:[{type:'text',text:raw.slice(0,9)},{type:'text',text:raw.slice(9)}]});
 const body=chatBody(operation,{detailImages:[jpegDetail()]});const r=await POST(req(body));assert.equal(r.status,200);assert.deepEqual(await r.json(),{response:raw,reviewed:false,truncated:false});assert.equal(calls.length,1);assert.equal(row.daily_count,12);const call=calls[0],content=call.messages[0].content;assert.equal(call.model,'claude-sonnet-5-5');if(operation==='photo_chat_solve')assert.deepEqual(call.output_config,{effort:'medium'});else assert.equal(call.output_config,undefined);assert.equal(content.filter(x=>x.type==='image').length,2);assert.deepEqual(content.filter(x=>x.type==='image').map(x=>x.source.data),[sampleImage.base64,sampleImage.base64]);assert.equal(content.at(-1).text,body.supplement);assert.match(content[3].text,operation==='photo_chat_solve'?/풀어 주세요/:/출제해 주세요/);assert.deepEqual(JSON.parse(content[2].text),operation==='photo_chat_solve'?{grade:'중2'}:{settings:body.settings});assert.doesNotMatch(call.system,/JSON|판독 불가/);
});
test('photo chat retains truncated text and marks it',async()=>{queue.push({stop_reason:'max_tokens',content:[{type:'text',text:'풀이 중간까지'}]});const r=await POST(req(chatBody()));assert.equal(r.status,200);assert.deepEqual(await r.json(),{response:'풀이 중간까지',reviewed:false,truncated:true});assert.equal(calls.length,1);});
for(const data of [{stop_reason:'refusal',content:[{type:'text',text:'거부'}]},{stop_reason:'end_turn',content:[]},{stop_reason:'end_turn',content:[{type:'text',text:3}]},{stop_reason:'tool_use',content:[{type:'text',text:'x'}]}])test('photo chat handles malformed or refused model result',async()=>{queue.push(data);assert.equal((await POST(req(chatBody()))).status,502);assert.equal(calls.length,1);});
for(const operation of ['photo_chat_solve','photo_chat_quiz'])test('photo chat quota and request limit '+operation,async()=>{row.daily_count=60;assert.equal((await POST(req(chatBody(operation)))).status,429);assert.equal(calls.length,0);row.daily_count=0;assert.equal((await POST(req(chatBody(operation,{padding:'x'.repeat(4*1024*1024)})))).status,413);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('photo chat invalid auth is rejected before AI',async()=>{const r=await POST(new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',authorization:'invalid'},body:JSON.stringify(chatBody())}));assert.equal(r.status,401);assert.equal(calls.length,0);assert.equal(row.daily_count,0);});
test('photo chat abort propagates upstream and does not return result',async()=>{const ac=new AbortController(),started=deferred();let upstreamSignal;globalThis.fetch=async(u,o)=>{upstreamSignal=o.signal;started.resolve();return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(new Error('secret'),{name:'AbortError'})),{once:true}));};const pending=POST(new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(chatBody()),signal:ac.signal}));await started.promise;ac.abort();const r=await pending;assert.equal(upstreamSignal.aborted,true);assert.equal(r.status,504);assert.doesNotMatch(JSON.stringify(await r.json()),/secret/);});

test('photo chat hint request is included without filtering response',async()=>{queue.push({stop_reason:'end_turn',content:[{type:'text',text:'힌트입니다.'}]});const r=await POST(req(chatBody('photo_chat_solve',{hintOnly:true})));assert.equal(r.status,200);assert.equal((await r.json()).response,'힌트입니다.');assert.match(calls[0].messages[0].content.at(-2).text,/힌트만/);assert.equal(calls.length,1);});

test('photo chat has 115 second deadline and aborts pending upstream',async()=>{const timers=observeTimers(),started=deferred();let upstream;globalThis.fetch=async(u,o)=>{upstream=o.signal;started.resolve();return new Promise(()=>{});};try{const pending=POST(req(chatBody()));await started.promise;assert.equal(timers.pending.size,1);const timer=[...timers.pending.values()][0];assert.equal(timer.ms,115000);timer.fn();const r=await pending;assert.equal(r.status,504);assert.equal(upstream.aborted,true);assert.equal(timers.pending.size,0);}finally{timers.restore();}});
test('photo chat upstream status is safe and 429 remains 429',async()=>{globalThis.fetch=async()=>new Response('secret photo or key',{status:429});const r=await POST(req(chatBody()));assert.equal(r.status,429);assert.doesNotMatch(JSON.stringify(await r.json()),/secret photo or key/);});

// Photo chat streams Anthropic SSE incrementally and exposes text deltas only.
const sseEvent=e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n';
const streamEvents=(stop='end_turn')=>[{type:'message_start',message:{id:'secret-id'}},{type:'content_block_start',index:0,content_block:{type:'thinking'}},{type:'content_block_delta',index:0,delta:{type:'thinking_delta',thinking:'PRIVATE_THOUGHT'}},{type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:'PRIVATE_SIGNATURE'}},{type:'content_block_stop',index:0},{type:'content_block_start',index:1,content_block:{type:'text',text:''}},{type:'content_block_delta',index:1,delta:{type:'text_delta',text:'안녕'}},{type:'content_block_delta',index:1,delta:{type:'text_delta',text:'하세요'}},{type:'content_block_stop',index:1},{type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:20}},{type:'message_stop'}];
const eventResponse=events=>{const bytes=new TextEncoder().encode(events.map(sseEvent).join(''));return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=3)c.enqueue(bytes.slice(i,i+3));c.close();}}),{headers:{'content-type':'text/event-stream'}});};
const photoChatStreamRequest=()=>new Request('https://app.test/api/generate',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},body:JSON.stringify({operation:'photo_chat_solve',images:[sampleImage],supplement:'사용자 요청',grade:'중2',hintOnly:false})});
for(const stop of ['end_turn','max_tokens'])test('photo chat real fragmented SSE '+stop,async()=>{let captured,callsN=0;globalThis.fetch=async(u,o)=>{callsN++;captured=JSON.parse(o.body);return eventResponse(streamEvents(stop));};const r=await POST(photoChatStreamRequest());const wire=await r.text();assert.deepEqual(wire.trim().split('\n').map(JSON.parse),[{type:'text_delta',delta:'안녕'},{type:'text_delta',delta:'하세요'},{type:'complete',reviewed:false,truncated:stop==='max_tokens'}]);assert.doesNotMatch(wire,/PRIVATE|secret-id|output_tokens/);assert.equal(callsN,1);assert.equal(captured.stream,true);assert.equal(captured.model,'claude-sonnet-5-5');assert.equal(captured.messages[0].content.filter(x=>x.type==='image').length,1);assert.equal(captured.messages[0].content.at(-1).text,'사용자 요청');assert.equal(row.daily_count,12);});
test('photo chat delivers text before upstream ends',async()=>{let upstream;globalThis.fetch=async()=>new Response(new ReadableStream({start(c){upstream=c;}}),{headers:{'content-type':'text/event-stream'}});const r=await POST(photoChatStreamRequest()),reader=r.body.getReader(),enc=new TextEncoder();for(const e of streamEvents().slice(0,7))upstream.enqueue(enc.encode(sseEvent(e)));const first=await reader.read();assert.equal(JSON.parse(new TextDecoder().decode(first.value)).delta,'안녕');for(const e of streamEvents().slice(7))upstream.enqueue(enc.encode(sseEvent(e)));upstream.close();let all='';while(true){const v=await reader.read();if(v.done)break;all+=new TextDecoder().decode(v.value);}assert.match(all,/complete/);});
for(const [name,events] of [['incomplete',streamEvents().slice(0,-1)],['empty',streamEvents().filter(e=>e.delta?.type!=='text_delta')],['upstream error',[...streamEvents().slice(0,7),{type:'error',error:{message:'SECRET_UPSTREAM'}}]],['invalid json',null]])test('photo chat stream failure '+name,async()=>{globalThis.fetch=async()=>events?eventResponse(events):new Response('event: message_start\ndata: {oops}\n\n',{headers:{'content-type':'text/event-stream'}});const wire=await (await POST(photoChatStreamRequest())).text();assert.match(wire,/"type":"error"/);assert.doesNotMatch(wire,/SECRET_UPSTREAM|PRIVATE/);assert.doesNotMatch(wire,/"type":"complete"/);});
test('photo stream cancellation aborts upstream',async()=>{let aborted=false;globalThis.fetch=async(u,o)=>{o.signal.addEventListener('abort',()=>{aborted=true;});return new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode(streamEvents().slice(0,7).map(sseEvent).join('')));},cancel(){}}),{headers:{'content-type':'text/event-stream'}});};const r=await POST(photoChatStreamRequest());const reader=r.body.getReader();await reader.read();await reader.cancel();assert.equal(aborted,true);});

test('photo chat upstream HTTP error remains sanitized',async()=>{globalThis.fetch=async()=>new Response('PRIVATE_UPSTREAM_TOKEN',{status:429});const wire=await (await POST(photoChatStreamRequest())).text();assert.match(wire,/요청이 몰렸/);assert.doesNotMatch(wire,/PRIVATE_UPSTREAM_TOKEN/);});
test('photo chat rejects invalid UTF8 upstream',async()=>{globalThis.fetch=async()=>new Response(new Uint8Array([0xff,0xfe]),{headers:{'content-type':'text/event-stream'}});const wire=await (await POST(photoChatStreamRequest())).text();assert.match(wire,/"type":"error"/);});

// 정답 번호 셔플, 보기 길이 지침, 문항 수 30개 확대
const manyQ=(n)=>({topic:'광합성',questions:Array.from({length:n},(_,i)=>({id:i+1,type:'객관식',question:'문제 '+(i+1),options:['① 산소','② 물','③ 포도당','④ 빛','⑤ 질소'],answer:'① 산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.'}))});
const answerPosition=q=>q.options.indexOf(q.answer)+1;
test('quiz spreads the answer across every position of a five-question set',async()=>{
 queue.push(model({error:'',...manyQ(5)}),model({ok:true,issues:[],verified_ids:[1,2,3,4,5]}));
 const r=await POST(req({...quizBody(),settings:{...quizBody().settings,questionCount:5}}));
 assert.equal(r.status,200);const d=await r.json();
 assert.deepEqual(d.questions.map(answerPosition).sort(),[1,2,3,4,5]);
 for(const q of d.questions){assert.equal(q.options[0][0],'①');assert.deepEqual(q.options.map(o=>o[0]),['①','②','③','④','⑤']);assert.ok(q.options.includes(q.answer));assert.equal(q.answer.replace(/^[①②③④⑤]\s*/,''),'산소');}
 assert.equal(calls.length,2);assert.equal(row.daily_count,4);
});
const material='광합성에서 산소를 생성한다. 식물은 빛 에너지를 이용해 양분을 만들고 그 과정에서 산소를 내보낸다. 잎의 엽록체에서 일어나며 햇빛이 있을 때 활발하다.';
test('quiz prompt asks for similar option length and no position-dependent choices',async()=>{
 queue.push(model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 await POST(req({...quizBody(),sourceText:material}));
 const task=JSON.parse(calls[0].messages[0].content).task;
 assert.match(task,/글자 수·문체·구체성을 서로 비슷하게/);assert.match(task,/정답만 유독 길거나 자세하게 쓰지 마세요/);
 assert.match(task,/위의 모두/);assert.match(task,/모두 고르시오/);assert.match(task,/보기 번호\(①~⑤\)를 쓰지 말고/);
});
test('photo quiz prompt carries the same answer-length and choice rules',async()=>{
 queue.push(model(photoQuizCandidate()));
 await POST(req(photoQuizBody()));
 const rules=JSON.parse(calls[0].messages[0].content.at(-1).text).rules;
 assert.match(rules,/글자 수·문체·구체성을 서로 비슷하게/);assert.match(rules,/정답만 유독 길거나 자세하게 쓰지 마세요/);
 assert.match(rules,/위의 모두/);assert.match(rules,/해설에서는 보기 번호\(①~⑤\)를 쓰지 말고/);
});
test('quiz accepts 30 questions with a larger output budget and balanced answers',async()=>{
 queue.push(model({error:'',...manyQ(30)}),model({ok:true,issues:[],verified_ids:Array.from({length:30},(_,i)=>i+1)}));
 const r=await POST(req({...quizBody(),settings:{...quizBody().settings,questionCount:30}}));
 assert.equal(r.status,200);const d=await r.json();
 assert.equal(d.questions.length,30);
 assert.ok(calls[0].max_tokens>=19000,calls[0].max_tokens);
 assert.ok(calls[1].max_tokens>=3000,calls[1].max_tokens);
 assert.deepEqual([1,2,3,4,5].map(n=>d.questions.filter(q=>answerPosition(q)===n).length),[6,6,6,6,6]);
});
test('photo quiz accepts 20 questions with a larger output budget',async()=>{
 queue.push(model({error:'',...manyQ(20)}));
 const r=await POST(req(photoQuizBody({settings:{...quizBody().settings,questionCount:20}})));
 assert.equal(r.status,200);const d=await r.json();
 assert.equal(d.questions.length,20);
 assert.ok(calls[0].max_tokens>=18000,calls[0].max_tokens);
 assert.deepEqual([1,2,3,4,5].map(n=>d.questions.filter(q=>answerPosition(q)===n).length),[4,4,4,4,4]);
});
for(const count of [31,100])test('question count above 30 rejected before any AI call '+count,async()=>{
 const r=await POST(req({...quizBody(),settings:{...quizBody().settings,questionCount:count}}));
 assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);assert.match((await r.json()).error,/3~30/);
});
test('a 30 question text quiz keeps a 115 second deadline',async()=>{
 const timers=observeTimers();
 globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));};
 try{
  const pending=POST(req({...quizBody(),settings:{...quizBody().settings,questionCount:30}}));
  while(!calls.length)await tick();
  assert.equal(timers.pending.size,1);const bigMs=[...timers.pending.values()][0].ms;assert.ok(bigMs>=114000&&bigMs<=115000,bigMs);
  [...timers.pending.values()][0].fn();
  const r=await pending;assert.equal(r.status,504);assert.equal(timers.pending.size,0);assert.equal(row.daily_count,0);
 }finally{timers.restore();}
});
test('a small text quiz keeps the existing 90 second deadline',async()=>{
 const timers=observeTimers();
 globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));return new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));};
 try{
  const pending=POST(req(quizBody()));
  while(!calls.length)await tick();
  assert.equal(timers.pending.size,1);const smallMs=[...timers.pending.values()][0].ms;assert.ok(smallMs>=89000&&smallMs<=90000,smallMs);
  [...timers.pending.values()][0].fn();
  assert.equal((await pending).status,504);
 }finally{timers.restore();}
});

// 문제 유형(객관식·단답식·서술형·섞어서) 선택
const shortQ=id=>({id,type:'단답형',question:'광합성에서 생성되는 기체는? ('+id+')',options:null,answer:'산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.'});
const essayQ=id=>({id,type:'서술형',question:'광합성이 필요한 까닭을 설명하시오. ('+id+')',options:null,answer:'빛 에너지로 양분을 만들기 위해서이다.',explanation:'광합성은 빛 에너지로 양분을 만든다.',source_quote:'광합성에서 산소를 생성한다.'});
const typedQuiz=type=>({topic:'광합성',questions:[1,2,3].map(i=>type==='단답형'?shortQ(i):essayQ(i))});
const typedBody=questionType=>({operation:'quiz',sourceText:'광합성에서 산소를 생성한다.',settings:{...quizBody().settings,questionType}});
const typedPhotoBody=questionType=>({...photoQuizBody(),settings:{...quizBody().settings,questionType}});
const taskOf=i=>JSON.parse(calls[i].messages[0].content).task;
test('validQuiz enforces the requested question type',()=>{
 const src='광합성에서 산소를 생성한다.';
 assert.ok(server.validQuiz(typedQuiz('단답형'),3,src,false,'short'));
 assert.ok(server.validQuiz(typedQuiz('서술형'),3,src,false,'essay'));
 assert.ok(server.validQuiz(quiz(),3,src,false,'choice'));
 assert.ok(server.validQuiz(quiz(),3,src,false,'mixed'));
 assert.equal(server.validQuiz(quiz(),3,src,false,'short'),false);
 assert.equal(server.validQuiz(typedQuiz('단답형'),3,src,false,'choice'),false);
 assert.equal(server.validQuiz(typedQuiz('서술형'),3,src,false,'short'),false);
});
for(const questionType of ['random','multiple','CHOICE',1,true,{},[]])test('invalid question type rejected before usage '+JSON.stringify(questionType),async()=>{
 const r=await POST(req(typedBody(questionType)));
 assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);
 assert.match((await r.json()).error,/문제 유형/);
});
test('invalid question type rejected for photo quiz before usage',async()=>{
 const r=await POST(req(typedPhotoBody('random')));
 assert.equal(r.status,400);assert.equal(calls.length,0);assert.equal(row.daily_count,0);
});
test('question type defaults to mixed when omitted',async()=>{
 queue.push(model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req(quizBody()));
 assert.equal(r.status,200);
 assert.doesNotMatch(taskOf(0),/type 객관식으로 출제하고/);
});
test('text quiz choice asks for only multiple choice and balances answers',async()=>{
 queue.push(model({error:'',...quiz()}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req(typedBody('choice')));
 assert.equal(r.status,200);const d=await r.json();
 assert.ok(d.questions.every(q=>q.type==='객관식'&&q.options.length===5));
 assert.match(taskOf(0),/type 객관식으로 출제하고/);assert.match(taskOf(0),/단답형과 서술형 문항은 만들지 마세요/);
 assert.match(JSON.parse(calls[1].messages[0].content).task,/객관식 5개 보기/);
 const positions=d.questions.map(q=>q.options.indexOf(q.answer)+1);
 assert.equal(new Set(positions).size,3);assert.ok(positions.every(n=>n>=1&&n<=5));
});
test('text quiz choice accepts four options',async()=>{
 const fourChoiceQ=id=>({id,type:'객관식',question:'문제 '+id,options:['① 산소','② 물','③ 포도당','④ 빛'],answer:'① 산소',explanation:'광합성에서 산소를 생성한다.',source_quote:'광합성에서 산소를 생성한다.'});
 queue.push(model({error:'',topic:'광합성',questions:[fourChoiceQ(1),fourChoiceQ(2),fourChoiceQ(3)]}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req(typedBody('choice')));
 assert.equal(r.status,200);const d=await r.json();
 assert.ok(d.questions.every(q=>q.options.length===4));
});
test('text quiz short accepts all short answers and asks for null options',async()=>{
 queue.push(model({error:'',...typedQuiz('단답형')}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req(typedBody('short')));
 assert.equal(r.status,200);const d=await r.json();
 assert.ok(d.questions.every(q=>q.type==='단답형'&&q.options===null));
 assert.match(taskOf(0),/type 단답형으로 출제하고 options는 null/);
 assert.match(JSON.parse(calls[1].messages[0].content).task,/단답형 문제/);
 assert.doesNotMatch(JSON.parse(calls[1].messages[0].content).task,/객관식 5개 보기/);
});
test('text quiz essay accepts all essay answers',async()=>{
 queue.push(model({error:'',...typedQuiz('서술형')}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req(typedBody('essay')));
 assert.equal(r.status,200);const d=await r.json();
 assert.ok(d.questions.every(q=>q.type==='서술형'&&q.options===null));
 assert.match(taskOf(0),/type 서술형으로 출제하고 options는 null/);
 const reviewTask=JSON.parse(calls[1].messages[0].content).task;
 assert.match(reviewTask,/서술형 문제/);assert.doesNotMatch(reviewTask,/객관식 5개 보기/);
});
test('text quiz short rejects a multiple choice result',async()=>{
 queue.push(model({error:'',...quiz()}));
 const r=await POST(req(typedBody('short')));
 assert.equal(r.status,422);assert.equal(calls.length,1);
});
test('text quiz essay rejects a short answer result',async()=>{
 queue.push(model({error:'',...typedQuiz('단답형')}));
 const r=await POST(req(typedBody('essay')));
 assert.equal(r.status,422);assert.equal(calls.length,1);
});
test('explicit question type overrides the English type selector',async()=>{
 queue.push(model({error:'',...typedQuiz('서술형')}),model({ok:true,issues:[],verified_ids:[1,2,3]}));
 const r=await POST(req({...typedBody('essay'),settings:{...typedBody('essay').settings,subject:'영어',englishType:'multiple'}}));
 assert.equal(r.status,200);
 assert.ok((await r.json()).questions.every(q=>q.type==='서술형'));
});
test('photo quiz short keeps only short answers and reports partial',async()=>{
 queue.push(model({error:'',topic:'광합성',questions:[shortQ(1),shortQ(2),q(3)]}));
 const r=await POST(req(typedPhotoBody('short')));
 assert.equal(r.status,200);const d=await r.json();
 assert.equal(d.questions.length,2);
 assert.ok(d.questions.every(x=>x.type==='단답형'&&x.options===null));
 assert.equal(d.meta.partial,true);
 assert.match(JSON.parse(calls[0].messages[0].content.at(-1).text).rules,/type 단답형으로 출제하고 options는 null/);
});
test('photo quiz choice keeps only four or five option multiple choice',async()=>{
 const twoOptions={...q(2),options:['① 산소','② 물'],answer:'① 산소'};
 queue.push(model({error:'',topic:'광합성',questions:[q(1),twoOptions,shortQ(3)]}));
 const r=await POST(req(typedPhotoBody('choice')));
 assert.equal(r.status,200);const d=await r.json();
 assert.equal(d.questions.length,1);
 assert.equal(d.questions[0].type,'객관식');assert.ok(d.questions[0].options.length>=4);
 assert.equal(d.meta.partial,true);
});
test('photo quiz rejects when no question matches the requested type',async()=>{
 queue.push(model(photoQuizCandidate()));
 const r=await POST(req(typedPhotoBody('essay')));
 assert.equal(r.status,422);assert.equal(calls.length,1);
});
