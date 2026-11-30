(function (root) {
  const PR = (root.PR = root.PR || {});

  const defs = () => root.PR.CHARACTER_DEFS || [];
  const get = (id) => defs().find((c) => c.id === id) || null;

  // 시간(ms)과 초당 프레임으로 지금 보일 프레임 번호. 한 바퀴 돌면 처음으로 돌아간다.
  function frameIndex(timeMs, fps, frames) {
    return Math.floor((Math.max(0, timeMs) * fps) / 1000) % frames;
  }

  // 시트에서 잘라낼 네모: 방향은 행, 프레임은 열
  function sourceRect(def, animName, dir, frame) {
    const anim = (animName === 'walk' || animName === 'idle') && def[animName];
    if (!anim) throw new Error('알 수 없는 애니메이션: ' + animName);
    const row = def.directions.indexOf(dir);
    if (row < 0) throw new Error('알 수 없는 방향: ' + dir);
    const col = ((frame % anim.frames) + anim.frames) % anim.frames;
    return { sx: col * def.cell.w, sy: row * def.cell.h, sw: def.cell.w, sh: def.cell.h };
  }

  // 걷기·가만히 있기 시트 그림을 불러온다. 불러올 때마다 onChange 가 불린다.
  function loadImages(def, onChange) {
    const out = { walk: null, idle: null };
    for (const name of ['walk', 'idle']) {
      const img = new Image();
      img.onload = () => {
        out[name] = img;
        if (onChange) onChange();
      };
      img.src = def[name].file;
    }
    return out;
  }

  PR.Character = { get, frameIndex, sourceRect, loadImages };
  if (typeof module !== 'undefined') module.exports = PR.Character;
})(typeof globalThis !== 'undefined' ? globalThis : window);
