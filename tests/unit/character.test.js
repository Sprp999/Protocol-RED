const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../../data/characters.js');
const C = require('../../js/character.js');

const RED = C.get('red');

test('모든 캐릭터는 id가 유일하고, 걷기·가만히 있기 시트 파일이 칸 크기×격자와 정확히 맞는다', () => {
  const all = globalThis.PR.CHARACTER_DEFS;
  assert.ok(all.length >= 2);
  assert.equal(new Set(all.map((c) => c.id)).size, all.length);
  for (const c of all) {
    assert.ok(c.name, c.id);
    assert.deepEqual(c.directions, ['down', 'left', 'right', 'up'], c.id);
    for (const name of ['walk', 'idle']) {
      const a = c[name];
      const buf = fs.readFileSync(path.join(__dirname, '..', '..', a.file));
      assert.equal(buf.readUInt32BE(16), a.cols * c.cell.w, `${c.id} ${name} 가로`);
      assert.equal(buf.readUInt32BE(20), a.rows * c.cell.h, `${c.id} ${name} 세로`);
      assert.equal(a.rows, c.directions.length, c.id);
      assert.ok(a.frames >= 1 && a.frames <= a.cols, c.id);
      assert.ok(a.fps >= 1 && a.fps <= 60, c.id);
    }
    assert.ok(c.speed > 0 && c.box.hw > 0 && c.box.hh > 0, c.id);
    assert.ok(c.anchor.x > 0 && c.anchor.y > 0 && c.anchor.y <= c.cell.h, c.id);
  }
});

test('제로 캐릭터가 이름과 함께 등록되어 있고, RED와 같은 칸 크기·방향 순서를 쓴다', () => {
  const zero = C.get('zero');
  assert.ok(zero);
  assert.equal(zero.name, '제로');
  assert.deepEqual(zero.cell, RED.cell);
  assert.deepEqual(zero.directions, RED.directions);
  assert.ok(zero.walk.file.includes('zero') && zero.idle.file.includes('zero'));
  assert.equal(C.get('없는캐릭터'), null);
});

test('frameIndex: 시간(ms)과 초당 프레임으로 지금 프레임을 구하고 한 바퀴 돌면 처음으로 돌아간다', () => {
  assert.equal(C.frameIndex(0, 10, 8), 0);
  assert.equal(C.frameIndex(99, 10, 8), 0);
  assert.equal(C.frameIndex(100, 10, 8), 1);
  assert.equal(C.frameIndex(799, 10, 8), 7);
  assert.equal(C.frameIndex(800, 10, 8), 0);
  assert.equal(C.frameIndex(-50, 10, 8), 0);
});

test('sourceRect: 방향은 행, 프레임은 열로 시트에서 잘라낼 네모를 돌려준다', () => {
  assert.deepEqual(C.sourceRect(RED, 'walk', 'down', 0), { sx: 0, sy: 0, sw: 72, sh: 88 });
  assert.deepEqual(C.sourceRect(RED, 'walk', 'left', 3), { sx: 216, sy: 88, sw: 72, sh: 88 });
  assert.deepEqual(C.sourceRect(RED, 'idle', 'right', 7), { sx: 504, sy: 176, sw: 72, sh: 88 });
  assert.deepEqual(C.sourceRect(RED, 'idle', 'up', 2), { sx: 144, sy: 264, sw: 72, sh: 88 });
  assert.throws(() => C.sourceRect(RED, 'walk', '위쪽', 0), /방향/);
  assert.throws(() => C.sourceRect(RED, 'run', 'down', 0), /애니메이션/);
});

test('정면은 아래쪽, 오른쪽 키는 3번째 그림(오른쪽 행)이다', () => {
  assert.equal(RED.directions.indexOf('down'), 0);
  assert.equal(RED.directions.indexOf('right'), 2, '사용자 확인: 3번째 그림이 → 키용');
});

test('글리치 캐릭터는 한 칸이 72×100(RED·제로보다 키가 큼)이고 발바닥 위치가 그림 맨 아래에 맞는다', () => {
  const g = C.get('glitch');
  assert.ok(g);
  assert.equal(g.name, '글리치');
  assert.deepEqual(g.cell, { w: 72, h: 100 });
  assert.deepEqual(g.directions, RED.directions);
  assert.equal(g.anchor.y, 98, '그림 맨 아래(발끝) 줄');
  assert.deepEqual(C.sourceRect(g, 'walk', 'right', 2), { sx: 144, sy: 200, sw: 72, sh: 100 });
  assert.ok(g.walk.file.includes('glitch') && g.idle.file.includes('glitch'));
});
