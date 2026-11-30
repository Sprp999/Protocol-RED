(function (root) {
  const PR = (root.PR = root.PR || {});
  const TILE = 64;
  // 테스트 플레이 화면 배율: 값이 클수록 캐릭터가 크고 가깝게 보인다
  const ZOOM_STEPS = [1, 1.5, 2, 3];
  const DEFAULT_ZOOM = 1.5;

  // 단계에 딱 맞지 않거나 엉뚱한 값이면 가장 가까운 단계(없으면 기본값)로 맞춘다
  function nearestZoom(z) {
    const n = Number(z);
    if (!Number.isFinite(n)) return DEFAULT_ZOOM;
    return ZOOM_STEPS.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), ZOOM_STEPS[0]);
  }
  // dir: +1 가깝게, -1 멀게. 처음과 끝 단계에서는 더 안 간다.
  function stepZoom(current, dir) {
    const i = ZOOM_STEPS.indexOf(nearestZoom(current));
    return ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, i + dir))];
  }

  const MAX_DT = 50; // ms. 탭이 멈췄다 돌아와도 한 번에 이만큼만 움직인다(벽을 뚫지 않게)

  // 맵을 걸어 다닐 수 있게 하는 상태. 걸을 수 있는 바닥이 하나도 없으면 null.
  function create({ map, def, blockOf }) {
    const W = root.PR.Walk;
    const C = root.PR.Character;
    const grid = W.buildWalkGrid(map, blockOf);
    const spawn = W.findSpawn(grid, map.start);
    if (!spawn) return null;
    const play = {
      def,
      spawn,
      x: spawn.x,
      y: spawn.y,
      dir: 'down',
      anim: 'idle',
      animTime: 0,
      update(dtMs, input) {
        const dt = Math.min(dtMs, MAX_DT);
        const v = W.inputVector(input);
        const before = { x: play.x, y: play.y };
        const next = W.moveStep(grid, before, v.x * def.speed * (dt / 1000), v.y * def.speed * (dt / 1000), def.box);
        play.x = next.x;
        play.y = next.y;
        play.dir = W.pickDirection(play.dir, input);
        const anim = Math.hypot(next.x - before.x, next.y - before.y) > 1e-6 ? 'walk' : 'idle';
        if (anim !== play.anim) {
          play.anim = anim;
          play.animTime = 0; // 바뀔 때마다 0프레임부터
        } else {
          play.animTime += dt;
        }
      },
      frame() {
        const a = def[play.anim];
        return C.frameIndex(play.animTime, a.fps, a.frames);
      },
      cell() {
        return { x: Math.floor(play.x), y: Math.floor(play.y) };
      },
      // 발바닥 위치(칸 단위): 발 상자의 아래쪽 가운데
      foot() {
        return { x: play.x, y: play.y + def.box.hh };
      },
      // 캐릭터가 화면 가운데에 오는 보기
      camera(viewW, viewH, scale) {
        return { scale, x: viewW / 2 - play.x * TILE * scale, y: viewH / 2 - play.y * TILE * scale };
      },
    };
    return play;
  }

  PR.Play = { create, MAX_DT, ZOOM_STEPS, DEFAULT_ZOOM, nearestZoom, stepZoom };
  if (typeof module !== 'undefined') module.exports = PR.Play;
})(typeof globalThis !== 'undefined' ? globalThis : window);
