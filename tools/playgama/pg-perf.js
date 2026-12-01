// Medicao de desempenho para a telemetria da Playgama (evento canonico "performance_sample").
// So mede durante a partida (entre start e stop) e fora de pausa; envia um resumo a cada ~30 s.
// Uso: window.__pgPerf.start(), .stop(), .pause(bool). Envia por bridge.analytics.send.
(function () {
  const WINDOW_MS = 30000;
  const GAP_MS = 2000; // intervalo maior que isso e aba em segundo plano, nao quadro travado
  const TARGET_FPS = 60;
  let running = false;
  let paused = false;
  let frames = [];
  let windowStart = 0;
  let activeMs = 0;
  let last = 0;
  let raf = 0;

  const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
  const round = (n) => Math.round(n * 10) / 10;

  const flush = (now) => {
    if (frames.length >= 10 && typeof bridge !== 'undefined') {
      const sorted = [...frames].sort((a, b) => a - b);
      const fps = frames.map((ms) => 1000 / ms).sort((a, b) => a - b);
      const over = (ms) => frames.filter((f) => f > ms).length;
      try {
        bridge.analytics.send('performance_sample', {
          target_fps: TARGET_FPS,
          window_ms: Math.round(now - windowStart),
          active_ms: Math.round(activeMs),
          frame_count: frames.length,
          fps_avg: round(1000 * frames.length / activeMs),
          fps_p10: round(pct(fps, 0.1)),
          frame_time_p50_ms: round(pct(sorted, 0.5)),
          frame_time_p95_ms: round(pct(sorted, 0.95)),
          frame_time_p99_ms: round(pct(sorted, 0.99)),
          frame_time_max_ms: round(sorted[sorted.length - 1]),
          frames_over_50ms: over(50),
          frames_over_100ms: over(100),
          frames_over_250ms: over(250),
          frames_over_500ms: over(500),
          frames_over_1000ms: over(1000),
        });
      } catch (e) { console.warn('[pg-perf] send', e); }
    }
    frames = [];
    activeMs = 0;
    windowStart = now;
  };

  const tick = (now) => {
    if (!running) return;
    const dt = now - last;
    last = now;
    if (!paused && dt > 0 && dt < GAP_MS) {
      frames.push(dt);
      activeMs += dt;
    }
    if (now - windowStart >= WINDOW_MS) flush(now);
    raf = requestAnimationFrame(tick);
  };

  window.__pgPerf = {
    start() {
      if (running) return;
      running = true;
      last = windowStart = performance.now();
      frames = [];
      activeMs = 0;
      raf = requestAnimationFrame(tick);
    },
    stop() {
      if (!running) return;
      running = false;
      cancelAnimationFrame(raf);
      flush(performance.now());
    },
    pause(v) { paused = Boolean(v); last = performance.now(); },
  };
})();
