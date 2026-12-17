// All coordinates are in the original 320 × 256 or 236 × 104 design space.
const clockScenes = {
  luna: { description: '星光轻轻闪烁，月面随剩余时间渐暗。' },
  sound: { description: '微光掠过金属圆盘，点阵逐格记录剩余时间。' },
  koi: { description: '两尾锦鲤在水中游弋，池边的光环随时间收拢。' },
  calibre: { description: '摆轮往复振动，齿轮随节拍转动，刻度逐格熄灭。' },
  sail: { description: '帆船随波起伏，从左岸驶向右岸。' },
  sand: { description: '细砂随时间落下，休息时换成淡紫色。' },
  road: { draw: drawStoryScene, interactive: true, description: '计时中左右移动鼠标变道，最后一段冲向方格旗。' },
  munch: { draw: drawStoryScene, interactive: true, description: '毛球盯着鼠标，一口口吃掉代表剩余时间的糖豆。' },
  door: { draw: drawStoryScene, description: '猫在门边摆尾，门缝越窄，地上的光就越细。' },
  rail: { draw: drawStoryScene, description: '列车驶过山谷，车灯离对岸的信号灯越来越近。' },
  whale: { draw: drawStoryScene, description: '鲸摆动尾鳍浮向水面，在最后一段时间呼出白雾。' },
};

