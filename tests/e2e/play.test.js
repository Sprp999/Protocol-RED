const test = require('node:test');
const assert = require('node:assert/strict');
const { launch, pageUrl, openEditor, count, pick, clickCell } = require('./helpers.js');

let env;
test.beforeEach(async () => {
  env = await launch();
  env.page.setDefaultTimeout(8000);
});
test.afterEach(async () => {
  await env.browser.close();
});

const FLOOR = "{id:'floor_light_1',w:1,h:1}";
// 10×6 방: 전부 바닥, (6,2)에 벽, 시작점 (2,2)
const ROOM = `MM.fillRect(m,'floor',${FLOOR},0,0,9,5); MM.placeBlock(m,'walls',{id:'test_wall',w:1,h:1},6,2); MM.setStart(m,2,2);`;
const play = (page) => page.evaluate(() => window.__editor.getPlay());
const startTest = async (page) => {
  await page.click('#btn-test');
  await page.waitForFunction(() => window.__editor.isPlaying());
};
const hold = async (page, key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

test('테스트 플레이를 누르면 시작 깃발 칸의 가운데에서 RED가 정면을 보고 가만히 서 있다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  assert.equal(await env.page.evaluate(() => window.__editor.isPlaying()), false);
  await startTest(env.page);
  const p = await play(env.page);
  assert.deepEqual([p.x, p.y], [2.5, 2.5]);
  assert.equal(p.dir, 'down');
  assert.equal(p.anim, 'idle');
  assert.equal(p.spawn.fallback, false);
  assert.equal(await env.page.evaluate(() => document.body.classList.contains('playing')), true);
  assert.equal(await env.page.locator('#play-bar').isVisible(), true);
  assert.equal(await env.page.locator('.sidebar').isVisible(), false, '테스트 중에는 편집 도구를 숨긴다');
  await env.page.waitForFunction(() => window.__editor.getPlay().imagesLoaded);
  assert.deepEqual(env.errors, []);
});

test('방향키로 걸으면 그 방향을 보며 걷기 애니메이션이 되고, 키를 떼면 가만히 있기로 바뀐다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await startTest(env.page);
  const x0 = (await play(env.page)).x;
  await env.page.keyboard.down('ArrowRight');
  await env.page.waitForTimeout(450);
  const mid = await play(env.page);
  assert.equal(mid.dir, 'right');
  assert.equal(mid.anim, 'walk');
  await env.page.keyboard.up('ArrowRight');
  assert.ok(mid.x - x0 > 1 && mid.x - x0 < 2.6, `4칸/초로 약 0.45초 이동 (${mid.x - x0})`);
  await env.page.waitForTimeout(150);
  const after = await play(env.page);
  assert.equal(after.anim, 'idle');
  assert.equal(after.dir, 'right', '멈춰도 마지막에 보던 방향');
  await hold(env.page, 'KeyA', 300);
  assert.equal((await play(env.page)).dir, 'left', 'A 키도 왼쪽');
  await hold(env.page, 'KeyW', 200);
  assert.equal((await play(env.page)).dir, 'up');
  const y1 = (await play(env.page)).y;
  await hold(env.page, 'KeyS', 300);
  const last = await play(env.page);
  assert.equal(last.dir, 'down');
  assert.ok(last.y > y1, 'S 키는 아래로');
});

test('벽에는 부딪혀서 통과하지 못하고, 맵 가장자리와 바닥 없는 검은 칸으로도 못 나간다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM.replace('setStart(m,2,2)', 'setStart(m,4,2)') });
  await startTest(env.page);
  await hold(env.page, 'ArrowRight', 1800);
  const p = await play(env.page);
  assert.ok(p.x < 6 - 0.28 + 0.03, `벽(6칸) 앞에서 멈춘다 x=${p.x}`);
  assert.equal(p.anim, 'idle', '못 가면 제자리 모션');
  await env.page.keyboard.press('Escape');
  const small = await launch();
  try {
    small.page.setDefaultTimeout(8000);
    await openEditor(small.page, { width: 10, height: 6, setup: `MM.fillRect(m,'floor',${FLOOR},1,1,3,3); MM.setStart(m,2,2);` });
    await small.page.click('#btn-test');
    await small.page.waitForFunction(() => window.__editor.isPlaying());
    await hold(small.page, 'ArrowLeft', 1500);
    await hold(small.page, 'ArrowUp', 1500);
    const q = await small.page.evaluate(() => window.__editor.getPlay());
    assert.ok(q.x >= 1.25 && q.x <= 1.4, `왼쪽 끝에서 멈춘다 x=${q.x}`);
    assert.ok(q.y >= 1.15 && q.y <= 1.3, `위쪽 끝에서 멈춘다 y=${q.y}`);
  } finally {
    await small.browser.close();
  }
});

