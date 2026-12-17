// Render only the visible clock, or a still sample in the appearance settings.
function createClockArtwork() {
  const sceneFrame = document.getElementById('scene-frame');
  const sceneCanvas = document.getElementById('scene-art');
  const sampleCanvas = document.getElementById('scene-sample-art');
  const description = document.getElementById('scene-description');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state;
  let mode;
  let dark;
  let panel;
  let frame = 0;
  let sampledAt = 0;
  let paintedAt = 0;
  let lastPaint = '';
  let aim = 0, gaze = 0, targetX = 0, targetY = 0;
  let lastMotion = 0;

  document.addEventListener('pointermove', event => {
    if (mode === 'settings' || !clockScenes[state?.theme]?.interactive) return;
    targetX = 2 * event.clientX / innerWidth - 1;
    targetY = 2 * event.clientY / innerHeight - 1;
  });
  document.addEventListener('pointerleave', () => { targetX = targetY = 0; });

  function paint(now) {
    const preview = mode === 'settings';
    const small = mode === 'compact';
    const canvas = preview ? sampleCanvas : sceneCanvas;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    const elapsed = state.status === 'running' && !reduced.matches ? Math.max(0, now - sampledAt) : 0;
    const left = Math.max(0, state.remaining - elapsed);
    const remaining = preview ? 1122 / 1800 : left / state.duration;
    const seconds = reduced.matches || preview ? 0 : (state.duration - left) / 1000;
    const key = [state.theme, dark, state.phase, mode, pixelWidth, pixelHeight, remaining, seconds].join('/');
    if (lastPaint === key) return;
    lastPaint = key;
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const context = canvas.getContext('2d');
    if (!context) return;

    // Match the fixed top inset of the compact readout.
    // Below a full clock, extend the artwork behind any reminder.
    const offset = small ? Math.round((height - sceneFrame.clientHeight) * scale) : 0;
    const faceHeight = !small && !preview && height > 252 ? Math.round(248 * scale) : pixelHeight - offset;
    context.save();
    context.setTransform(pixelWidth / (small ? 236 : 320), 0, 0, faceHeight / (small ? 104 : 256), 0, offset);
    const scene = clockScenes[state.theme];
    if (scene.draw) {
      if (scene.interactive && !preview && !reduced.matches && state.status === 'running') {
        const blend = 1 - Math.exp(-Math.min(80, now - lastMotion) * .006);
        aim += (targetX - aim) * blend;
        gaze += (targetY - gaze) * blend;
        lastMotion = now;
      }
      // The timer advances at zero. Show the final pose during the last second.
      scene.draw(context, state.theme, dark, remaining, small, seconds,
        preview ? 0 : aim, preview ? 0 : gaze, !preview && left <= 1000);
    } else {
      drawClockScene(context, state.theme, dark, remaining, state.phase !== 'focus',
        small, seconds, getComputedStyle(canvas).color);
    }
    context.restore();
    if (!small && faceHeight < pixelHeight) {
      context.drawImage(canvas, 0, faceHeight - 1, pixelWidth, 1,
        0, faceHeight, pixelWidth, pixelHeight - faceHeight);
    }
  }

  function refresh(now = performance.now()) {
    frame = 0;
    if (!state || document.hidden || (mode === 'settings' && panel !== 'app')) return;
    const fps = state.theme === 'luna' || state.theme === 'sound' ? 12 : 24;
    if (now - paintedAt >= 1000 / fps) {
      paint(now);
      paintedAt = now;
    }
    if (mode !== 'settings' && state.status === 'running' && !reduced.matches) {
      frame = requestAnimationFrame(refresh);
    }
  }

  function invalidate() {
    cancelAnimationFrame(frame);
    paintedAt = -Infinity;
    refresh();
  }

  const resize = new ResizeObserver(invalidate);
  resize.observe(sceneCanvas);
  resize.observe(sampleCanvas);
  document.addEventListener('visibilitychange', invalidate);
  reduced.addEventListener('change', invalidate);

  return {
    update(next, currentPanel, view, appearance) {
      if (state?.theme !== next.theme || state?.sequence !== next.sequence || next.status === 'ready' || reduced.matches) {
        aim = gaze = targetX = targetY = 0;
      }
      if (state?.theme !== next.theme) description.textContent = clockScenes[next.theme].description;
      if (mode !== view) sceneFrame.hidden = view === 'settings';
      if (state !== next) sampledAt = performance.now();
      state = next;
      panel = currentPanel;
      mode = view;
      dark = appearance === 'dark';
      invalidate();
    },
  };
}