// Cache the fixed grain so twinkling stars don't repaint 8,400 specks per frame.
let moonGrain;
function drawClockScene(c, skin, dark, p, rest, small, t, a) {
  const tau = Math.PI * 2,
    pi = Math.PI;
  const w = small ? 236 : 320,
    h = small ? 104 : 256;
  let seed = 91;
  const ran = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const darkOr = (a, b) => (dark ? b : a);
  const ink = darkOr('#263446', '#f0f3fc');
  const gradient = (g, stops) => {
    stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
    return g;
  };
  const grad = (x, y, X, Y, ...stops) => gradient(c.createLinearGradient(x, y, X, Y), stops);
  const glow = (x, y, r, ...stops) => gradient(c.createRadialGradient(x, y, 0, x, y, r), stops);
  function backdrop(color) {
    // Cover the space above the miniature without stretching its first row.
    const transform = c.getTransform();
    const extra = transform.f / transform.d;
    c.fillStyle = color;
    c.fillRect(0, -extra, w, h + extra);
  }
  function box(x, y, a, b, col, rad = 0) {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, a, b, rad);
    c.fill();
  }
  function dot(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function arc(x, y, r, start, end, col, size) {
    c.strokeStyle = col;
    c.lineWidth = size;
    c.beginPath();
    c.arc(x, y, r, start, end);
    c.stroke();
  }
  function line(x, y, X, Y, col, size) {
    c.strokeStyle = col;
    c.lineWidth = size;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function rail(y, col, height = 2) {
    const l = small ? 17 : 27,
      r = w - l * 2;
    box(l, y, r, height, ink + '21', height / 2);
    if (p > 0) box(l, y, r * p, height, col, height / 2);
  }
  const { sin, cos, abs, pow } = Math;
  function oval(x, y, r, s, col, rot = 0) {
    c.beginPath();
    c.ellipse(x, y, r, s, rot, 0, tau);
    c.fillStyle = col;
    c.fill();
  }
  function fill(col) {
    c.fillStyle = col;
    c.fill();
  }
  function stroke(col, width) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  function trace(coords, col, border, size = 0.65) {
    c.beginPath();
    for (const pts of coords) {
      if (pts.length === 2) c.moveTo(...pts);
      else if (pts.length === 4) c.quadraticCurveTo(...pts);
      else c.bezierCurveTo(...pts);
    }
    if (col) fill(col);
    if (border) stroke(border, size);
  }
  function mark(x, y, r, col) {
    dot(x, y, r * 2, glow(x, y, r * 2, col, '#fff4d100'));
    line(x - r, y, x + r, y, col, 0.55);
    line(x, y - r * 1.5, x, y + r * 1.5, col, 0.55);
  }
  function finishBar(x, y, len, col = a) {
    box(x, y, len, 2.4, ink + '1d', 1.2);
    if (p > 0) box(x, y, len * p, 2.4, col, 1.2);
    dot(x + len * p, y + 1.2, 2.35, col);
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (skin === 'luna') {
    const x = small ? 30 : 75,
      y = small ? 28 : 103,
      r = small ? 13 : 38;
    const sky = darkOr(
      ['#ebe5f3', '#f9e8dc', '#f1bf92', '#a67b86'],
      ['#101630', '#242b52', '#65567a', '#dc9768'],
    );
    if (small) sky[3] = darkOr('#dcb99f', '#514767');
    backdrop(grad(0, 0, 0, h, ...sky));
    dot(x, y, r * 2.6, glow(x, y, r * 2.6, darkOr('#fffaec', '#ffd28640'), '#ffcc8300'));
    if (small) {
      const sparkle = 0.5 + 0.5 * sin(t * 1.7);
      mark(43, 14, 1.2 + sparkle, a);
      c.globalAlpha = 0.12 + sparkle * 0.24;
      dot(x, y, r * 1.7, glow(x, y, r * 1.7, '#fff6ce', '#fff6ce00'));
      c.globalAlpha = 1;
    } else {
      for (let k = 0; k < 225; k++) {
        const X = ran() * w,
          Y = ran() * 171;
        if (Y < 39 || (X > 134 && Y < 144)) continue;
        c.globalAlpha = (ran() * 0.8 + 0.2) * (0.75 + 0.25 * sin(t * 1.4 + k));
        dot(X, Y, 0.18 + ran() * 0.7, darkOr('#aa7346', '#fff5cd'));
      }
      c.globalAlpha = 1;
      for (const [X, Y, s] of [
        [113, 57, 3.7],
        [30, 116, 2.8],
        [273, 148, 3.5],
        [144, 142, 2.4],
      ]) {
        c.globalAlpha = 0.72 + 0.28 * sin(t * 1.7 + X);
        line(X - s, Y, X + s, Y, a, 0.65);
        line(X, Y - s * 1.3, X, Y + s * 1.3, a, 0.65);
        dot(X, Y, 1.1, a);
      }
      c.globalAlpha = 1;
      c.beginPath();
      c.ellipse(x, y, 65, 49, -0.53, 0, tau);
      c.lineWidth = 0.65;
      c.strokeStyle = darkOr('#b7794c77', '#ffc78077');
      c.stroke();
      const q = pi * 1.5 + p * tau;
      c.save();
      c.translate(x, y);
      c.rotate(-0.53);
      dot(65 * Math.cos(q), 49 * Math.sin(q), 3, a);
      c.restore();
    }
    dot(x, y, r, glow(x - r * 0.45, y - r * 0.46, r * 1.6, '#fffffa', '#f9dcad', '#d2a36d'));
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.clip();
    for (let i = 0; i < (small ? 170 : 1720); i++) {
      const X = ran() * 2 - 1,
        Y = ran() * 2 - 1;
      const f = Math.sin(X * 7) + Math.cos(Y * 13) + Math.sin((X + Y) * 6);
      dot(x + X * r, y + Y * r, (0.003 + ran() ** 3 * 0.088) * r, f > 0.55 ? '#81544220' : '#fffff644');
    }
    c.translate(x, y);
    c.beginPath();
    c.arc(0, 0, r + 0.5, pi * 0.5, pi * 1.5);
    const z = 1 - 2 * p;
    c.ellipse(0, 0, Math.abs(z) * r, r + 0.5, 0, -pi / 2, pi / 2, z < 0);
    c.fillStyle = darkOr('#6a576cbb', '#21243cf0');
    c.fill();
    c.restore();
    arc(x, y, r, 0, tau, '#fff6d8aa', 0.75);
    if (small) rail(51, a);
    else {
      for (let k = 0; k < 5; k++) {
        const rows = darkOr(
          ['#cea496', '#af8790', '#816377', '#53415c', '#29243f'],
          ['#8b6876', '#5b506e', '#393957', '#222948', '#10182e'],
        );
        c.beginPath();
        c.moveTo(-1, h);
        let n = 0;
        for (let t = -1; t <= w + 2; t += 1.4) {
          n = n * 0.9 + (ran() - 0.5) * 2.3;
          const u =
            150 +
            11 * k +
            Math.sin(t * 0.029 + 2 * k) * 7 +
            Math.cos(t * 0.064 + k) * 3 +
            Math.sin(t * 0.012 + 1.4 * k) * 9 +
            n;
          c.lineTo(t, u);
        }
        c.lineTo(w + 1, h);
        c.closePath();
        c.fillStyle = rows[k];
        c.fill();
      }
      if (!moonGrain) {
        moonGrain = new OffscreenCanvas(w * 2, h * 2);
        const grain = moonGrain.getContext('2d');
        grain.scale(2, 2);
        for (let i = 0; i < 8400; i++) {
          grain.fillStyle = ran() > 0.5 ? '#ffffff11' : '#00000011';
          grain.fillRect(ran() * w, ran() * h, 0.42 + ran() * 0.5, 0.6);
        }
      }
      c.drawImage(moonGrain, 0, 0, w, h);
    }
  }
  if (skin === 'sound') {
    backdrop(
      grad(0, 0, w, h, ...darkOr(['#eee2d1', '#fbf2e7', '#e1cdb5'], ['#30251f', '#45372d', '#211e1b'])),
    );
    const x = 72,
      y = 107,
      R = 54;
    if (!small) {
      dot(x, y + 4, R + 6, glow(x, y + 4, R + 6, '#26140969', '#34201258', '#38271900'));
      dot(x, y, R, grad(x - 35, y - 40, x + 50, y + 50, '#fffae8', '#b6946b', '#7a512d'));
      const metal = gradient(
        c.createConicGradient(p * 1.7 + 0.34 * sin(t * 0.48), x, y),
        darkOr(
          ['#c6a480', '#f7e6cf', '#af8760', '#ead2b6', '#c6a480'],
          ['#805b39', '#d8b890', '#644527', '#bb8758', '#805b39'],
        ),
      );
      dot(x, y, R - 1.6, metal);
      for (let i = 1; i <= 15; i++) {
        const r = i * 3.05,
          n = i * 6;
        for (let j = 0; j < n; j++) {
          const theta = (j / n) * tau + i * 0.057,
            X = x + r * Math.cos(theta),
            Y = y + r * Math.sin(theta);
          dot(X, Y + 0.55, 1.04, '#fff7e3aa');
          dot(X, Y, 0.96, darkOr('#4e3727', '#271d14'));
        }
      }
      dot(x, y, 9.1, metal);
      arc(x, y, 9, 0, tau, '#fff5', 0.8);
      arc(x, y, R - 4, 0, tau, '#3c271c3a', 1.8);
      arc(x, y, R - 4, -pi / 2, tau * p - pi / 2, rest ? '#305743' : '#654023', 2);
      dot(x + 50 * Math.sin(tau * p), y - 50 * Math.cos(tau * p), 3, '#fffae3');
    }
    if (small) {
      const shine = w * (0.5 + 0.64 * sin(t * 0.44));
      backdrop(grad(shine - 58, 0, shine + 58, 32, '#ffeac000', '#ffeac021', '#ffeac000'));
    }
    const n = small ? 40 : 26;
    for (let i = 0; i <= n; i++)
      dot(
        (small ? 19 : 150) + i * (small ? 4.94 : 5.05),
        small ? 52 : 152,
        small ? 1.27 : 1.45,
        i / n <= p ? a : ink + '30',
      );
  }
  if (skin === 'koi') {
    backdrop(
      grad(0, 0, w, h, ...darkOr(['#e4f7f2', '#f6fcf8', '#d1e9e2'], ['#15393b', '#0a272e', '#13333d'])),
    );
    const X = small ? 31 : 74,
      Y = small ? 28 : 109;
    c.save();
    c.translate(X, Y);
    if (small) c.scale(0.26, 0.26);
    const jade = darkOr('#378c82', '#6fdbc2');
    dot(
      0,
      0,
      83,
      glow(
        -4,
        -1,
        83,
        ...darkOr(['#6db6a982', '#a2d9cb88', '#a9dcca00'], ['#006c638f', '#327f7e44', '#12605600']),
      ),
    );
    for (let j = 0; j < 6; j++) {
      const q = (t * 0.18 + j * 0.317) % 1;
      c.globalAlpha = (1 - q) * 0.35;
      const x = 37 * cos(8 * j),
        y = 39 * sin(8 * j);
      arc(x, y, q * 34 + 1, 0, tau, '#eafffe', 0.9);
      arc(x, y, q * 34 + 4, 0, tau, jade, 0.35);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 26; i++) {
      const q = i * 2.4 + 0.04 * t,
        r = 41 + 20 * ran(),
        x = r * cos(q),
        y = r * sin(q);
      oval(x, y, ran() * 2 + 0.35, 0.7, i % 2 ? '#e5ad68' : '#fcfffa', q);
    }
    function fish(offset, red) {
      const q = offset + t * 0.52 + 0.08 * sin(t * 0.81 + offset),
        r = 31 + sin(t * 0.74 + offset) * 4;
      const wag = t * 4.1 + offset;
      c.save();
      c.translate(cos(q) * r, sin(q) * r);
      c.rotate(q + pi / 2 + 0.2 * sin(wag * 0.5));
      const skinColor = red ? '#e44821' : darkOr('#213e47', '#458c99');
      const stripe = red ? '#ff792d' : '#aac3b6';
      const spine = (x) => 0.0032 * x * x + Math.pow(Math.max(0, -x) * 0.037, 1.8) * 6 * sin(wag + x * 0.21);
      const fin = (col, x, y, u, v, r) => oval(x, y, u, v, col, r);
      oval(-1, 3, 23, 8, glow(0, 3, 24, '#052b3750', '#052b3700'));
      for (const flip of [-1, 1]) {
        c.save();
        c.scale(1, flip);
        const z = spine(-20) * flip,
          end = spine(-34) * flip;
        trace(
          [
            [-16, z],
            [-22, z + 6, -31, end + 10, -36, end + 8],
            [-30, end + 2, -29, end + 1, -18, z - 0.8],
          ],
          '#fffbeece',
          skinColor + '90',
        );
        for (let i = 1; i < 5; i++) line(-19, z, -30, end + 1.5 * i, skinColor + '50', 0.5);
        fin('#fff0cae0', 2, 8, 8, 3.3, -0.62 + sin(wag) * 0.14);
        for (let i = 0; i < 4; i++) line(6, 6, -4 + i, 10 + i * 0.6, skinColor + '77', 0.46);
        fin('#f5e5bfd9', -10, 5, 5, 2.3, -0.5);
        c.restore();
      }
      const widths = [1.2, 2, 2.7, 4, 5.4, 6.7, 7.4, 7.95, 8, 7.9, 7.3, 6.3, 4.5, 0];
      c.beginPath();
      for (const dir of [1, -1])
        for (let i = 0; i < widths.length; i++) {
          const n = dir === 1 ? i : widths.length - 1 - i,
            x = -20 + n * 3;
          c.lineTo(x, spine(x) + widths[n] * dir);
        }
      c.closePath();
      fill(grad(0, -8, 0, 8, '#c4bcad', '#fffdf3', '#fff8e8', '#c6c7b5'));
      c.save();
      c.clip();
      for (const [x, y, u, v, col] of [
        [11, -2, 7, 5.8, skinColor],
        [5, -5, 4, 4, skinColor],
        [1, 5, 5, 5, stripe],
        [-5, 1, 4.6, 5.4, skinColor],
        [-14, -1, 4.1, 2.5, stripe],
        [-16, 2, 3.7, 3, skinColor],
      ]) {
        oval(x, y + spine(x), u, v, col, x * 0.11);
      }
      for (let i = -4; i < 3; i++)
        for (let j = -2; j <= 2; j++) arc(i * 3.6 + (j % 2) * 1.8, 3.1 * j, 2, 1.88, 4.4, '#fffbdc99', 0.4);
      line(-9, 0, 6, -0.6, '#fffdf49a', 1.1);
      c.restore();
      for (const dir of [1, -1]) {
        dot(13, dir * 4.95, 1.55, '#e3b574');
        dot(13, dir * 4.95, 1.05, '#15211c');
        dot(13.4, dir * 4.75, 0.31, '#fff');
        trace(
          [
            [17, dir * 1],
            [21, dir * 1.2, 21, dir * 4],
          ],
          null,
          '#906139a0',
          0.45,
        );
      }
      c.restore();
    }
    fish(0.37, true);
    fish(pi + 0.43, false);
    for (const [x, y, r] of [
      [-43, -34, 14],
      [-27, -45, 9],
      [40, 35, 10],
      [47, 23, 6],
    ]) {
      const q = 0.35 * sin(t * 0.55 + x) + y;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, r, q, q + 5.94);
      c.closePath();
      fill(grad(x - r, y - r, x + r, y + r, ...darkOr(['#94cbaa', '#408371'], ['#7eb797', '#205852'])));
      for (let i = 0; i < 8; i++)
        line(x, y, x + cos(q + i * 0.75) * r * 0.85, y + sin(q + i * 0.75) * r * 0.85, '#fcffe546', 0.5);
      dot(x - 2, y - 1, 1.2, '#eefff8c7');
    }
    const theta = pi * 1.5;
    arc(0, 0, 59.5, 0, tau, jade + '40', 1);
    arc(0, 0, 59.5, theta, theta + tau * p, a, 1.4);
    dot(59.5 * sin(tau * p), -59.5 * cos(tau * p), 2.7, a);
    c.restore();
    if (small) rail(51, a);
    else finishBar(165, 156, 119);
  }
  if (skin === 'calibre') {
    backdrop(
      grad(0, 0, w, h, ...darkOr(['#e7e5df', '#fcf9f3', '#e6ded2'], ['#181a1f', '#242529', '#101115'])),
    );
    const x = small ? 31 : 76,
      y = small ? 28 : 108;
    c.save();
    c.translate(x, y);
    if (small) c.scale(0.26, 0.26);
    const steel = gradient(c.createConicGradient(-0.98, 0, 0), [
      '#686d73',
      '#fbf6e9',
      '#535966',
      '#e7ecf4',
      '#4a4642',
      '#d1c5b7',
      '#686d73',
    ]);
    const brass = grad(-30, -38, 42, 37, '#f9db99', '#90562c', '#fff0bc', '#bf8d4e', '#78471e');
    const jewel = (x, y, r) => {
      dot(x, y, r, '#1a1212');
      dot(x, y, r * 0.81, glow(x - r * 0.22, y - r * 0.36, r, '#ffc7dc', '#b21d46', '#430923'));
    };
    dot(0, 2, 63, glow(0, 3, 63, '#20181750', '#0a0c1388', '#12172100'));
    dot(0, 0, 59, steel);
    dot(0, 0, 55.4, '#18191d');
    arc(0, 0, 54.2, 0, tau, '#d2be9d', 0.5);
    c.save();
    c.beginPath();
    c.arc(0, 0, 52.3, 0, tau);
    c.clip();
    dot(0, 0, 52.3, grad(0, -51, 22, 56, '#443f3b', '#171c21', '#726253'));
    const gear = (x, y, r, n, spin) => {
      c.save();
      c.translate(x, y);
      c.rotate(spin);
      const m = gradient(c.createConicGradient(-spin, 0, 0), [
        '#e7b270',
        '#936334',
        '#ffecaf',
        '#986328',
        '#e7b270',
      ]);
      for (let j = 0; j < n; j++) {
        c.rotate(tau / n);
        box(-1, -r - 1.8, 2, 3.9, m, 0.45);
      }
      arc(0, 0, r - 1.3, 0, tau, m, 3.4);
      arc(0, 0, r - 2.7, 0, tau, '#ffecbb', 0.45);
      for (let j = 0; j < 6; j++) {
        c.rotate(tau / 6);
        line(0, 0, r - 3, 0, m, 2.5);
      }
      dot(0, 0, 5.7, m);
      jewel(0, 0, 2.95);
      c.restore();
    };
    gear(17, -22, 23, 36, t * 0.31);
    gear(-20, -9, 15.6, 24, -t * 0.465 + 0.03);
    gear(37, 14, 17, 27, -t * 0.413 + 0.07);
    gear(-38, 23, 20, 31, t * 0.36);
    gear(17, 39, 14, 22, t * 0.507);
    const axle = t * 0.24,
      beat = 0.84 * sin(t * 5.8);
    c.translate(-3, 7);
    c.rotate(axle);
    c.beginPath();
    for (let i = 0; i <= 160; i++) {
      const q = (i / 160) * (tau * 5.4 + beat),
        r = 4 + (20 * i) / 160;
      c.lineTo(r * cos(q), r * sin(q));
    }
    stroke('#88b4d5', 0.85);
    c.save();
    c.rotate(beat);
    arc(0, 0, 26, 0, tau, brass, 4);
    arc(0, 0, 27.9, 0, tau, '#fbe4b1', 0.75);
    for (let i = 0; i < 12; i++) {
      c.rotate(pi / 6);
      if (i % 4 === 0) line(0, 0, 25, 0, brass, 2.9);
      dot(26, 0, 1.2, i % 3 ? '#492d19' : '#ffe3a4');
    }
    c.restore();
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      trace(
        [
          [-2, -4],
          [12, -2, 21, -6, 46, -14],
          [49, -7, 43, -1],
          [29, 0, 19, 4, 0, 5],
        ],
        steel,
        '#fffbeb95',
        0.7,
      );
      dot(39, -6.8, 3.9, '#373941');
      line(37, -9, 41, -4.6, '#adafa7', 0.8);
      c.restore();
    }
    dot(0, 0, 8.3, brass);
    jewel(0, 0, 5.4);
    c.restore();
    for (let i = 0; i < 60; i++) {
      const q = (tau * i) / 60;
      line(
        50 * sin(q),
        -50 * cos(q),
        (i % 5 ? 51.6 : 53) * sin(q),
        -(i % 5 ? 51.6 : 53) * cos(q),
        i / 60 < p ? '#ffe9bb' : '#ffffff6b',
        i % 5 ? 0.7 : 1.55,
      );
    }
    arc(0, 0, 56.6, -pi / 2, tau * p - pi / 2, '#ffc175', 1.55);
    c.restore();
    if (small) rail(51, a);
    else
      for (let i = 0; i <= 30; i++)
        line(165 + i * 3.93, 157, 165 + i * 3.93, 157 - (i % 5 ? 4 : 8), i / 30 <= p ? a : ink + '35', 1.2);
  }
  if (skin === 'sail') {
    const y = small ? 55 : 151,
      x = 22 + (1 - p) * (w - 44),
      size = small ? 0.36 : 1;
    backdrop(
      grad(0, 0, 0, small ? y + 18 : y, ...darkOr(['#d3e4eb', '#f9f1de', '#f5c28e'], ['#0e203c', '#294b67', '#b88a79'])),
    );
    const sx = w * (0.8 - 0.06 * (1 - p)),
      sy = y - 22 * size;
    dot(sx, sy, 57 * size, glow(sx, sy, 57 * size, '#ffdf99a0', '#ffedb000'));
    dot(sx, sy, 14 * size, darkOr('#fff8d9', '#ffdda6'));
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      c.moveTo(0, y);
      for (let i = 0; i <= w; i += 1) {
        const u = i / w;
        const level =
          0.58 +
          0.28 * sin(i * 0.036 + j * 1.1) +
          0.12 * cos(i * 0.136 + j * 2) +
          0.14 * sin(i * 0.087 + j * 0.73) +
          0.06 * ran();
        const edge = 1 - Math.pow(sin(u * pi), 1.7) * 0.74;
        c.lineTo(i, y - (58 - j * 11) * size * edge * level * (small ? 0.65 : 1));
      }
      c.lineTo(w, y);
      fill(darkOr(['#d3ac91a0', '#79969db8', '#3e6375cc'], ['#836e73c0', '#3b4d66d0', '#153249dd'])[j]);
    }
    box(
      0,
      y,
      w,
      h - y,
      grad(
        0,
        y,
        0,
        h,
        ...darkOr(['#96abb0', '#376982', '#1b415c', '#113149'], ['#526478', '#1b354e', '#102137', '#0c1728']),
      ),
    );
    for (let i = 0; i < (small ? 110 : 480); i++) {
      const v = ran() ** 1.6 * (h - y),
        X = ran() * (w + 28) + sin(i + t * 0.94) * 5 - 14;
      const width = ran() * 12 + 2;
      const ref = abs(X - sx + 6) < (16 + v * 0.31) * size;
      c.globalAlpha = (0.16 + 0.16 * (1 + sin(t * 1.87 + i * 0.89))) * (1 - v / (h - y));
      line(X, y + v, X + width, y + v + 0.23, ref ? '#ffdfab' : '#d1eef0', ref ? 1.45 : 0.55);
    }
    c.globalAlpha = 1;
    if (!small) {
      for (let j = 0; j < 3; j++) {
        const bx = ((t * 5 + 33 + j * 17) % 390) - 14,
          by = 121 - 3 * sin(j * 1.3) + 2 * cos(t * 0.87 + j),
          dy = 2.5 * sin(t * 4 + j);
        trace(
          [
            [bx - 6, by + dy],
            [bx - 2, by - 1, bx, by + 1],
            [bx + 2, by - 1, bx + 6, by + dy],
          ],
          null,
          darkOr('#435764', '#f1dbc6'),
          0.95,
        );
      }
    }
    const bob = sin(t * 1.85) * 0.96;
    c.save();
    c.translate(x, y + 10 * size);
    c.scale(size, size);
    for (let i = 0; i < 8; i++) {
      const dx = -(i * 7 + ((t * 7) % 7));
      line(dx - 10, i * 1.2 + sin(i + t), dx + 5, i * 1.2, '#ffedd357', 0.8);
    }
    c.translate(0, bob);
    c.rotate(0.043 * sin(t * 1.85 + 0.4));
    line(-2, -33, -2, 0, '#704c3d', 1.3);
    const flare = sin(t * 1.7) * 1.5;
    trace(
      [
        [-4, -32],
        [-6 + flare, -20, -16, -12, -16, -5],
        [-8, -6, -4, -4],
        [-3, -20, -4, -32],
      ],
      grad(-15, -22, -2, -11, '#e9b378', '#fffae0', '#f4d999'),
      '#fff8da',
    );
    trace(
      [
        [0.2, -30],
        [3, -20, 12 + flare, -11, 13, -6],
        [6, -5, 0, -4],
        [1, -15, 0.2, -30],
      ],
      grad(0, -12, 13, -12, '#fcf4d5', '#eea960', '#df7639'),
      '#ffe5b8',
    );
    trace(
      [
        [-18, -2],
        [-3, -1, 18, -4],
        [14, 2, 9, 2],
        [0, 3, -13, 2],
        [-16, 1, -18, -2],
      ],
      '#402c2a',
    );
    line(-16, -2, 17, -4, '#ffebca', 1);
    c.restore();
    if (!small) {
      line(22, 180, w - 22, 180, '#ffffff40', 0.9);
      line(x, 180, w - 22, 180, '#ffe1a7', 1.5);
      dot(x, 180, 2.1, '#fff0bf');
    } else {
      line(17, 56, 219, 56, '#fff9', 0.6);
      line(x, 56, 219, 56, '#fff0bf', 1.2);
    }
  }
  if (skin === 'sand') {
    backdrop(
      grad(0, 0, w, h, ...darkOr(['#fff8f0', '#f7e8df', '#efd1bd'], ['#2e2027', '#201923', '#49262a'])),
    );
    const X = small ? 31 : 243,
      Y = small ? 28 : 111;
    c.save();
    c.translate(X, Y);
    if (small) c.scale(0.255, 0.255);
    dot(0, 0, 88, glow(0, 0, 88, darkOr('#fffaf4', '#86462d70'), '#ffe9cc00'));
    oval(0, 64, 47, 4.8, grad(-48, 0, 48, 0, '#38231d00', '#391b2060', '#3e1d1000'));
    const glass = new Path2D(
      'M-26 -60 Q-38 -60 -38 -47 C-38 -16 -3 -14 -3 0 C-3 14 -38 16 -38 47 Q-38 60 -26 60 L26 60 Q38 60 38 47 C38 16 3 14 3 0 C3 -14 38 -16 38 -47 Q38 -60 26 -60Z',
    );
    const edge = darkOr('#8f696284', '#ffe1ce95');
    c.save();
    c.clip(glass);
    box(
      -40,
      -62,
      80,
      124,
      grad(
        -38,
        0,
        38,
        0,
        '#77382259',
        '#fffcf1a8',
        '#ffffff19',
        '#ffffff05',
        '#ffffff22',
        '#9f684931',
        '#ffffffe0',
      ),
    );
    const top = -6 - 42 * pow(p, 0.61),
      base = 59 - 37 * pow(1 - p, 0.69),
      hill = (1 - p) * 8;
    const sand = grad(
      -34,
      0,
      34,
      0,
      ...(rest
        ? ['#805099', '#f7ceff', '#b584ce', '#8f559f']
        : ['#ac4e2f', '#ed9a65', '#ffd599', '#d07240', '#a04021']),
    );
    if (p > 0) {
      c.beginPath();
      c.moveTo(-43, top);
      c.bezierCurveTo(-16, top, -9, top + 1, 0, top + 4);
      c.bezierCurveTo(9, top + 1, 16, top, 43, top);
      c.lineTo(43, 0);
      c.lineTo(-43, 0);
      fill(sand);
    }
    if (p < 1) {
      c.beginPath();
      c.moveTo(-42, base + 1);
      c.quadraticCurveTo(-13, base, -1, base - hill);
      c.quadraticCurveTo(14, base, 42, base + 1);
      c.lineTo(42, 62);
      c.lineTo(-42, 62);
      fill(sand);
    }
    for (let i = 0; i < (small ? 140 : 1250); i++) {
      const x = (ran() - 0.5) * 74,
        y = ran() * 120 - 60;
      if (
        (p > 0 && y < 0 && y > top + 4 * Math.exp(-abs(x) * 0.13)) ||
        (p < 1 && y > base + 1 - hill * Math.exp(-abs(x) * 0.08))
      ) {
        dot(x, y, 0.35 + ran() * 0.61, i % 3 ? '#fff4c987' : '#67301d77');
      }
    }
    if (p > 0) {
      const span = base - hill;
      for (let j = 0; j < 27; j++) {
        const f = (t * 1.87 + j / 27) % 1;
        dot(
          (ran() - 0.5) * (0.7 + 1.65 * f),
          -1 + span * f * f,
          0.42 + ran() * 0.46,
          rest ? '#cd87ee' : j % 3 ? '#dc8641' : '#fff2c8',
        );
      }
      for (let j = 0; j < 9; j++) {
        const f = (j * 0.35 + t * 1.7) % 1;
        dot(
          (j % 2 ? -1 : 1) * f * 11,
          span + hill * f * 0.21 - 16 * f * (1 - f),
          0.72,
          rest ? '#d8a4ff' : '#eb9d52',
        );
      }
    }
    c.restore();
    c.strokeStyle = edge;
    c.lineWidth = 1.1;
    c.stroke(glass);
    for (let sign of [-1, 1]) {
      c.save();
      c.scale(sign, 1);
      trace(
        [
          [-30, -55],
          [-40, -37, -24, -23, -13, -14],
        ],
        null,
        '#ffffffc7',
        1.9,
      );
      trace(
        [
          [-5, 8],
          [-21, 22, -36, 31, -34, 50],
        ],
        null,
        '#ffffffbc',
        1.7,
      );
      trace(
        [
          [-23, 22],
          [-28, 26, -30, 30, -32, 36],
        ],
        null,
        edge,
        0.7,
      );
      c.restore();
    }
    for (let y of [-59, 59]) {
      oval(
        0,
        y,
        31.5,
        3.75,
        grad(-31, y, 31, y, '#895b4d88', '#fff6e6d6', '#aa644782', '#fffbdfc0', '#8557457a'),
      );
      oval(0, y, 26.6, 2.25, '#5d362b40');
      line(-23, y - 2, 13, y - 2, '#fff8ecba', 1);
    }
    mark(26, -55, 2 + 0.6 * sin(t * 1.67), '#fffdf1');
    c.restore();
    if (small) rail(51, a);
    else finishBar(39, 155, 132);
  }
}
