const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../js/mapmodel.js');
const W = require('../../js/walk.js');

const defs = {
  f: { id: 'f', layer: 'floor', solid: false },
  fd: { id: 'fd', layer: 'floordeco', solid: false },
  wall: { id: 'wall', layer: 'walls', solid: true },
  deco: { id: 'deco', layer: 'walldeco', solid: true },
  crate: { id: 'crate', layer: 'objects', solid: true },
  rug: { id: 'rug', layer: 'objects', solid: false }, // 막히지 않는 물건(가정)
};
const blockOf = (id) => defs[id] || null;
const put = (m, layer, id, x, y, w = 1, h = 1) => M.placeBlock(m, layer, { id, w, h }, x, y);
const BOX = { hw: 0.28, hh: 0.16 };

// 8×5 방: 전부 바닥. (3,1)에 벽, (5,2)에 상자, (1,3)은 구멍(바닥 없음)
function room() {
  const m = M.createMap({ id: 'r', name: 'r', width: 8, height: 5 });
  M.fillRect(m, 'floor', { id: 'f', w: 1, h: 1 }, 0, 0, 7, 4);
  put(m, 'walls', 'wall', 3, 1);
  put(m, 'objects', 'crate', 5, 2);
  M.eraseTopAt(m, 1, 3);
  return m;
}

test('buildWalkGrid: 바닥만 걸을 수 있고 벽·벽꾸미기·물건은 막히고 빈 칸과 맵 밖은 못 간다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  assert.equal(W.isWalkableCell(g, 0, 0), true);
  assert.equal(W.isWalkableCell(g, 3, 1), false, '벽');
  assert.equal(W.isWalkableCell(g, 5, 2), false, '물건');
  assert.equal(W.isWalkableCell(g, 1, 3), false, '바닥 없는 검은 빈 칸');
  assert.equal(W.isWalkableCell(g, -1, 0), false);
  assert.equal(W.isWalkableCell(g, 8, 0), false);
  assert.equal(W.isWalkableCell(g, 0, 5), false);
});

test('buildWalkGrid: 바닥꾸미기는 걸을 수 있고, 벽꾸미기는 막힌다', () => {
  const m = room();
  put(m, 'floordeco', 'fd', 0, 0);
  put(m, 'walldeco', 'deco', 6, 3);
  const g = W.buildWalkGrid(m, blockOf);
  assert.equal(W.isWalkableCell(g, 0, 0), true);
  assert.equal(W.isWalkableCell(g, 6, 3), false);
});

test('buildWalkGrid: 바닥꾸미기만 있는 칸도 바닥 계열이라 걸을 수 있다', () => {
  const m = M.createMap({ id: 'r', name: 'r', width: 3, height: 3 });
  put(m, 'floordeco', 'fd', 1, 1);
  assert.equal(W.isWalkableCell(W.buildWalkGrid(m, blockOf), 1, 1), true);
});

test('buildWalkGrid: 여러 칸 블록은 차지한 모든 칸이 막히고, 목록에 없는 물건은 막힌다', () => {
  const m = room();
  put(m, 'objects', 'crate', 1, 0, 2, 1); // 2칸
  put(m, 'objects', '없는블록', 6, 4);
  const g = W.buildWalkGrid(m, blockOf);
  assert.equal(W.isWalkableCell(g, 1, 0), false);
  assert.equal(W.isWalkableCell(g, 2, 0), false);
  assert.equal(W.isWalkableCell(g, 6, 4), false);
});

test('buildWalkGrid: 블록이 solid:false 라고 하면 막히지 않는다', () => {
  const m = room();
  put(m, 'objects', 'rug', 6, 1);
  assert.equal(W.isWalkableCell(W.buildWalkGrid(m, blockOf), 6, 1), true);
});

test('isBoxWalkable: 칸 가운데는 되고, 발 상자가 막힌 칸에 걸치면 안 된다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  assert.equal(W.isBoxWalkable(g, 2.5, 1.5, BOX.hw, BOX.hh), true);
  assert.equal(W.isBoxWalkable(g, 2.75, 1.5, BOX.hw, BOX.hh), false, '오른쪽 끝이 벽 칸(3)에 걸친다');
  assert.equal(W.isBoxWalkable(g, 2.71, 1.5, BOX.hw, BOX.hh), true);
  assert.equal(W.isBoxWalkable(g, 0.2, 0.5, BOX.hw, BOX.hh), false, '맵 밖으로 걸친다');
});

