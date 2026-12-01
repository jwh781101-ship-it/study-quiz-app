import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
const source = await readFile(new URL('../src/app/lib/mate.js', import.meta.url), 'utf8');
const { MATE_ITEMS, FACE_IDS, createMate, normalizeMate, equipPart, accessoryParts } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const FILES = ['bisom', 'cat', 'bear', 'penguin'];

test('꾸미기 아이템 아이디는 겹치지 않고 해금 경험치 순서로 정렬돼 있다', () => {
  assert.equal(new Set(MATE_ITEMS.map(item => item.kind + ':' + item.id)).size, MATE_ITEMS.length);
  for (const kind of ['background', 'accessory']) {
    const xp = MATE_ITEMS.filter(item => item.kind === kind).map(item => item.requiredXp);
    assert.deepEqual(xp, [...xp].sort((a, b) => a - b));
    assert.equal(xp[0], 0);
  }
  assert.ok(MATE_ITEMS.filter(item => item.kind === 'accessory').length >= 12);
});

test('모든 캐릭터와 소품 조합마다 처음부터 착용한 이미지가 있다', async () => {
  for (const file of FILES) {
    await access(new URL(`../public/mascots/${file}.webp`, import.meta.url));
    for (const item of MATE_ITEMS.filter(entry => entry.kind === 'accessory' && entry.id !== 'none')) {
      await access(new URL(`../public/mascots/items/${file}-${item.id}.webp`, import.meta.url));
    }
  }
});

test('기존 사용자가 장착한 소품 아이디는 그대로 유효하다', () => {
  for (const id of ['cap', 'glasses', 'headphones', 'star']) assert.ok(MATE_ITEMS.some(item => item.kind === 'accessory' && item.id === id));
});

test('머리·몸 소품과 얼굴 소품의 모든 조합 이미지가 있다', async () => {
  const mains = MATE_ITEMS.filter(item => item.kind === 'accessory' && item.id !== 'none' && !FACE_IDS.includes(item.id));
  assert.equal(mains.length, 11);
  for (const file of FILES) for (const main of mains) for (const face of FACE_IDS) {
    await access(new URL(`../public/mascots/items/${file}-${main.id}-${face}.webp`, import.meta.url));
  }
});

test('소품 두 칸 착용은 해금된 소품만 조합되고 저장 후에도 유지된다', () => {
  const rich = { ...createMate(), xp: 1000 };
  let state = equipPart(rich, 'main', 'wizard');
  state = equipPart(state, 'face', 'sunglasses');
  assert.equal(state.equipped.accessory, 'wizard+sunglasses');
  assert.deepEqual(accessoryParts(state.equipped.accessory), { main: 'wizard', face: 'sunglasses' });
  assert.equal(normalizeMate(JSON.parse(JSON.stringify(state))).equipped.accessory, 'wizard+sunglasses');
  assert.equal(equipPart(state, 'main', 'none').equipped.accessory, 'sunglasses');
  assert.equal(equipPart(state, 'face', 'none').equipped.accessory, 'wizard');
  assert.equal(equipPart(state, 'main', 'glasses').equipped.accessory, 'wizard+sunglasses');
  assert.equal(equipPart(state, 'face', 'cap').equipped.accessory, 'wizard+sunglasses');
  const poor = { ...createMate(), xp: 100 };
  assert.equal(equipPart(poor, 'main', 'crown').equipped.accessory, 'none');
  assert.equal(normalizeMate({ xp: 100, equipped: { accessory: 'cap+sunglasses' } }).equipped.accessory, 'none');
  assert.equal(normalizeMate({ xp: 1000, equipped: { accessory: 'cap+cap' } }).equipped.accessory, 'none');
  assert.equal(normalizeMate({ xp: 1000, equipped: { accessory: 'glasses+cap' } }).equipped.accessory, 'none');
  assert.equal(normalizeMate({ xp: 1000, equipped: { accessory: 'cap+glasses+star' } }).equipped.accessory, 'none');
});
