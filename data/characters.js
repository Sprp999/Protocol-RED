// 캐릭터 정의. 새 캐릭터는 그림 시트를 assets/characters/<id>/ 에 넣고 여기에 항목을 추가한다.
// directions: 시트의 행 순서(위에서부터). 사용자 확인: 3번째 그림이 오른쪽(→ 키)용.
// anchor: 한 칸 그림 안에서 발바닥 가운데 위치(px). box: 발 밑 충돌 상자의 절반 크기(칸 단위). speed: 칸/초.
(function (root) {
  const PR = (root.PR = root.PR || {});
  PR.CHARACTER_DEFS = [
    {
      id: 'red',
      name: 'RED',
      cell: { w: 72, h: 88 },
      anchor: { x: 36, y: 86 },
      directions: ['down', 'left', 'right', 'up'],
      walk: { file: 'assets/characters/red/walk.png', cols: 8, rows: 4, frames: 8, fps: 10 },
      idle: { file: 'assets/characters/red/idle.png', cols: 8, rows: 4, frames: 8, fps: 6 },
      box: { hw: 0.28, hh: 0.16 },
      speed: 4,
    },
    {
      id: 'zero',
      name: '제로',
      cell: { w: 72, h: 88 },
      anchor: { x: 36, y: 86 },
      directions: ['down', 'left', 'right', 'up'],
      walk: { file: 'assets/characters/zero/walk.png', cols: 8, rows: 4, frames: 8, fps: 10 },
      idle: { file: 'assets/characters/zero/idle.png', cols: 8, rows: 4, frames: 8, fps: 6 },
      box: { hw: 0.28, hh: 0.16 },
      speed: 4,
    },
    {
      id: 'glitch',
      name: '글리치',
      cell: { w: 72, h: 100 }, // 다른 캐릭터(88)보다 키가 큼
      anchor: { x: 36, y: 98 },
      directions: ['down', 'left', 'right', 'up'],
      walk: { file: 'assets/characters/glitch/walk.png', cols: 8, rows: 4, frames: 8, fps: 10 },
      idle: { file: 'assets/characters/glitch/idle.png', cols: 8, rows: 4, frames: 8, fps: 6 },
      box: { hw: 0.28, hh: 0.16 },
      speed: 4,
    },
  ];
  if (typeof module !== 'undefined') module.exports = PR.CHARACTER_DEFS;
})(typeof globalThis !== 'undefined' ? globalThis : window);