test('moveStep: 벽 앞에서 멈추고 벽을 통과하지 않는다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  const p = W.moveStep(g, { x: 1.5, y: 1.5 }, 3, 0, BOX);
  assert.ok(p.x <= 3 - BOX.hw + 1e-9 && p.x > 2.6, `x=${p.x}`);
  assert.equal(p.y, 1.5);
});

test('moveStep: 벽에 비스듬히 부딪히면 막히지 않은 쪽으로는 미끄러진다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  const p = W.moveStep(g, { x: 2.6, y: 1.5 }, 1, 0.5, BOX);
  assert.ok(p.y > 1.5 + 0.4, '아래로는 계속 움직인다');
  assert.ok(p.x <= 3 - BOX.hw + 1e-9);
});

test('moveStep: 맵 가장자리와 구멍(바닥 없는 칸)을 넘어가지 못한다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  const left = W.moveStep(g, { x: 0.5, y: 0.5 }, -3, 0, BOX);
  assert.ok(left.x >= BOX.hw - 1e-9);
  const hole = W.moveStep(g, { x: 1.5, y: 2.5 }, 0, 2, BOX);
  assert.ok(hole.y <= 3 - BOX.hh + 1e-9, `구멍 위에서 멈춘다 y=${hole.y}`);
});

test('moveStep: 막힘이 없으면 요청한 만큼 그대로 움직인다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  const p = W.moveStep(g, { x: 1.5, y: 0.5 }, 0.2, 0.3, BOX);
  assert.ok(Math.abs(p.x - 1.7) < 1e-9 && Math.abs(p.y - 0.8) < 1e-9);
});

test('findSpawn: 시작점이 걸을 수 있는 칸이면 그 칸 가운데에서 시작한다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  assert.deepEqual(W.findSpawn(g, { x: 2, y: 2 }), { x: 2.5, y: 2.5, fallback: false });
});

test('findSpawn: 시작점이 막힌 칸이면 가장 가까운 걸을 수 있는 칸에서, 없으면 처음 걸을 수 있는 칸에서 시작한다', () => {
  const g = W.buildWalkGrid(room(), blockOf);
  const near = W.findSpawn(g, { x: 3, y: 1 }); // 벽 위에 깃발
  assert.equal(near.fallback, true);
  assert.ok(W.isWalkableCell(g, Math.floor(near.x), Math.floor(near.y)));
  assert.ok(Math.abs(near.x - 3.5) + Math.abs(near.y - 1.5) <= 1.01, '바로 이웃 칸');
  const none = W.findSpawn(g, null);
  assert.deepEqual(none, { x: 0.5, y: 0.5, fallback: true });
});

test('findSpawn: 걸을 수 있는 칸이 하나도 없으면 null', () => {
  const m = M.createMap({ id: 'e', name: 'e', width: 4, height: 4 });
  assert.equal(W.findSpawn(W.buildWalkGrid(m, blockOf), { x: 1, y: 1 }), null);
});

test('inputVector: 대각선도 같은 속도(길이 1)로 정규화하고, 반대 키는 서로 지운다', () => {
  assert.deepEqual(W.inputVector({ right: true }), { x: 1, y: 0 });
  const d = W.inputVector({ right: true, down: true });
  assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9 && d.x > 0 && d.y > 0);
  assert.deepEqual(W.inputVector({ left: true, right: true }), { x: 0, y: 0 });
  assert.deepEqual(W.inputVector({}), { x: 0, y: 0 });
});

test('pickDirection: 누른 방향을 보고, 계속 누르고 있으면 그대로, 아무것도 안 누르면 마지막 방향', () => {
  assert.equal(W.pickDirection('down', { left: true }), 'left');
  assert.equal(W.pickDirection('left', { left: true, up: true }), 'left', '누르고 있던 방향 유지');
  assert.equal(W.pickDirection('left', { up: true, left: false }), 'up');
  assert.equal(W.pickDirection('right', {}), 'right');
  assert.equal(W.pickDirection('up', { down: true }), 'down');
});
