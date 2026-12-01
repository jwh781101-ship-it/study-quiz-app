import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const server = fs.readFileSync(new URL('src/app/lib/ai-server.js', root), 'utf8');
const route = fs.readFileSync(new URL('src/app/api/generate/route.js', root), 'utf8');

test('사진 풀이만 추론 수준을 낮추고 출제는 건드리지 않는다', () => {
  assert.match(route, /const PHOTO_SOLVE_EFFORT='medium';/);
  assert.match(route, /const PHOTO_SOLVE_THINKING='minimal';/);
  assert.match(route, /\.\.\.\(operation==='photo_chat_solve'\?\{effort:PHOTO_SOLVE_EFFORT,thinkingLevel:PHOTO_SOLVE_THINKING\}:\{\}\)/);
});

test('Claude와 Gemini 모두 추론 수준 옵션을 받는다', () => {
  assert.match(server, /body:JSON\.stringify\(\{model:'claude-sonnet-5-5',max_tokens:maxTokens,system,messages:\[\{role:'user',content\}\],\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)\}\)/);
  assert.match(server, /stream:true,\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)/);
  // 비스트리밍 Gemini 호출은 이 설정에서 빈 응답이 나와 전달하지 않고, 스트리밍만 전달한다.
  assert.equal((server.match(/thinkingLevel:args\.thinkingLevel/g) || []).length, 1);
  assert.equal((server.match(/geminiFetchThinking\(/g) || []).length, 3);
});

test('Gemini 모델이 추론 설정을 거부(400)하면 설정 없이 한 번 더 보낸다', () => {
  assert.match(server, /failure\.upstreamStatus=response\.status/);
  assert.match(server, /e\?\.upstreamStatus===400\)\{geminiThinkingRejected\.add\(model\);return await geminiFetch\(url,\{\.\.\.options,body:build\(false\)\}\)/);
  assert.match(server, /const useThinking=!!thinkingLevel&&!geminiThinkingRejected\.has\(model\)/);
});
