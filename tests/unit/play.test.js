const test = require('node:test');
const assert = require('node:assert/strict');
require('../../data/characters.js');
const M = require('../../js/mapmodel.js');
require('../../js/walk.js');
require('../../js/character.js');
const P = require('../../js/play.js');

const RED = globalThis.PR.Character.get('red');
const defs = {
  f: { id: 'f', layer: 'floor', solid: false },
  wall: { id: 'wall', layer: 'walls', solid: true },
};
const blockOf = (id) => defs[id] || null;
function room(startAt) {
  const m = M.createMap({ id: 'r', name: 'r', width: 10, height: 6 });
  M.fillRect(m, 'floor', { id: 'f', w: 1, h: 1 }, 0, 0, 9, 5);
  M.placeBlock(m, 'walls', { id: 'wall', w: 1, h: 1 }, 5, 2);
  if (startAt) M.setStart(m, startAt[0], startAt[1]);
  return m;
}
const run = (play, ms, input) => { for (let t = 0; t < ms; t += 16) play.update(16, input); };

test('시작 깃발 칸의 가운데에서 정면(아래)을 보고 가만히 선 채로 시작한다', () => {
  const p = P.create({ map: room([2, 3]), def: RED, blockOf });
  assert.deepEqual([p.x, p.y], [2.5, 3.5]);
  assert.equal(p.dir, 'down');
  assert.equal(p.anim, 'idle');
  assert.equal(p.spawn.fallback, false);
  assert.deepEqual(p.cell(), { x: 2, y: 3 });
});

test('깃발이 없으면 처음 걸을 수 있는 칸에서 시작하고 fallback 으로 알려준다', () => {
  const p = P.create({ map: room(null), def: RED, blockOf });
  assert.deepEqual([p.x, p.y], [0.5, 0.5]);
  assert.equal(p.spawn.fallback, true);
});

test('걸을 수 있는 바닥이 없으면 시작할 수 없다(null)', () => {
  const m = M.createMap({ id: 'e', name: 'e', width: 4, height: 4 });
  assert.equal(P.create({ map: m, def: RED, blockOf }), null);
});

test('방향키를 누르면 속도(칸/초)대로 움직이고 걷기 애니메이션이 되고 방향을 본다', () => {
  const p = P.create({ map: room([1, 1]), def: RED, blockOf });
  const x0 = p.x;
  run(p, 500, { right: true });
  assert.ok(Math.abs(p.x - x0 - RED.speed * 0.5) < 0.15, `x 이동 ${p.x - x0}`);
  assert.equal(p.dir, 'right');
  assert.equal(p.anim, 'walk');
});

test('멈추면 가만히 있기 애니메이션으로 바뀌고 마지막에 보던 방향을 유지한다', () => {
  const p = P.create({ map: room([1, 1]), def: RED, blockOf });
  run(p, 200, { down: true });
  assert.equal(p.anim, 'walk');
  run(p, 100, {});
  assert.equal(p.anim, 'idle');
  assert.equal(p.dir, 'down');
});

test('벽에 막혀 못 움직이면 걷는 모션이 아니라 가만히 있기로 보인다', () => {
  const p = P.create({ map: room([4, 2]), def: RED, blockOf }); // 오른쪽 칸(5,2)이 벽
  run(p, 1500, { right: true });
  assert.ok(p.x < 5, '벽을 통과하지 않는다');
  assert.equal(p.dir, 'right');
  assert.equal(p.anim, 'idle', '더 못 가면 제자리');
});

test('애니메이션이 바뀔 때마다 0프레임부터 다시 시작한다', () => {
  const p = P.create({ map: room([1, 1]), def: RED, blockOf });
  run(p, 300, { right: true });
  assert.ok(p.frame() >= 0);
  run(p, 16, {});
  assert.equal(p.anim, 'idle');
  assert.equal(p.frame(), 0);
});

test('아주 긴 프레임 시간(탭이 멈췄다 돌아온 경우)에도 벽을 뚫고 순간이동하지 않는다', () => {
  const p = P.create({ map: room([4, 2]), def: RED, blockOf });
  p.update(5000, { right: true });
  assert.ok(p.x < 5);
});

test('camera: 캐릭터가 화면 가운데에 오도록 보는 위치를 계산한다', () => {
  const p = P.create({ map: room([2, 3]), def: RED, blockOf });
  const v = p.camera(1000, 600, 1.5);
  assert.equal(v.scale, 1.5);
  assert.ok(Math.abs(v.x + p.x * 64 * 1.5 - 500) < 1e-9);
  assert.ok(Math.abs(v.y + p.y * 64 * 1.5 - 300) < 1e-9);
});

test('foot: 그림을 놓을 발바닥 위치(칸 단위)는 발 상자의 아래쪽 가운데다', () => {
  const p = P.create({ map: room([2, 3]), def: RED, blockOf });
  assert.deepEqual(p.foot(), { x: 2.5, y: 3.5 + RED.box.hh });
});

test('테스트 플레이 화면 배율: 기본은 1.5배(예전 2배보다 멀리)이고 1, 1.5, 2, 3배로 한 단계씩 조절한다', () => {
  assert.deepEqual(P.ZOOM_STEPS, [1, 1.5, 2, 3]);
  assert.equal(P.DEFAULT_ZOOM, 1.5);
  assert.equal(P.stepZoom(1.5, +1), 2);
  assert.equal(P.stepZoom(1.5, -1), 1);
  assert.equal(P.stepZoom(1, -1), 1, '더 멀리는 못 간다');
  assert.equal(P.stepZoom(3, +1), 3, '더 가까이는 못 간다');
  assert.equal(P.stepZoom(2, -1), 1.5);
});

test('stepZoom: 저장된 값이 단계에 딱 맞지 않으면 가장 가까운 단계 기준으로 움직이고, 엉뚱한 값이면 기본값에서 시작한다', () => {
  assert.equal(P.stepZoom(1.4, +1), 2, '1.4는 1.5에 가깝다');
  assert.equal(P.stepZoom(5, -1), 2, '5는 3에 가깝다');
  assert.equal(P.stepZoom(undefined, +1), 2, '기본 1.5에서 한 단계');
  assert.equal(P.stepZoom(NaN, -1), 1);
  assert.equal(P.nearestZoom('abc'), 1.5);
  assert.equal(P.nearestZoom(2.2), 2);
});