test('Esc를 누르면 편집으로 돌아오고, 맵은 그대로이며 도구도 다시 쓸 수 있다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  const before = await count(env.page);
  await startTest(env.page);
  await hold(env.page, 'ArrowRight', 300);
  await env.page.keyboard.press('Escape');
  await env.page.waitForFunction(() => !window.__editor.isPlaying());
  assert.equal(await env.page.locator('.sidebar').isVisible(), true);
  assert.equal(await env.page.locator('#play-bar').isVisible(), false);
  assert.equal(await count(env.page), before, '걸어 다녀도 맵은 바뀌지 않는다');
  assert.equal(await env.page.evaluate(() => window.__editor.getPlay()), null);
  await pick(env.page, 'test_crate');
  await clickCell(env.page, 8, 4);
  assert.equal(await count(env.page), before + 1, '편집 도구가 다시 동작한다');
  // 버튼으로도 돌아올 수 있다
  await startTest(env.page);
  await env.page.click('#btn-stop');
  await env.page.waitForFunction(() => !window.__editor.isPlaying());
});

test('테스트 중에는 맵을 눌러도 블록이 놓이지 않고, 키를 눌러도 되돌리기가 동작하지 않는다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await pick(env.page, 'test_crate');
  const before = await count(env.page);
  await startTest(env.page);
  await env.page.mouse.click(600, 400);
  await env.page.keyboard.press('Control+z');
  assert.equal(await count(env.page), before);
});

test('시작 깃발이 없으면 처음 걸을 수 있는 바닥에서 시작하고 안내 문구를 보여준다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: `MM.fillRect(m,'floor',${FLOOR},0,0,9,5);` });
  await startTest(env.page);
  const p = await play(env.page);
  assert.deepEqual([p.x, p.y], [0.5, 0.5]);
  assert.equal(p.spawn.fallback, true);
  assert.match(await env.page.textContent('#play-msg'), /시작/);
});

test('깃발이 벽 위에 있으면 가장 가까운 걸을 수 있는 칸에서 시작한다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM.replace('setStart(m,2,2)', 'setStart(m,6,2)') });
  await startTest(env.page);
  const p = await play(env.page);
  assert.equal(p.spawn.fallback, true);
  assert.ok(Math.abs(p.x - 6.5) + Math.abs(p.y - 2.5) <= 1.01);
});

test('걸을 수 있는 바닥이 하나도 없으면 시작하지 않고 이유를 알려준다', async () => {
  await openEditor(env.page, { width: 10, height: 6 });
  await env.page.click('#btn-test');
  await env.page.waitForTimeout(200);
  assert.equal(await env.page.evaluate(() => window.__editor.isPlaying()), false);
  assert.match(await env.page.textContent('#play-msg'), /바닥/);
  assert.equal(await env.page.locator('.sidebar').isVisible(), true);
});

test('맵 목록의 플레이 버튼으로 열면 바로 테스트 플레이가 시작된다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await env.page.goto(pageUrl('index.html'));
  const href = await env.page.locator('.map-card .btn-play').first().getAttribute('href');
  assert.match(href, /^editor\.html\?id=.+&play=1$/);
  await env.page.click('.map-card .btn-play');
  await env.page.waitForFunction(() => window.__editor && window.__editor.isPlaying());
  assert.deepEqual([(await play(env.page)).x, (await play(env.page)).y], [2.5, 2.5]);
});

