import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const server = fs.readFileSync(new URL('src/app/lib/ai-server.js', root), 'utf8');
const route = fs.readFileSync(new URL('src/app/api/generate/route.js', root), 'utf8');

test('사진 풀이는 Claude 폴백에서도 중간 추론 수준을 쓰고 대화 풀이에만 힌트를 낮춘다', () => {
  assert.match(route, /const PHOTO_SOLVE_EFFORT='medium';/);
  assert.match(route, /\.\.\.\(operation==='photo_chat_solve'\?\{effort:PHOTO_SOLVE_EFFORT,thinkingLevel:'medium',preferClaude:process\.env\.PHOTO_SOLVE_ENGINE==='claude'\}:\{thinkingLevel:'low'\}\)/);
});

test('Claude 일반·스트리밍 호출 모두 추론 수준 옵션을 받는다', () => {
  assert.match(server, /body:JSON\.stringify\(\{model:'claude-sonnet-5-5',max_tokens:maxTokens,system,messages:\[\{role:'user',content\}\],\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)\}\)/);
  assert.match(server, /stream:true,\.\.\.\(effort\?\{output_config:\{effort\}\}:\{\}\)/);
});

// 2026-12-11 대표님 기준: Gemini 4 Hydrogen 은 기본 thinking level 이 high 라 추론 토큰이 크게 붙는다.
// 사진 판독·채점·출제는 low 로 낮춰 대기 시간과 원가를 줄이되, 모델이 거부하면 같은 요청을 한 번만 다시 보낸다.
test('Gemini 추론 수준은 모델이 지원하는 경우에만 low 로 보내고, 거부되면 다시 보내지 않는다', () => {
  assert.match(server, /export const DEFAULT_THINKING_LEVEL='low';/);
  assert.match(server, /function thinkingConfigFor\(model,level\)\{/);
  assert.match(server, /if\(!\/\^gemini-\(2\\\.5\|3\|4\)\/i\.test\(String\(model\|\|''\)\)\)return null;/);
  assert.match(server, /return \{thinkingLevel:value\};/);
  assert.match(server, /if\(!e\?\.thinkingIssue\|\|!generationConfig\.thinkingConfig\)throw e;\s*thinkingUnsupported=true;/);
  assert.doesNotMatch(server, /thinkingBudget/);
  assert.doesNotMatch(route, /PHOTO_SOLVE_THINKING/);
});
