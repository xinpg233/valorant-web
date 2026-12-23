// 固定步长逻辑循环：update 以固定 dt（默认 1/60）调用，render 每帧调用。
// 暴露 fps 统计与步数统计，供测试与 window.__game 使用。
export function createLoop(update, render, { step = 1 / 60, maxSteps = 5 } = {}) {
  let last = performance.now();
  let acc = 0;
  let running = false;
  let rafId = 0;
  const stats = { fps: 0, updates: 0, frames: 0 };
  let fpsAcc = 0, fpsFrames = 0;
  let fpsLimit = 0, lastDraw = 0;

  function frame(now) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    // S16.13 帧率上限设置：到间隔前直接跳过本帧（不推进逻辑也不渲染）
    if (fpsLimit > 0 && now - lastDraw < 1000 / fpsLimit - 1.2) return;
    lastDraw = now;
    let dt = (now - last) / 1000;
    last = now;
    // rAF 时间戳可能略早于 start() 的 performance.now()，首帧出现负 dt 时归零，避免 acc 被负值卡住
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25; // 切后台回来别一次补太多
    acc += dt;
    let n = 0;
    while (acc >= step && n < maxSteps) {
      update(step);
      acc -= step;
      stats.updates++;
      n++;
    }
    if (n === maxSteps) acc = 0; // 追不上就丢弃积压
    render(acc / step, dt);

    stats.frames++;
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) {
      stats.fps = Math.round(fpsFrames / fpsAcc);
      fpsAcc = 0; fpsFrames = 0;
    }
  }

  return {
    start() { if (running) return; running = true; last = performance.now(); acc = 0; rafId = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(rafId); },
    setFpsLimit(v) { fpsLimit = Math.max(0, Number(v) || 0); },
    get fpsLimit() { return fpsLimit; },
    stats,
  };
}