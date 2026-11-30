(function (root) {
  const PR = (root.PR = root.PR || {});
  const EPS = 1e-9;
  const SUBSTEP = 0.02; // 움직일 때 이 간격(칸)마다 막혔는지 확인한다

  // 칸마다 걸을 수 있는지(1)/없는지(0). 바닥·바닥꾸미기가 있는 칸만 걸을 수 있고,
  // 막히는(solid) 블록이 하나라도 덮고 있으면 못 간다. 블록 정보가 없으면 층 규칙(벽·벽꾸미기·물건은 막힘)을 따른다.
  function buildWalkGrid(map, blockOf) {
    const MM = root.PR.MapModel;
    const w = map.width, h = map.height;
    const cells = new Uint8Array(w * h);
    const mark = (p, value) => {
      for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) cells[y * w + x] = value;
    };
    for (const layer of ['floor', 'floordeco']) for (const p of map.layers[layer]) mark(p, 1);
    for (const layer of MM.LAYERS) {
      for (const p of map.layers[layer]) {
        const def = blockOf(p.b);
        const solid = def ? !!def.solid : MM.LAYER_SOLID[layer];
        if (solid) mark(p, 0);
      }
    }
    return { w, h, cells };
  }

  function isWalkableCell(grid, x, y) {
    return x >= 0 && y >= 0 && x < grid.w && y < grid.h && grid.cells[y * grid.w + x] === 1;
  }

  // 중심 (cx, cy), 반폭 hw·반높이 hh 인 발 상자가 걸치는 칸이 모두 걸을 수 있는지
  function isBoxWalkable(grid, cx, cy, hw, hh) {
    const x0 = Math.floor(cx - hw), x1 = Math.floor(cx + hw - EPS);
    const y0 = Math.floor(cy - hh), y1 = Math.floor(cy + hh - EPS);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!isWalkableCell(grid, x, y)) return false;
    return true;
  }

  function slide(grid, pos, dx, dy, box) {
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return { x: pos.x, y: pos.y };
    const n = Math.ceil(dist / SUBSTEP);
    const sx = dx / n, sy = dy / n;
    let x = pos.x, y = pos.y;
    for (let i = 0; i < n; i++) {
      if (!isBoxWalkable(grid, x + sx, y + sy, box.hw, box.hh)) break;
      x += sx;
      y += sy;
    }
    return { x, y };
  }

  // 가로로 먼저, 세로로 다음에 움직인다. 막히면 그 방향만 멈추므로 벽을 따라 미끄러진다.
  function moveStep(grid, pos, dx, dy, box) {
    const a = slide(grid, pos, dx, 0, box);
    return slide(grid, a, 0, dy, box);
  }

  // 시작 위치(칸 가운데). 시작점이 걸을 수 있는 칸이면 거기서, 아니면 가장 가까운 걸을 수 있는 칸에서,
  // 시작점이 없으면 처음 걸을 수 있는 칸에서 시작한다. 걸을 수 있는 칸이 하나도 없으면 null.
  function findSpawn(grid, start) {
    if (start && isWalkableCell(grid, start.x, start.y)) return { x: start.x + 0.5, y: start.y + 0.5, fallback: false };
    if (start) {
      for (let d = 1; d <= grid.w + grid.h; d++) {
        for (let dy = -d; dy <= d; dy++) {
          const rest = d - Math.abs(dy);
          for (const dx of rest === 0 ? [0] : [-rest, rest]) {
            if (isWalkableCell(grid, start.x + dx, start.y + dy)) {
              return { x: start.x + dx + 0.5, y: start.y + dy + 0.5, fallback: true };
            }
          }
        }
      }
      return null;
    }
    for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) if (isWalkableCell(grid, x, y)) return { x: x + 0.5, y: y + 0.5, fallback: true };
    return null;
  }

  // 누른 키 → 이동 방향(길이 1). 반대 키를 같이 누르면 서로 지운다.
  function inputVector(input) {
    const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(x, y);
    return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  // 보는 방향: 누르고 있던 방향이 계속 눌려 있으면 그대로, 새로 누른 방향이 있으면 그쪽, 아무것도 없으면 마지막 방향
  function pickDirection(prev, input) {
    if (input[prev]) return prev;
    for (const d of ['left', 'right', 'up', 'down']) if (input[d]) return d;
    return prev;
  }

  PR.Walk = { buildWalkGrid, isWalkableCell, isBoxWalkable, moveStep, findSpawn, inputVector, pickDirection };
  if (typeof module !== 'undefined') module.exports = PR.Walk;
})(typeof globalThis !== 'undefined' ? globalThis : window);
