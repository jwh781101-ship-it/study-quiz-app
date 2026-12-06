import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
const json=path=>JSON.parse(read(path));

// ── 기존 /api/english 라우트(직접 입력용으로 남겨 둔 경로) ─────────────
const serverCode=read('src/app/lib/ai-server.js').replace(/^import[^\n]+\n/,'const createClient=(...a)=>globalThis.__client(...a);\n');
const serverURL='data:text/javascript;base64,'+Buffer.from(serverCode).toString('base64');
const routeCode=read('src/app/api/english/route.js').replace("'../../lib/ai-server'",JSON.stringify(serverURL));
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(routeCode).toString('base64'));
let queue,calls;
beforeEach(()=>{
 process.env.ANTHROPIC_API_KEY='test-only';process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';queue=[];calls=[];
 globalThis.__client=()=>({from:()=>({
  select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{daily_count:0,last_used_date:'2026-01-01'}}),
  update(){return {eq(){return this;},is(){return this;},select:async()=>({data:[{ip:'test'}]})};}
 })});
 globalThis.fetch=async(u,o)=>{calls.push(JSON.parse(o.body));return Response.json(queue.shift()||{});};
});
const model=v=>({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(v)}]});
const words=()=>({theme:'학습',words:Array.from({length:8},(_,i)=>({word:'word'+i,pronunciation:'발음',meaning:'뜻',example:'Example sentence.',example_kr:'예문',tip:'예문을 복습하세요.'}))});
const req=prompt=>new Request('https://app.test/api/english',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt})});
test('English allows guest and verifies word list',async()=>{queue.push(model(words()),model({ok:true}));const r=await POST(req('영어 단어 JSON "words"'));assert.equal(r.status,200);assert.equal(calls.length,2);assert.equal(calls[0].model,'claude-sonnet-5-5');});
test('English one repair recovers failed review',async()=>{queue.push(model(words()),model({ok:false}),model(words()),model({ok:true}));assert.equal((await POST(req('영어 "words"'))).status,200);assert.equal(calls.length,4);});
test('English stops after failed second review',async()=>{queue.push(model(words()),model({ok:false}),model(words()),model({ok:false}));assert.equal((await POST(req('영어 "words"'))).status,422);assert.equal(calls.length,4);});
test('English quiz answer must match an option',async()=>{queue.push(model({type:'단어',question:'뜻은?',options:['a','b','c','d'],answer:'e',explanation:'x'}));assert.equal((await POST(req('영어 "options"'))).status,422);assert.equal(calls.length,1);});

// ── 정적 팩 스키마 ─────────────────────────────────────────────
const LEVELS=['low','mid','high','top'];
const wordPack=json('public/english/words.json');
const talkPack=json('public/english/talks.json');
const grammarPack=json('public/english/grammar.json');

test('단어 팩: 20주제 × 4레벨 × 8단어 = 640개, 필드와 중복 검사',()=>{
 assert.equal(wordPack.version,1);
 assert.equal(wordPack.topics.length,20);
 const seen=new Set();
 let total=0;
 for(const topic of wordPack.topics){
  assert.match(topic.id,/^[a-z0-9-]+$/);
  assert.ok(topic.title && topic.emoji);
  for(const level of LEVELS){
   const list=topic.levels[level];
   assert.equal(list.length,8,`${topic.id}/${level}`);
   for(const word of list){
    total++;
    for(const key of ['word','pos','meaning','example','example_kr']) assert.equal(typeof word[key],'string',`${word.word}.${key}`);
    assert.ok(word.word && word.meaning && word.example && word.example_kr);
    assert.equal(word.pronunciation,undefined,'부정확한 한글발음은 넣지 않는다');
    assert.ok(word.example.toLowerCase().includes(word.word.toLowerCase().split(' ')[0]),`예문에 단어가 없다: ${word.word}`);
    const key=word.word.toLowerCase();
    assert.equal(seen.has(key),false,`단어 중복: ${word.word}`);
    seen.add(key);
   }
  }
 }
 assert.equal(total,640);
 assert.equal(seen.size,640);
});

test('회화 팩: 20상황 × 4레벨 = 80편, 6~8줄이며 반드시 A로 시작한다',()=>{
 assert.equal(talkPack.situations.length,20);
 let total=0;
 for(const situation of talkPack.situations){
  for(const level of LEVELS){
   const pack=situation.levels[level];
   assert.ok(pack && pack.level_hint,`${situation.id}/${level} 포인트`);
   const lines=pack.lines;
   total++;
   assert.ok(lines.length>=6 && lines.length<=8,`${situation.id}/${level} ${lines.length}줄`);
   assert.equal(lines[0].speaker,'A',`${situation.id}/${level} 첫 대사`);
   lines.forEach((line,i)=>{
    assert.equal(line.speaker,i%2===0?'A':'B',`${situation.id}/${level} ${i+1}번째 화자`);
    assert.ok(line.en && line.kr);
   });
  }
 }
 assert.equal(total,80);
});

