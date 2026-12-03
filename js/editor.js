(function () {
  const PR = window.PR;
  const MM = PR.MapModel;
  const VM = PR.ViewMath;
  const $ = (id) => document.getElementById(id);

  function pickBackend() {
    try {
      const t = '__pr_test__';
      window.localStorage.setItem(t, '1');
      window.localStorage.removeItem(t);
      return window.localStorage;
    } catch (e) {
      const mem = new Map();
      return {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
        removeItem: (k) => mem.delete(k),
      };
    }
  }

  const store = PR.Store.createStore(pickBackend(), PR.Blocks.sizeOf, PR.Blocks.layerOf);
  const params = new URLSearchParams(location.search);
  const map = params.get('id') ? store.loadMap(params.get('id')) : null;
  if (!map) {
    $('not-found').classList.remove('hidden');
    $('editor-body').classList.add('hidden');
    return;
  }

  function readGridPref() {
    try {
      return window.localStorage.getItem('pr.grid') !== '0';
    } catch (e) {
      return true;
    }
  }
  function readShadePref() {
    try {
      return window.localStorage.getItem('pr.shade') !== '0';
    } catch (e) {
      return true;
    }
  }
  const history = PR.History.createHistory(100);
  const canvas = $('map-canvas');
  const ctx = canvas.getContext('2d');
  const state = {
    map,
    view: { scale: 1, x: 0, y: 0 },
    tool: 'brush',
    layer: 'floor',
    blockId: null,
    category: null,
    showGrid: readGridPref(),
    edgeShade: readShadePref(),
    space: false,
    panning: null,
    stroke: null,
    rect: null,
    hover: null,
    fitted: false,
    cssW: 0,
    cssH: 0,
  };
  let lastDraw = { drawn: 0, animated: 0 };
  let drawCount = 0;
  let animTimer = 0;
  // ---- 테스트 플레이(RED로 걸어 다니기) 상태 ----
  function readPlayZoom() {
    try {
      return PR.Play.nearestZoom(window.localStorage.getItem('pr.playZoom') || PR.Play.DEFAULT_ZOOM);
    } catch (e) {
      return PR.Play.DEFAULT_ZOOM;
    }
  }
  // 걸어 다닐 캐릭터: 주소의 char= → 기억해 둔 선택 → 첫 번째 캐릭터 순서로 정한다
  function readPlayChar() {
    const known = (id) => (id && PR.Character.get(id) ? id : null);
    let saved = null;
    try {
      saved = window.localStorage.getItem('pr.playChar');
    } catch (e) { /* 저장소를 못 써도 동작한다 */ }
    return known(params.get('char')) || known(saved) || PR.CHARACTER_DEFS[0].id;
  }
  const playUi = { active: false, scale: readPlayZoom(), play: null, keys: { left: false, right: false, up: false, down: false }, raf: 0, last: 0, images: null, imagesById: {}, def: PR.Character.get(readPlayChar()) };
  window.__editor = {
    isPlaying: () => playUi.active,
    getPlayScale: () => playUi.scale,
    getPlay: () => (playUi.play
      ? { character: playUi.def.id, x: playUi.play.x, y: playUi.play.y, dir: playUi.play.dir, anim: playUi.play.anim, frame: playUi.play.frame(),
          cell: playUi.play.cell(), spawn: playUi.play.spawn, imagesLoaded: !!(playUi.images && playUi.images.walk && playUi.images.idle) }
      : null),
    getView: () => state.view,
    getMap: () => state.map,
    getSelection: () => state.rect,
    getLastDraw: () => lastDraw,
    getDrawCount: () => drawCount,
  };
  $('map-title').textContent = map.name;
  $('btn-grid').classList.toggle('active', state.showGrid);
  document.title = map.name + ' — Protocol-RED 맵 편집';

  // ---------- 그리기 ----------
  let frame = 0;
  function requestDraw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }
  function draw() {
    if (!state.cssW) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (playUi.active) {
      drawPlay();
      return;
    }
    let ghost = null;
    const block = state.blockId && PR.Blocks.get(state.blockId);
    if (state.tool === 'brush' && block && state.hover && !state.panning) {
      const { x, y } = state.hover;
      ghost = { block, x, y, valid: x >= 0 && y >= 0 && x + block.w <= map.width && y + block.h <= map.height };
    }
    lastDraw = PR.Render.drawMap(ctx, map, state.view, { viewW: state.cssW, viewH: state.cssH, showGrid: state.showGrid, ghost, rect: state.rect, markers: true, edgeShade: state.edgeShade });
    drawCount++;
    // 화면에 움직이는 블록이 있을 때만 그 속도에 맞춰 계속 다시 그린다
    clearTimeout(animTimer);
    if (lastDraw.animated) animTimer = setTimeout(requestDraw, Math.max(16, 1000 / lastDraw.animated));
    $('zoom-label').textContent = Math.round(state.view.scale * 100) + '%';
  }
  // 테스트 중 화면: 캐릭터가 가운데, 시작 깃발·격자·편집 표시는 숨기고 게임처럼 가장자리 어둡게를 켠다
  function drawPlay() {
    const play = playUi.play;
    const view = play.camera(state.cssW, state.cssH, playUi.scale);
    lastDraw = PR.Render.drawMap(ctx, map, view, {
      viewW: state.cssW, viewH: state.cssH, showGrid: false, markers: false, edgeShade: true,
      drawEntities: (c, v, cellPx) => {
        const sheet = playUi.images && playUi.images[play.anim];
        if (!sheet) return;
        const foot = play.foot();
        PR.Render.drawCharacter(c, sheet, playUi.def, play.anim, play.dir, play.frame(),
          { x: v.x + foot.x * cellPx, y: v.y + foot.y * cellPx }, cellPx / 64);
      },
    });
    drawCount++;
  }
  function playLoop(ts) {
    if (!playUi.active) return;
    const dt = playUi.last ? ts - playUi.last : 16;
    playUi.last = ts;
    playUi.play.update(dt, playUi.keys);
    draw();
    playUi.raf = requestAnimationFrame(playLoop);
  }
  // 테스트 중 화면 배율을 한 단계 바꾼다 (dir: +1 가깝게, -1 멀게). 고른 값은 기억해 둔다.
  function zoomPlay(dir) {
    playUi.scale = PR.Play.stepZoom(playUi.scale, dir);
    try {
      window.localStorage.setItem('pr.playZoom', String(playUi.scale));
    } catch (e) { /* 저장이 안 돼도 동작에는 문제없다 */ }
    $('play-zoom').textContent = '화면 ' + Math.round(playUi.scale * 100) + '%';
  }
  function showPlayMsg(text) {
    $('play-msg').textContent = text || '';
  }
  function startPlay() {
    if (playUi.active) return;
    // 고른 캐릭터로 시작한다 (캐릭터마다 속도·충돌 크기가 다를 수 있다)
    playUi.def = PR.Character.get(charSelect.value);
    playUi.images = playUi.imagesById[playUi.def.id];
    const play = PR.Play.create({ map, def: playUi.def, blockOf: PR.Blocks.get });
    if (!play) {
      showPlayMsg('걸어갈 수 있는 바닥이 없어서 테스트할 수 없어요. 바닥 블록을 먼저 놓아 주세요.');
      return;
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    flushSave();
    playUi.play = play;
    playUi.active = true;
    for (const k of Object.keys(playUi.keys)) playUi.keys[k] = false;
    showPlayMsg(play.spawn.fallback ? '시작 깃발이 없거나 막힌 곳이라서, 가장 가까운 바닥에서 시작했어요.' : '');
    document.body.classList.add('playing');
    $('play-bar').classList.remove('hidden');
    $('play-zoom').textContent = '화면 ' + Math.round(playUi.scale * 100) + '%';
    playUi.last = 0;
    clearTimeout(animTimer);
    playUi.raf = requestAnimationFrame(playLoop);
  }
  function stopPlay() {
    if (!playUi.active) return;
    playUi.active = false;
    playUi.play = null;
    cancelAnimationFrame(playUi.raf);
    document.body.classList.remove('playing');
    $('play-bar').classList.add('hidden');
    showPlayMsg('');
    for (const k of Object.keys(playUi.keys)) playUi.keys[k] = false;
    requestDraw();
  }
  $('btn-test').onclick = startPlay;
  $('btn-stop').onclick = stopPlay;
  // 캐릭터 목록을 채우고, 그림은 미리 다 불러 둔다(바꿔도 바로 보이게)
  const charSelect = $('play-char');
  for (const c of PR.CHARACTER_DEFS) {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = c.name;
    charSelect.appendChild(o);
    playUi.imagesById[c.id] = PR.Character.loadImages(c, requestDraw);
  }
  charSelect.value = playUi.def.id;
  playUi.images = playUi.imagesById[playUi.def.id];
  charSelect.onchange = () => {
    playUi.def = PR.Character.get(charSelect.value);
    playUi.images = playUi.imagesById[playUi.def.id];
    try {
      window.localStorage.setItem('pr.playChar', playUi.def.id);
    } catch (e) { /* 저장이 안 돼도 동작에는 문제없다 */ }
  };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    state.cssW = rect.width;
    state.cssH = rect.height;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    if (!state.fitted && rect.width > 0) {
      state.view = VM.fitView(map.width, map.height, rect.width, rect.height);
      state.fitted = true;
    }
    requestDraw();
  }
  new ResizeObserver(resizeCanvas).observe(canvas);

  // ---------- 저장 ----------
  let saveTimer = 0;
  function setStatus(text, error) {
    const s = $('save-status');
    s.textContent = text;
    s.classList.toggle('error', !!error);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    const res = store.saveMap(map);
    if (res.ok) {
      setStatus('저장됨', false);
      $('quota-banner').classList.add('hidden');
    } else {
      setStatus('저장 실패 — 전체 내보내기로 백업하세요', true);
      const b = $('quota-banner');
      b.textContent = res.message + ' (맵 목록 화면의 "전체 내보내기"를 눌러 주세요. 지금 화면의 작업은 그대로 있어요.)';
      b.classList.remove('hidden');
    }
  }
  function scheduleSave() {
    setStatus('저장 중…', false);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  }
  function flushSave() {
    if (saveTimer) saveNow();
  }
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
  });

  // ---------- 되돌리기 ----------
  function updateUndoButtons() {
    $('btn-undo').disabled = !history.canUndo();
    $('btn-redo').disabled = !history.canRedo();
  }
  function afterChange() {
    updateUndoButtons();
    scheduleSave();
    requestDraw();
  }
  function undo() {
    if (history.undo(map)) afterChange();
  }
  function redo() {
    if (history.redo(map)) afterChange();
  }
  $('btn-undo').onclick = undo;
  $('btn-redo').onclick = redo;

  // ---------- 팔레트 ----------
  function selectBlock(id) {
    const b = PR.Blocks.get(id);
    if (!b) return;
    state.blockId = id;
    state.layer = b.layer;
    state.category = b.category;
    if (state.tool === 'erase') state.tool = 'brush';
    syncUi();
  }
  function renderPalette() {
    const cats = PR.Blocks.categories(state.layer);
    if (!cats.includes(state.category)) state.category = cats[0] || null;
    const tabs = $('palette-tabs');
    tabs.textContent = '';
    for (const c of cats) {
      const t = document.createElement('button');
      t.className = 'palette-tab' + (c === state.category ? ' active' : '');
      t.textContent = c;
      t.dataset.category = c;
      t.onclick = () => {
        state.category = c;
        renderPalette();
      };
      tabs.appendChild(t);
    }
    const pal = $('palette');
    pal.textContent = '';
    if (!PR.Blocks.byLayer(state.layer).length) {
      const empty = document.createElement('p');
      empty.id = 'palette-empty';
      empty.className = 'palette-empty';
      empty.textContent = '이 층에는 아직 블록이 없어요. 블록 그림을 등록하면 여기에 나타나요.';
      pal.appendChild(empty);
    }
    for (const b of PR.Blocks.byLayer(state.layer).filter((x) => x.category === state.category)) {
      const btn = document.createElement('button');
      btn.className = 'palette-block' + (b.id === state.blockId ? ' active' : '');
      btn.dataset.blockId = b.id;
      btn.title = b.name + ' (' + b.w + '×' + b.h + '칸)';
      const sw = document.createElement('div');
      sw.className = 'swatch';
      if (b.anim) {
        // 애니메이션 시트 전체가 아니라 첫 프레임 한 장만 보여준다
        const level = PR.Blocks.imageFor(b.id, 64, 0);
        const cv = document.createElement('canvas');
        cv.width = 64;
        cv.height = 64;
        if (level) {
          const g = cv.getContext('2d');
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = 'high';
          const fit = PR.Blocks.fitInto(level.w, level.h, 64, 64);
          g.drawImage(level.src, 0, 0, level.w, level.h, fit.x, fit.y, fit.w, fit.h);
        } else {
          sw.style.background = b.color;
        }
        sw.appendChild(cv);
      } else if (b.file) {
        const img = document.createElement('img');
        img.src = b.file;
        img.alt = b.name;
        sw.appendChild(img);
      } else {
        sw.style.background = b.color;
        sw.textContent = b.name.charAt(0);
      }
      const nm = document.createElement('span');
      nm.className = 'pname';
      nm.textContent = b.name;
      btn.append(sw, nm);
      btn.onclick = () => selectBlock(b.id);
      pal.appendChild(btn);
    }
  }
  function syncUi() {
    const first = PR.Blocks.byLayer(state.layer)[0];
    const cur = state.blockId && PR.Blocks.get(state.blockId);
    if (!cur || cur.layer !== state.layer) {
      state.blockId = first ? first.id : null;
      state.category = first ? first.category : null;
    }
    for (const b of document.querySelectorAll('[data-layer]')) b.classList.toggle('active', b.dataset.layer === state.layer);
    for (const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('active', b.dataset.tool === state.tool);
    renderPalette();
    requestDraw();
  }
  // 층 버튼은 아래에서 위 순서(바닥 → 바닥꾸미기 → 벽 → 벽꾸미기 → 물건)로 만든다
  const layerRow = $('layer-buttons');
  for (const layer of [...MM.LAYERS, 'start']) {
    const btn = document.createElement('button');
    btn.dataset.layer = layer;
    btn.textContent = MM.LAYER_LABELS[layer] || '시작점';
    layerRow.appendChild(btn);
  }
  for (const b of document.querySelectorAll('[data-layer]')) {
    b.onclick = () => {
      state.layer = b.dataset.layer;
      syncUi();
    };
  }
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.onclick = () => {
      state.tool = b.dataset.tool;
      syncUi();
    };
  }

  // ---------- 화면 이동·확대 ----------
  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function zoomBy(factor, px, py) {
    state.view = VM.zoomAt(state.view, factor, px, py);
    requestDraw();
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (playUi.active) {
      // 휠을 올리면 가깝게, 내리면 멀게 (한 번에 한 단계씩, 너무 빨리 넘어가지 않게 간격을 둔다)
      const now = performance.now();
      if (now - (playUi.wheelAt || 0) > 100) {
        playUi.wheelAt = now;
        zoomPlay(e.deltaY < 0 ? +1 : -1);
      }
      return;
    }
    const p = localPoint(e);
    zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
  }, { passive: false });
  $('btn-zoom-in').onclick = () => zoomBy(1.25, state.cssW / 2, state.cssH / 2);
  $('btn-zoom-out').onclick = () => zoomBy(0.8, state.cssW / 2, state.cssH / 2);
  $('btn-fit').onclick = () => {
    state.view = VM.fitView(map.width, map.height, state.cssW, state.cssH);
    requestDraw();
  };
  $('btn-shade').classList.toggle('active', state.edgeShade);
  $('btn-shade').onclick = () => {
    state.edgeShade = !state.edgeShade;
    try {
      window.localStorage.setItem('pr.shade', state.edgeShade ? '1' : '0');
    } catch (e) { /* 저장이 안 돼도 동작에는 문제없다 */ }
    $('btn-shade').classList.toggle('active', state.edgeShade);
    requestDraw();
  };
  $('btn-grid').onclick = () => {
    state.showGrid = !state.showGrid;
    try {
      window.localStorage.setItem('pr.grid', state.showGrid ? '1' : '0');
    } catch (e) { /* 저장이 안 돼도 동작에는 문제없다 */ }
    $('btn-grid').classList.toggle('active', state.showGrid);
    requestDraw();
  };

  // ---------- 놓기·지우기 ----------
  function applyAt(cell) {
    if (state.tool === 'brush') {
      const b = state.blockId && PR.Blocks.get(state.blockId);
      if (!b) return null;
      if (b.layer === 'start') return MM.setStart(map, cell.x, cell.y); // 시작 깃발: 맵에 하나뿐이라 옮겨진다
      return MM.placeBlock(map, b.layer, { id: b.id, w: b.w, h: b.h }, cell.x, cell.y);
    }
    if (state.tool === 'erase') {
      // 한 번 끄는 동안, 방금 지운 여러 칸 블록이 있던 칸은 건너뛴다 (그 아래 블록까지 파고들어 지우지 않도록)
      const st = state.stroke;
      const key = cell.y * map.width + cell.x;
      if (st && st.cleared.has(key)) return null;
      // 시작 깃발이 맨 위에 보이므로 깃발을 먼저 지운다
      const patch = MM.eraseMarkerAt(map, cell.x, cell.y) || MM.eraseTopAt(map, cell.x, cell.y);
      if (patch && st && patch.ops[0].removed) {
        for (const r of patch.ops[0].removed) {
          for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) st.cleared.add(yy * map.width + xx);
        }
      }
      return patch;
    }
    return null;
  }
  function commitOne(patch) {
    if (!patch) return;
    history.commit(patch);
    afterChange();
  }
  function strokeTo(cell) {
    const st = state.stroke;
    // 빠르게 끌어도 빈 칸이 생기지 않도록 이전 칸과 이어서 채운다
    const from = st.last || cell;
    const steps = Math.max(Math.abs(cell.x - from.x), Math.abs(cell.y - from.y));
    for (let i = st.last ? 1 : 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      const patch = applyAt({
        x: Math.round(from.x + (cell.x - from.x) * t),
        y: Math.round(from.y + (cell.y - from.y) * t),
      });
      if (patch) st.patches.push(patch);
    }
    st.last = cell;
    requestDraw();
  }
  function endStroke() {
    const st = state.stroke;
    state.stroke = null;
    if (!st) return;
    const patch = MM.combinePatches(st.patches);
    if (patch) {
      history.commit(patch);
      afterChange();
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (playUi.active) return;
    canvas.setPointerCapture(e.pointerId);
    const p = localPoint(e);
    if (state.space || e.button === 1 || e.button === 2) {
      state.panning = { x: p.x, y: p.y };
      canvas.classList.add('panning');
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;
    const cell = VM.screenToCell(state.view, p.x, p.y);
    if (state.tool === 'rect') {
      state.rect = { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
      requestDraw();
      return;
    }
    state.stroke = { patches: [], last: null, cleared: new Set() };
    strokeTo(cell);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (playUi.active) return;
    const p = localPoint(e);
    state.hover = VM.screenToCell(state.view, p.x, p.y);
    if (state.panning) {
      state.view = VM.panBy(state.view, p.x - state.panning.x, p.y - state.panning.y);
      state.panning = { x: p.x, y: p.y };
    } else if (state.rect) {
      state.rect = { ...state.rect, x1: state.hover.x, y1: state.hover.y };
    } else if (state.stroke) {
      strokeTo(state.hover);
    }
    requestDraw();
  });
  function pointerEnd(e) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (state.panning) {
      state.panning = null;
      canvas.classList.remove('panning');
      requestDraw();
    }
    endStroke();
    endRect();
  }
  function endRect() {
    const r = state.rect;
    state.rect = null;
    requestDraw();
    const b = state.blockId && PR.Blocks.get(state.blockId);
    if (r && b && b.layer === 'start') commitOne(MM.setStart(map, r.x1, r.y1)); // 깃발은 영역이 아니라 마지막 칸에 놓는다
    else if (r && b) commitOne(MM.fillRect(map, b.layer, { id: b.id, w: b.w, h: b.h }, r.x0, r.y0, r.x1, r.y1));
  }
  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', pointerEnd);
  canvas.addEventListener('pointerleave', () => {
    if (!state.stroke && !state.panning) {
      state.hover = null;
      requestDraw();
    }
  });

  // ---------- 키보드 ----------
  const PLAY_KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (playUi.active) {
      // 테스트 중: 방향키/WASD 로 이동, Esc 로 돌아가기. 편집 단축키는 쓰지 않는다.
      if (e.code === 'Escape') {
        e.preventDefault();
        stopPlay();
      } else if (PLAY_KEYS[e.code]) {
        e.preventDefault();
        playUi.keys[PLAY_KEYS[e.code]] = true;
      } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        zoomPlay(+1);
      } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        zoomPlay(-1);
      } else if (e.code === 'Space') {
        e.preventDefault();
      }
      return;
    }
    if (e.code === 'Space') {
      state.space = true;
      e.preventDefault();
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      redo();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') state.space = false;
    if (PLAY_KEYS[e.code]) playUi.keys[PLAY_KEYS[e.code]] = false;
  });
  window.addEventListener('blur', () => {
    state.space = false;
    for (const k of Object.keys(playUi.keys)) playUi.keys[k] = false;
  });

  // ---------- 크기 변경 ----------
  $('btn-resize').onclick = () => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal"><h2>맵 크기 변경</h2>' +
      '<div class="row"><div><label for="resize-width">가로(칸)</label><input type="number" id="resize-width"></div>' +
      '<div><label for="resize-height">세로(칸)</label><input type="number" id="resize-height"></div></div>' +
      '<p class="note">크기를 바꾸면 되돌리기 기록이 지워져요. 줄이면 밖으로 나가는 블록은 사라져요.</p>' +
      '<div class="error" id="resize-error"></div>' +
      '<div class="actions"><button id="resize-cancel">취소</button><button id="resize-ok" class="primary">바꾸기</button></div></div>';
    document.body.appendChild(backdrop);
    const wIn = backdrop.querySelector('#resize-width');
    const hIn = backdrop.querySelector('#resize-height');
    wIn.value = map.width;
    hIn.value = map.height;
    wIn.focus();
    const close = () => backdrop.remove();
    backdrop.querySelector('#resize-cancel').onclick = close;
    backdrop.querySelector('#resize-ok').onclick = () => {
      const w = Number(wIn.value);
      const h = Number(hIn.value);
      const max = MM.MAX_SIZE;
      const err = backdrop.querySelector('#resize-error');
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > max || h > max) {
        err.textContent = '가로·세로는 1~' + max + ' 사이의 정수로 입력하세요.';
        return;
      }
      const dropped = MM.countDroppedByResize(map, w, h);
      if (dropped > 0 && !window.confirm('크기를 줄이면 ' + dropped + '개가 잘려서 사라져요. 계속할까요?')) return;
      const next = MM.resizeMap(map, w, h);
      MM.replaceWith(map, next);
      history.clear();
      updateUndoButtons();
      state.view = VM.fitView(map.width, map.height, state.cssW, state.cssH);
      scheduleSave();
      requestDraw();
      close();
    };
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') backdrop.querySelector('#resize-ok').click();
      if (e.key === 'Escape') close();
    });
  };

  PR.Blocks.loadImages(() => {
    renderPalette();
    requestDraw();
  });
  syncUi();
  updateUndoButtons();
  resizeCanvas();
  if (params.get('play') === '1') startPlay();
})();