test('테스트 중에도 움직이는 블록은 계속 돌아가고 가장자리 어둡게는 켜져 있다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM + " MM.placeBlock(m,'walldeco',{id:'fan_1',w:1,h:1},3,0);" });
  await startTest(env.page);
  await env.page.waitForTimeout(300);
  const d = await env.page.evaluate(() => window.__editor.getLastDraw());
  assert.equal(d.animated, 16);
  assert.ok(d.shaded > 0);
});

// ---- 화면 배율 (너무 가깝다는 의견으로 기본을 2배에서 1.5배로 낮추고, 조절할 수 있게 함) ----
const scaleOf = (page) => page.evaluate(() => window.__editor.getPlayScale());

test('테스트 플레이 화면 기본 배율은 1.5배다 (캐릭터를 둘러싼 화면이 예전보다 넓다)', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await startTest(env.page);
  assert.equal(await scaleOf(env.page), 1.5);
  // 보이는 칸 수: 가로가 화면 폭 ÷ (64×1.5)칸
  const cells = await env.page.evaluate(() => document.getElementById('map-canvas').getBoundingClientRect().width / (64 * window.__editor.getPlayScale()));
  assert.ok(cells > 11, `가로로 ${cells.toFixed(1)}칸이 보인다`);
  assert.match(await env.page.textContent('#play-zoom'), /150%/);
});

test('마우스 휠과 + - 키로 한 단계씩 가깝게/멀게 보고, 1배와 3배에서 멈춘다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await startTest(env.page);
  await env.page.mouse.move(600, 400);
  await env.page.mouse.wheel(0, 120); // 휠을 내리면 멀어진다
  await env.page.waitForFunction(() => window.__editor.getPlayScale() === 1);
  await env.page.waitForTimeout(200);
  await env.page.mouse.wheel(0, 120);
  await env.page.waitForTimeout(200);
  assert.equal(await scaleOf(env.page), 1, '1배보다 멀어지지 않는다');
  await env.page.keyboard.press('Equal'); // + 키 (=)
  assert.equal(await scaleOf(env.page), 1.5);
  await env.page.keyboard.press('NumpadAdd');
  assert.equal(await scaleOf(env.page), 2);
  await env.page.keyboard.press('Equal');
  await env.page.keyboard.press('Equal');
  assert.equal(await scaleOf(env.page), 3, '3배보다 가까워지지 않는다');
  await env.page.keyboard.press('Minus');
  assert.equal(await scaleOf(env.page), 2);
  await env.page.keyboard.press('NumpadSubtract');
  assert.equal(await scaleOf(env.page), 1.5);
  assert.match(await env.page.textContent('#play-zoom'), /150%/);
  // 배율을 바꿔도 캐릭터는 화면 가운데에 있고 걷기는 그대로 된다
  await hold(env.page, 'ArrowRight', 200);
  assert.equal((await play(env.page)).dir, 'right');
});

test('고른 배율은 기억되어 다음에 테스트 플레이를 열 때도 그대로이고, 편집 화면의 보기는 건드리지 않는다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  const editView = await env.page.evaluate(() => ({ ...window.__editor.getView() }));
  await startTest(env.page);
  await env.page.keyboard.press('Minus');
  assert.equal(await scaleOf(env.page), 1);
  await env.page.keyboard.press('Escape');
  await env.page.waitForFunction(() => !window.__editor.isPlaying());
  assert.deepEqual(await env.page.evaluate(() => ({ ...window.__editor.getView() })), editView, '편집 화면의 확대·위치는 그대로');
  await env.page.reload();
  await env.page.waitForFunction(() => window.__editor && window.__editor.getMap());
  await startTest(env.page);
  assert.equal(await scaleOf(env.page), 1);
  assert.deepEqual(env.errors, []);
});

// ---- 캐릭터 고르기 (RED, 제로) ----
test('캐릭터 고르기 목록에 RED와 제로가 있고 기본은 RED다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  const opts = await env.page.locator('#play-char option').evaluateAll((els) => els.map((e) => [e.value, e.textContent.trim()]));
  assert.deepEqual(opts, [['red', 'RED'], ['zero', '제로'], ['glitch', '글리치']]);
  assert.equal(await env.page.inputValue('#play-char'), 'red');
  await startTest(env.page);
  assert.equal((await play(env.page)).character, 'red');
  assert.equal(await env.page.locator('#play-char').isVisible(), false, '테스트 중에는 편집 도구처럼 숨긴다');
});

