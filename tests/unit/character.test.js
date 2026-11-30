const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../../data/characters.js');
const C = require('../../js/character.js');

const RED = C.get('red');

test('RED 캐릭터 정의가 있고, 걷기·가만히 있기 시트 파일이 칸 크기×격자와 정확히 맞는다', () => {
  assert.ok(RED);
  assert.deepEqual(RED.directions, ['down', 'left', 'right', 'up']);
  for (const name of ['walk', 'idle']) {
    const a = RED[name];
    const buf = fs.readFileSync(path.join(__dirname, '..', '..', a.file));
    assert.equal(buf.readUInt32BE(16), a.cols * RED.cell.w, `${name} 가로`);
    assert.equal(buf.readUInt32BE(20), a.rows * RED.cell.h, `${name} 세로`);
    assert.equal(a.rows, RED.directions.length);
    assert.ok(a.frames >= 1 && a.frames <= a.cols);
    assert.ok(a.fps >= 1 && a.fps <= 60);
  }
  assert.ok(RED.speed > 0 && RED.box.hw > 0 && RED.box.hh > 0);
  assert.ok(RED.anchor.x > 0 && RED.anchor.y > 0 && RED.anchor.y <= RED.cell.h);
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
