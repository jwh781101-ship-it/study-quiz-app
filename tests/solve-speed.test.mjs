import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const server = fs.readFileSync(new URL('src/app/lib/ai-server.js', root), 'utf8');
const route = fs.readFileSync(new URL('src/app/api/generate/route.js', root), 'utf8');

test('사진 풀이만 Claude 추론 수준을 낮추고 출제는 건드리지 않는다', () => {
  assert.match(route, /const PHOTO_SOLVE_EFFORT='medium';/);
  assert.match(route, /\.\.\.\(operation==='photo_chat_solve'\?\{effort:PHOTO_SOLVE_EFFORT,preferClaude:process\.env\.PHOTO_SOLVE_ENGINE==='claude'\}:\{\}\)/);
});

test('Claude 일반·스트리밍 호출 모두 추론 수준 옵션을 받는다', () => {
  assert.match(server, /body:JSON\.stringify\(\{model:'claude-sonnet-5-5',max_tokens:maxTokens,system,messages:\[\{role:'user',content\}\],\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)\}\)/);
  assert.match(server, /stream:true,\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)/);
});

test('효과가 없었던 Gemini 추론 설정은 보내지 않는다', () => {
  assert.doesNotMatch(server, /thinkingConfig|thinkingLevel|geminiFetchThinking/);
  assert.doesNotMatch(route, /PHOTO_SOLVE_THINKING/);
});