test('제로를 고르고 테스트하면 제로로 걷고, 4방향 모두 오류 없이 나오며, 고른 캐릭터는 기억된다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await env.page.selectOption('#play-char', 'zero');
  await startTest(env.page);
  await env.page.waitForFunction(() => window.__editor.getPlay().imagesLoaded);
  assert.equal((await play(env.page)).character, 'zero');
  const x0 = (await play(env.page)).x;
  for (const [key, dir] of [['ArrowRight', 'right'], ['ArrowLeft', 'left'], ['ArrowUp', 'up'], ['ArrowDown', 'down']]) {
    await hold(env.page, key, 250);
    assert.equal((await play(env.page)).dir, dir);
  }
  assert.ok(Number.isFinite((await play(env.page)).x) && Number.isFinite(x0));
  await env.page.keyboard.press('Escape');
  await env.page.waitForFunction(() => !window.__editor.isPlaying());
  await env.page.reload();
  await env.page.waitForFunction(() => window.__editor && window.__editor.getMap());
  assert.equal(await env.page.inputValue('#play-char'), 'zero', '고른 캐릭터를 기억한다');
  await startTest(env.page);
  assert.equal((await play(env.page)).character, 'zero');
  assert.deepEqual(env.errors, []);
});

test('주소의 char=zero 로 캐릭터를 바로 정할 수 있고, 없는 캐릭터 이름은 무시한다', async () => {
  const id = await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await env.page.goto(pageUrl('editor.html') + '?id=' + id + '&play=1&char=zero');
  await env.page.waitForFunction(() => window.__editor && window.__editor.isPlaying());
  assert.equal((await play(env.page)).character, 'zero');
  await env.page.goto(pageUrl('editor.html') + '?id=' + id + '&play=1&char=없는이름');
  await env.page.waitForFunction(() => window.__editor && window.__editor.isPlaying());
  assert.ok(['red', 'zero'].includes((await play(env.page)).character), '없는 이름이면 기억해 둔 캐릭터나 기본 캐릭터를 쓴다');
  assert.deepEqual(env.errors, []);
});

test('캐릭터마다 다른 그림으로 그려진다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  const shot = async (ch) => {
    await env.page.selectOption('#play-char', ch);
    await startTest(env.page);
    await env.page.waitForFunction(() => window.__editor.getPlay().imagesLoaded);
    await env.page.waitForTimeout(200);
    const b = await env.page.screenshot({ clip: { x: 470, y: 250, width: 340, height: 300 } });
    await env.page.keyboard.press('Escape');
    await env.page.waitForFunction(() => !window.__editor.isPlaying());
    return b.toString('base64');
  };
  const red = await shot('red');
  const zero = await shot('zero');
  assert.notEqual(red, zero);
});

test('글리치도 4방향으로 걷고, 키가 더 커도(100px) 발바닥이 칸 가운데에 맞는다', async () => {
  await openEditor(env.page, { width: 10, height: 6, setup: ROOM });
  await env.page.selectOption('#play-char', 'glitch');
  await startTest(env.page);
  await env.page.waitForFunction(() => window.__editor.getPlay().imagesLoaded);
  assert.equal((await play(env.page)).character, 'glitch');
  assert.deepEqual([(await play(env.page)).x, (await play(env.page)).y], [2.5, 2.5]);
  for (const [key, dir] of [['ArrowRight', 'right'], ['ArrowLeft', 'left'], ['ArrowUp', 'up'], ['ArrowDown', 'down']]) {
    await hold(env.page, key, 250);
    assert.equal((await play(env.page)).dir, dir);
  }
  await env.page.keyboard.press('Escape');
  await env.page.waitForFunction(() => !window.__editor.isPlaying());
  assert.equal(await env.page.inputValue('#play-char'), 'glitch');
  assert.deepEqual(env.errors, []);
});