test('문법 팩: 20포인트 × 4레벨 = 80개, 빈칸 3문제와 해설',()=>{
 assert.equal(grammarPack.points.length,20);
 let total=0;
 for(const point of grammarPack.points){
  for(const level of LEVELS){
   const pack=point.levels[level];
   total++;
   for(const key of ['point','description','wrong','right','wrong_reason','tip']) assert.ok(pack[key],`${point.id}/${level} ${key}`);
   assert.notEqual(pack.wrong.trim(),pack.right.trim(),`${point.id}/${level} 틀린/맞는 예문이 같다`);
   assert.equal(pack.exercises.length,3);
   for(const exercise of pack.exercises){
    assert.equal(exercise.sentence.split('____').length,2,`${point.id}/${level} 빈칸 하나`);
    assert.ok(exercise.answer && exercise.hint);
   }
  }
 }
 assert.equal(total,80);
});

// ── 클라이언트 퀴즈 생성 ──────────────────────────────────────
const libCode=read('src/app/lib/english-quiz.js');
const lib=await import('data:text/javascript;base64,'+Buffer.from(libCode).toString('base64'));

test('퀴즈: 4개 보기·정답 포함·보기 중복 없음',()=>{
 const pool=lib.quizPool(wordPack.topics,'mid');
 assert.equal(pool.length,160);
 for(let i=0;i<300;i++){
  const quiz=lib.buildQuiz(pool);
  assert.ok(quiz);
  assert.equal(quiz.options.length,4);
  assert.equal(new Set(quiz.options).size,4);
  assert.equal(quiz.options.filter(option=>option===quiz.answer).length,1);
  assert.equal(quiz.explanation.includes(quiz.word),true);
 }
});

test('퀴즈: 레벨별 단어와 내 단어장을 합치고 같은 단어는 한 번만 쓴다',()=>{
 const bookmarks=[{word:'pencil',pos:'명사',meaning:'연필',example:'',example_kr:''},{word:'unique-word',pos:'명사',meaning:'고유 뜻',example:'',example_kr:''}];
 const pool=lib.quizPool(wordPack.topics,'low',bookmarks);
 assert.equal(pool.filter(word=>word.word==='pencil').length,1);
 assert.equal(pool.some(word=>word.word==='unique-word'),true);
 assert.equal(pool.length,161);
 assert.equal(lib.buildQuiz([...pool.slice(0,3)]),null,'단어가 4개 미만이면 퀴즈를 만들지 않는다');
});

test('퀴즈: 오늘의 주제·상황·문법은 날짜로 고르고 범위를 넘어가지 않는다',()=>{
 assert.equal(lib.dayIndex(new Date('2026-01-01T12:00:00')),0);
 assert.equal(lib.pickIndex(0,20),0);
 assert.equal(lib.pickIndex(25,20),5);
 assert.equal(lib.pickIndex(-1,20),19);
 assert.equal(lib.pickIndex(3,0),0);
 assert.equal(lib.situationAt(talkPack.situations,2).id,talkPack.situations[2].id);
 assert.equal(lib.grammarPointAt(grammarPack.points,4).id,grammarPack.points[4].id);
});

test('문법 빈칸 채점은 앞뒤 공백·대소문자를 무시한다',()=>{
 assert.equal(lib.grammarAnswerMatches('  Am ','am'),true);
 assert.equal(lib.grammarAnswerMatches('is','are'),false);
 assert.equal(lib.grammarAnswerMatches('',''),false);
});

test('문법 빈칸은 복수 정답을 모두 인정한다 (if / whether)',()=>{
 assert.equal(lib.grammarAnswerMatches('whether','if',['if','whether']),true);
 assert.equal(lib.grammarAnswerMatches(' IF ','whether',['whether','if']),true);
 assert.equal(lib.grammarAnswerMatches('that','if',['if','whether']),false);
 const point=grammarPack.points.find(item=>item.id==='indirect-question');
 const exercises=point.levels.mid.exercises;
 for(const ex of exercises){
  assert.ok(Array.isArray(ex.answers)&&ex.answers.length>=2,`복수 정답 누락: ${ex.sentence}`);
  assert.equal(ex.answers[0],ex.answer,'대표 정답은 첫 번째');
  for(const answer of ex.answers) assert.ok(lib.grammarAnswerMatches(answer,ex.answer,ex.answers),`${answer} 인정 실패`);
  assert.equal(lib.grammarAnswers(ex).join(' 또는 '),ex.answers.join(' 또는 '));
 }
 const source=read('src/app/english.js');
 assert.match(source,/grammarAnswerMatches\(userAnswer, exercise.answer, exercise.answers\)/);
 assert.match(source,/grammarAnswers\(exercise\)/);
});

test('영어 화면은 정적 팩만 읽고 AI 사용 횟수를 차감하지 않는다',()=>{
 const source=read('src/app/english.js');
 assert.doesNotMatch(source,/\/api\/english/);
 assert.doesNotMatch(source,/usage\(/);
 assert.doesNotMatch(source,/callAI/);
 assert.match(source,/\/english\/words\.json/);
 assert.match(source,/\/english\/talks\.json/);
 assert.match(source,/\/english\/grammar\.json/);
 assert.match(source,/buildQuiz\(/);
 assert.match(source,/setBookmarkWarning\(""\); queueStudyPush\(\)/);
 assert.ok(source.includes('setFocusTick(t => t + 1);'));
 assert.doesNotMatch(source,/이야기/,'시험 대비 효용이 낮은 이야기 탭은 두지 않는다');
 assert.doesNotMatch(source,/한글발음/);
});
