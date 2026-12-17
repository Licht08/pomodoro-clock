// Scene coordinates match the two clock sizes. p is the fraction still on the clock.
function createPaperTexture() {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 180;
  {
    const ctx = paper.getContext('2d'),
      data = ctx.createImageData(180, 180);
    let n = 875;
    for (let i = 0; i < data.data.length; i += 4) {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = n > 2147483648 ? 255 : 0;
      data.data[i + 3] = (n >>> 24) % 13;
    }
    ctx.putImageData(data, 0, 0);
  }

  return paper;
}
let storyPaper, storyFur;

function drawStoryScene(c, skin, dark, p, small, t, aim, gaze, finishing) {
  const { PI, sin, cos, abs, sqrt, pow, min, max } = Math,
    tau = PI * 2,
    clamp = (x) => min(1, max(0, x));
  const w = small ? 236 : 320,
    h = small ? 104 : 256,
    day = (a, b) => (dark ? b : a);
  function grad(g, stops) {
    stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
    return g;
  }
  const linear = (x, y, u, v, ...s) => grad(c.createLinearGradient(x, y, u, v), s),
    radial = (x, y, r, ...s) => grad(c.createRadialGradient(x, y, 0, x, y, r), s);
  function rect(x, y, a, b, f, r = 0) {
    c.fillStyle = f;
    if (!r) c.fillRect(x, y, a, b);
    else {
      c.beginPath();
      c.roundRect(x, y, a, b, r);
      c.fill();
    }
  }
  function fill(f) {
    c.fillStyle = f;
    c.fill();
  }
  function oval(x, y, a, b, f, rot = 0) {
    c.beginPath();
    c.ellipse(x, y, a, b, rot, 0, tau);
    fill(f);
  }
  function dot(x, y, r, f) {
    oval(x, y, r, r, f);
  }
  function stroke(f, width) {
    c.lineWidth = width;
    c.strokeStyle = f;
    c.stroke();
  }
  function line(x, y, u, v, f, a) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    stroke(f, a);
  }
  function glow(x, y, r, color) {
    rect(
      x - r,
      y - r,
      2 * r,
      2 * r,
      radial(x, y, r, color, color[0] === '#' ? color.slice(0, 7) + '00' : color.replace(/,[^,]+\)$/, ',0)')),
    );
  }
  let seed = 2213;
  const ran = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  c.lineCap = 'round';

  const e = 1 - p;
  const ink = day('#191413', '#fafb59'),
    cream = '#fff5db';
  const smooth = (a) => clamp(a) ** 2 * (3 - 2 * clamp(a));
  const poly = (f, ...pts) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    fill(f);
  };
  function type(str, x, y, size, col, weight = 700, font = 'Inter, sans-serif', align = 'center') {
    c.fillStyle = col;
    c.textAlign = align;
    c.font = weight + ' ' + size + 'px ' + font;
    c.fillText(str, x, y);
  }
  const path = (n, fn) => {
    c.beginPath();
    for (let i = 0; i <= n; i++) c.lineTo(...fn(i / n));
  };
  if (skin === 'road') {
    // The horizon is shared by the skyline, road, kerbs and finish gantry.
    rect(
      0,
      0,
      w,
      h,
      day(
        linear(0, 0, 0, h * 0.53, '#80dcf3', '#fff3c2', '#ff9b51'),
        linear(0, 0, 0, h * 0.56, '#0d0c39', '#391574', '#cf3160', '#ff9d37'),
      ),
    );
    c.save();
    if (small) {
      c.translate(83, -40);
      c.scale(0.6, 0.62);
    }
    let sun = 242 - 164 * e;
    glow(sun, 123, 72, day('#fff2b3bb', '#ff6930ae'));
    for (let i = -30; i < 30; i += 3) {
      let a = sqrt(901 - i * i);
      rect(sun - a, (small ? 129 : 138) + i, 2 * a, i < -10 ? 3 : 2, day('#fffce5', '#ffbe47'));
    }
    const bend = 16 * sin(0.43 * t) + 7 * sin(0.94 * t),
      cx = 160 + bend;
    for (let layer = 0; layer < 2; layer++) {
      let x = -70;
      while (x < 394) {
        let bw = 4 + Math.floor(ran() * 13),
          y = 137 - (6 + ran() * 27 + max(0, abs(x - 160) - 88) * 0.74) * (layer ? 0.72 : 1);
        const z = x - bend * (layer ? 0.76 : 0.35);
        // Leave an open band of sky under the digits, even on a bend.
        const central = !small && abs(x - 154) < 110;
        if (central) y = 112 + (y - 99) * 0.58;
        let col = layer ? day('#31334b', '#19102e') : day('#896178', '#882755');
        if (ran() > 0.73 && !central) line(z + bw / 2, y, z + bw / 2, y - 13, col, 1);
        rect(z, y, bw, 144 - y, col);
        rect(z, y, bw * 0.18, 144 - y, layer ? '#482045' : '#d24b53');
        for (let y2 = y + 2; y2 < 135; y2 += 5)
          if (ran() > 0.47) rect(z + 1, y2, bw * 0.66, 1.28, ran() > 0.5 ? '#ffa033' : '#f6829e');
        x += bw + 1;
      }
    }
    rect(-40, 134, 400, 135, linear(0, 134, 0, 244, '#5c1c46', '#120e24', '#090e20'));
    function road(v, u) {
      return [160 + bend * (1 - v) ** 2 - aim * 18 * v + (10 + 231 * v) * u, 133 + v * 119];
    }
    function strip(l, r, bottom, top, col) {
      poly(col, ...road(bottom, l), ...road(bottom, r), ...road(top, r), ...road(top, l));
    }
    for (let i = 0; i < 58; i++) {
      const v = i / 58,
        n = (i + 1.04) / 58;
      strip(-1, 1, v, n, day('#43394f', '#261833'));
      for (let s of [1, -1]) {
        strip(s, s * 0.9, v, n, ((1 / (0.143 + v)) * 3 - ((t * 3.4) % 2) + 2) % 2 < 1 ? '#ff3346' : '#fff1b3');
        strip(0.83 * s, 0.85 * s, v, n, '#fb8741');
      }
    }
    for (let i = 0; i < 14; i++) {
      const q = (i + t * 3.1) % 14,
        v = 1 / (15 - q) - 0.064,
        u = 1 / (14.58 - q) - 0.064;
      for (let s of [1, -1]) strip(s * 0.32, s * 0.345, v, min(1, u), '#febc7b');
    }
    // Count the final approach by the perspective of the gate.
    if (e > 0.68) {
      let f = smooth((e - 0.68) / 0.32),
        z = 0.1 + 0.91 * f;
      c.save();
      c.translate(cx * (1 - f) + 160 * f, 134 + 56 * f);
      c.scale(z, z);
      for (let s of [-1, 1]) rect(s * 116 - 3, -69, 6, 69, '#131128');
      rect(-120, -75, 240, 16, cream);
      for (let i = 0; i < 30; i++) rect(i * 8 - 120, -75 + 8 * (i % 2), 8, 8, '#121129');
      rect(-35, -77, 70, 20, '#f93e25');
      type('FINISH', 0, -62, 14, 'white', 880);
      c.restore();
    }
    for (let s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const q = (i + t * 1.45) % 7,
          v = 1 / (8 - q) - 0.1,
          [x, y] = road(v, s * 1.34),
          ht = 9 + v * 165;
        line(x, y, x, y - ht, '#170f25', 1 + v * 6);
        line(x, y - ht, x - s * ht * 0.25, y - ht, cream, 1 + v * 3);
        glow(x - s * ht * 0.25, y - ht, 3 + v * 16, '#ffa42f96');
      }
    }
    // Wide track, independent suspension and a segmented rear lighting strip.
    c.save();
    c.translate(160 + aim * 51, (small ? 171 : 167) + 0.72 * sin(t * 12));
    c.rotate(0.018 * sin(t * 3.2) - aim * 0.057);
    oval(0, 18, 64, 7, '#090619bc');
    for (let s of [-1, 1]) {
      rect(s * 42 - 8, -1, 16, 21, '#080817', 4);
      rect(s * 50 - 6, -15, 12, 5, '#ff4314', 1);
    }
    poly('#ff560e', -53, 8, -52, -7, -38, -13, -28, -25, 27, -25, 39, -13, 52, -8, 53, 8, 44, 15, -44, 15);
    poly('#170e23', -35, -11, -25, -23, 25, -23, 35, -11);
    line(-25, -23, 24, -23, '#ffdb7b', 1.5);
    for (let i = 0; i < 4; i++) line(-26 - i * 2, -21 + i * 2.5, 26 + i * 2, -21 + i * 2.5, '#672349', 1);
    rect(-52, -8, 104, 18, linear(0, -8, 0, 10, '#ff7232', '#ff2106', '#8b001c'), 4);
    rect(-49, -5, 98, 10, '#1b0c20', 2);
    rect(-41, 9, 82, 8, '#0d0a19', 2);
    line(-48, 6, 48, 6, '#ff3811', 1.5);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        let x = s * (41 - j * 9);
        glow(x, -1, 11, '#ff122aac');
        rect(x - 3, -3, 7, 4, '#ff3445', 0.8);
        rect(x - 3, -3, 7, 1, '#ffd2a1');
      }
      rect(s * 32 - 6, 11, 12, 4, '#aaa0bb', 1);
      rect(s * 32 - 5, 12, 10, 2, '#161021');
    }
    rect(-11, 2, 22, 7, '#ffdca3');
    type('IX  09', 0, 7.5, 5.8, '#19121b', 900);
    c.restore();
    c.restore();
    if (small) {
      rect(
        0,
        0,
        w,
        h,
        linear(
          0,
          0,
          160,
          0,
          day('#ffebbe', '#181030'),
          day('#ffebbe', '#181030'),
          day('#ffebbefa', '#181030fc'),
          day('#ffebbe00', '#18103000'),
        ),
      );
    } else {
      rect(0, 184, w, 72, linear(0, 184, 0, 230, '#0b0b1f00', '#0c0a1ced'));
      for (let i = 0; i < 30; i++)
        rect(70 + i * 6.05, 106, 4.3, 2.4, i / 30 < e ? '#f34229' : day('#39253657', '#fff5c667'));
    }
  }
  if (skin === 'munch') {
    rect(
      0,
      0,
      w,
      h,
      day(
        linear(0, 0, w, h, '#fff578', '#e4fa22', '#c2ef19'),
        linear(0, 0, w, h, '#452472', '#271037', '#1d1133'),
      ),
    );
    c.save();
    if (small) {
      c.translate(9, -24);
      c.scale(0.54, 0.54);
    }
    const bites = small ? 6 : 12,
      m = e * bites,
      n = finishing ? 0 : Math.ceil(bites - m);
    const chew = pow(max(0, cos(m * tau + 0.89)), 8),
      breath = sin(t * 2.7);
    c.translate(46, 137);
    c.scale(1 + e * 0.072 + 0.006 * breath, 1 + breath * 0.018 + 0.06 * e);
    c.rotate(-0.15 + 0.034 * sin(t * 1.75));
    // Render the coat once, in depth order from the silhouette to the muzzle.
    if (!storyFur) {
      const fur = (storyFur = document.createElement('canvas'));
      fur.width = fur.height = 436;
      const g = fur.getContext('2d');
      g.translate(218, 218);
      g.scale(2, 2);
      const colors = ['#a80647', '#cb0058', '#ed0756', '#ff3676', '#ff6479', '#ff9b92'];
      g.fillStyle = '#ee1054';
      g.beginPath();
      g.arc(0, 0, 73, 0, tau);
      g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 15500; i++) {
        const r = 76 * sqrt(1 - i / 15500),
          a = ran() * tau,
          x = r * cos(a),
          y = r * sin(a),
          l = 5 + ran() * 14;
        const f = a + 0.49 * sin(a * 5 + r * 0.17) + 0.8 * (ran() - 0.5);
        let h = clamp(0.44 - y * 0.004 - x * 0.002 + ran() * 0.39 - (0.33 * r) / 77);
        g.strokeStyle = colors[Math.min(5, Math.floor(h * 6))];
        g.lineWidth = 0.31 + ran() * 0.85;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(
          x + 0.4 * l * cos(f + 0.46),
          y + 0.5 * l * sin(f),
          x + l * cos(f),
          y + l * sin(f) + l * 0.22,
        );
        g.stroke();
      }
    }
    c.drawImage(storyFur, -109, -109, 218, 218);
    const open = finishing ? 0 : 1 - chew;
    c.save();
    c.translate(23, 30);
    c.rotate(0.05);
    c.scale(1, 0.19 + open * 0.81);
    oval(0, 0, 39, 24, '#55082b');
    oval(-1, 1, 37, 21, '#22051a');
    oval(-5, 12, 21, 9, '#fc635c');
    for (let i = 0; i < 4; i++) {
      let x = i * 15 - 24,
        y = -19 + x * x * 0.009;
      poly('#fffbe4', x - 6, y, x + 6, y - 1, x + 1, y + 11);
    }
    c.restore();
    for (let [x, y, r] of [
      [-12, -23, 29],
      [38, -22, 24],
    ]) {
      c.save();
      c.translate(x, y);
      const blink = pow(max(0, cos(0.95 * t + 2)), 84);
      c.scale(1, max(0.1, 1 - blink));
      oval(1, 5, r + 1, r + 1, '#940429aa');
      dot(0, 0, r, radial(-8, -13, r * 1.51, '#fff', '#fffcee', '#e5d9d1', '#a86880'));
      let dx = (aim * 0.67 + 0.29) * r * 0.57,
        dy = (gaze * 0.55 + 0.23) * r * 0.52;
      if (finishing) {
        path(24, (u) => [u * r - r / 2, -4 * sin(u * PI)]);
        stroke('#220c21', 4);
      } else {
        dot(dx, dy, r * 0.51, '#160b22');
        dot(dx + 2, dy + 4, r * 0.34, '#070611');
        dot(dx - r * 0.16, dy - r * 0.19, r * 0.14, 'white');
        dot(dx + r * 0.24, dy + r * 0.1, r * 0.051, cream);
      }
      c.restore();
    }
    c.restore();
    c.save();
    if (small) {
      c.translate(9, -24);
      c.scale(0.54, 0.54);
    }
    for (let i = 0; i < n; i++) {
      const v = i + 1 - (m % 1),
        x = 95 + v * (small ? 11 : 16),
        y = 162 + sin(v * 0.71 + t * 2.6) * 3;
      const col = ['#ff552d', '#673aff', '#fffefa', '#17b77e'][(i + Math.floor(m)) % 4];
      dot(x, y, 6, radial(x - 2, y - 3, 9, '#fff', col, col, '#551040'));
    }
    if (finishing) {
      c.save();
      c.translate(117, 165);
      c.rotate(-0.21);
      type('BURP!', 0, 0, small ? 15 : 21, ink, 970);
      c.restore();
    } else
      for (let i = 0; i < 8; i++) {
        let a = i * 2.4,
          r = 7 + ((i * 0.34 + t * 0.97) % 1) * 17;
        dot(109 + cos(a) * r, 162 + sin(a) * r, 1.3, cream);
      }
    c.restore();
    if (!small)
      rect(0, 168, w, 88, linear(0, 177, 0, 220, day('#d5f42900', '#25153d00'), day('#d6f42b', '#25153d')));
  }
  if (skin === 'door') {
    const floor = small ? 74 : 161,
      x = small ? 182 : 226,
      wid = (small ? 29 : 49) * p,
      height = small ? 60 : 106;
    const y = floor - height;
    rect(
      0,
      0,
      w,
      h,
      day(
        linear(0, 0, w, h, '#e8d3c3', '#f5dfc8', '#ebc29c', '#c29676'),
        linear(0, 0, w, h, '#0f1a36', '#21203b', '#694244', '#945d45'),
      ),
    );
    glow(x + wid / 2, floor - 22, small ? 92 : 177, day('#ffae578a', '#ff832272'));
    rect(
      0,
      floor,
      w,
      h - floor,
      day(
        linear(0, floor, 0, h, '#cc9e7a', '#dfb893', '#f2d5b6'),
        linear(0, floor, 0, h, '#604144', '#3e2e3c', '#15162d'),
      ),
    );
    // A shadowed recess behind the door. Projection rays converge off the canvas.
    const doorW = small ? 29 : 49;
    rect(x - 2, y - 2, doorW + 4, height + 2, day('#ad7d5e88', '#080d1c7c'));
    rect(
      x,
      y,
      doorW,
      height,
      day(
        linear(x, y, x + doorW, floor, '#deb796', '#d09b79'),
        linear(x, y, x + doorW, floor, '#392437', '#5f3333'),
      ),
    );
    if (p > 0) {
      const beam = (col) =>
        poly(col, x, floor, x + wid, floor, x + wid * 2.6 - (small ? 76 : 234), h, x - (small ? 76 : 234), h);
      c.save();
      c.shadowColor = '#ff993e';
      c.shadowBlur = 16;
      beam(linear(0, floor, 0, h, '#fffdc6', '#ffd078', '#ffaf5368'));
      c.restore();
      rect(x, y, wid, height, linear(x, y, x, floor, '#ffe6a7', '#fffff4', '#fff9b9'));
      c.globalAlpha = sqrt(p);
      glow(x + wid / 2, floor - 8, small ? 34 : 74, '#ffec9bb0');
      glow(x + wid * 0.62, y + 11, small ? 28 : 55, '#ffdc8797');
      c.globalAlpha = 1;
      line(x, y, x, floor, '#fffceb', 0.93);
      for (let i = 0; i < 24; i++) {
        const a = ran() * height,
          b = ran() * wid;
        c.globalAlpha = 0.18 + 0.14 * sin(t * 0.7 + i);
        dot(
          x + b - 7 + sin(t * 0.34 + i) * 5,
          y + ((a + t * (0.42 + ran())) % height),
          ran() * 0.96 + 0.11,
          '#fffbde',
        );
      }
      c.globalAlpha = 1;
    }
    // A single seated silhouette. Its tail and cast shadow share a pose.
    c.save();
    c.translate(x + 1, floor + (small ? 7 : 13));
    c.scale(small ? 0.57 : 1, small ? 0.57 : 1);
    const tail = -2 + 2.5 * sin(t * 1.05);
    function cat(col) {
      c.fillStyle = col;
      c.fill(
        new Path2D(
          'M-7 0Q-11 -2 -7 -8 Q-5 -12 -5 -17 L-7 -20 -7 -27 -3 -23 Q0 -24 3 -23 L6 -27 6 -20 4 -17 Q4 -12 7 -7 Q9 -1 6 0Z',
        ),
      );
      c.beginPath();
      c.moveTo(-3, -1);
      c.bezierCurveTo(-16, 1, -15, -5, -23, tail);
      stroke(col, 2.35);
    }
    c.save();
    c.transform(1, 0, 1.24, -0.58, 0, 1);
    cat(p ? '#22102143' : '#22102112');
    c.restore();
    cat(day('#422923', '#181322'));
    c.restore();
    if (!small)
      rect(0, 198, w, 58, linear(0, 198, 0, 256, day('#f8debb00', '#13193200'), day('#edd2b888', '#121836dd')));
  }
  if (skin === 'rail') {
    // A single span across a winter valley. All train positions refer to the headlight.
    const sky = day(['#b2c9d3', '#e2e8e8', '#ffedcf', '#e5dad1'], ['#111c34', '#293953', '#966371', '#f1ab7d']);
    const bridge = day('#304859', '#131f31'),
      ground = day('#204054', '#101b2c');
    const deck = small ? 70 : 162,
      base = small ? 98 : 214;
    rect(0, 0, w, h, linear(0, 0, 0, deck + 22, ...sky));
    const sunX = small ? 199 : 255;
    glow(sunX, deck - 40, small ? 46 : 89, day('#ffdfa97d', '#ff976994'));
    dot(sunX, deck - (small ? 28 : 42), small ? 9 : 16, day('#fffcee', '#ffdbad'));
    // Layer distance is suggested by reduced contrast and mist between the ridges.
    const layers = day(['#96a5ac', '#718797', '#445e6b'], ['#574d62', '#31394e', '#19283b']);
    function pine(x, y, H, col) {
      c.beginPath();
      c.moveTo(x, y - H);
      for (let k = 1; k <= 6; k++) {
        const q = y - H + (H * k) / 6,
          r = H * k * 0.026;
        c.lineTo(x + r, q);
        c.lineTo(x + r * 0.49, q);
      }
      c.lineTo(x - H * 0.155, y);
      for (let k = 5; k >= 1; k--) {
        const q = y - H + (H * k) / 6,
          r = H * k * 0.026;
        c.lineTo(x - r * 0.48, q);
        c.lineTo(x - r, q);
      }
      fill(col);
    }
    for (let n = 0; n < 3; n++) {
      const col = layers[n],
        mist = day('#efece2', '#c4948d');
      const ridgeline = (x) =>
        deck +
        (small ? 0.48 : 1) *
          (n * 21 -
            18 +
            7 * cos(x * 0.038 + n * 1.8) +
            2 * sin(x * 0.095 + n) +
            1.3 * sin(0.19 * x + 2 * n) -
            pow(abs(x / w - 0.5) * 2, 2.9) * (43 + n * 4));
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x++) c.lineTo(x, ridgeline(x) + ran() * 1.5);
      c.lineTo(w, h);
      fill(linear(0, deck - 50 + n * 17, 0, base, col, mist));
      if (n)
        for (let x = 0; x < w; x += 1.05 + ran() * 2) {
          let ht = (2 + ran() * 8 + n * 2) * (small ? 0.65 : 1);
          pine(x, ridgeline(x) + 1, ht, col + 'aa');
        }
      c.save();
      c.translate(w * 0.49 + 18 * sin(t * 0.14 + n), deck + n * 12);
      c.scale(1, 0.104);
      glow(0, 0, w * 0.59, mist + 'cb');
      c.restore();
    }
    rect(0, base, w, h - base, linear(0, base, 0, h, day('#c7d3d5', '#875e66'), ground));
    const a = w * 0.09,
      b = w * 0.91,
      depth = (base - deck) * 0.81;
    function arch(u) {
      return deck + 6 + depth * (2 * u - 1) ** 2;
    }
    c.beginPath();
    for (let j = 0; j <= 80; j++) c.lineTo(a + ((b - a) * j) / 80, arch(j / 80));
    stroke(bridge, small ? 1.8 : 3.9);
    for (let j = 0; j <= 20; j++) {
      const u = j / 20,
        x = a + (b - a) * u;
      line(x, deck, x, arch(u), bridge, small ? 0.86 : 1.42);
    }
    rect(0, deck, w, small ? 2.7 : 4, bridge);
    line(0, deck - 1, w, deck - 1, '#fff3e5', 1.1);
    for (let side of [1, -1]) {
      c.save();
      if (side < 0) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const edge = small ? 24 : 42;
      poly(ground, 0, deck - 12, edge * 0.75, deck + 2, edge * 1.55, base, edge * 2, h, 0, h);
      for (let j = 0; j < 43; j++) {
        let x = ran() * edge * 1.52;
        pine(x, deck + x * 1.15, 11 + ran() * (small ? 14 : 32), ground);
      }
      c.restore();
    }
    const z = small ? 0.68 : 1;
    const head = (small ? 39 : 54) + (w - (small ? 61 : 86)) * e;
    c.save();
    c.translate(head, deck - 1.8);
    c.scale(z, z);
    // Two enamel railcars, coupled and lit from inside.
    for (let k = 1; k >= 0; k--) {
      c.save();
      c.translate(-k * 43, -0.28 * sin(6 * t + k));
      rect(-42, -5, 44, 2, bridge);
      for (let x of [-36, -31, -12, -7]) dot(x, -2, 1.9, bridge);
      rect(-41, -15, 41, 12.7, linear(0, -15, 0, -2, '#f58455', '#c32819', '#931b15'), 2);
      rect(-40, -15.8, 39, 2, '#dde3db', 1.1);
      rect(-37, -17.2, 12, 1.8, '#889699', 0.6);
      rect(-21, -17.2, 10, 1.8, '#889699', 0.6);
      rect(-40.5, -7.2, 40.1, 1.45, '#fce9bd');
      for (let j = 0; j < 6; j++) {
        const x = -39 + j * 6.5;
        rect(x, -12.5, 4.9, 4.9, day('#394a50', '#ffdf89'), 0.65);
        rect(x, -12.5, 4.9, 1.1, '#1d2b3a55');
        if (j % 3 === 1) rect(x + 2, -10, 1.5, 2.3, '#1b30366b', 0.6);
      }
      if (!k) {
        rect(-2, -12.5, 2.3, 5.5, '#2b3842', 0.6);
        dot(0, -5, 1.05, '#fffadc');
        glow(1, -5, 9, '#ffc975ad');
      }
      c.restore();
    }
    c.restore();
    const post = w - (small ? 20 : 29);
    line(post, deck, post, deck - 23 * z, bridge, 1.75 * z);
    rect(post - 2.6 * z, deck - 27 * z, 5.2 * z, 9 * z, bridge, 2.3 * z);
    dot(post, deck - 23 * z, 1.6 * z, finishing ? '#fc5536' : '#f6c274');
    for (let i = 0; i < (small ? 27 : 84); i++) {
      const x = ran() * w,
        y = (ran() * h + t * (2 + ran() * 5)) % h;
      c.globalAlpha = 0.14 + 0.53 * ran();
      dot(x + 4 * sin(i + t * 0.46), y, 0.24 + ran() * 0.81, '#fffdf5');
    }
    c.globalAlpha = 1;
    if (!small) rect(0, 170, w, 86, linear(0, 170, 0, 231, ground + '00', ground + 'f9'));
  }
  if (skin === 'whale') {
    const surface = small ? 14 : 56;
    const sea = day(['#fff8dd', '#95e5df', '#6dbfc7', '#326b8a'], ['#84e0de', '#1d8699', '#093d61', '#061935']);
    rect(0, 0, w, h, linear(0, 0, 0, surface, day('#d8f2ef', '#172e49'), day('#fffbe8', '#538298')));
    rect(0, surface, w, h - surface, linear(0, surface, 0, h, ...sea));
    const lightX = small ? 30 : 60;
    glow(lightX, surface, small ? 68 : 180, day('#fff8d4ad', '#84f1eb81'));
    c.save();
    c.beginPath();
    c.rect(0, surface, w, h);
    c.clip();
    for (let i = 0; i < 27; i++) {
      const x = ran() * w,
        shift = (x - lightX) * 0.73 + sin(t * 0.22 + i) * 6,
        r = 3 + ran() * 16;
      poly(
        linear(0, surface, 0, h, day('#fffde826', '#d1fffd1a'), '#ddffff00'),
        x,
        surface,
        x + r,
        surface,
        x + r + shift,
        h,
        x + shift - r,
        h,
      );
    }
    c.restore();
    for (let j = 0; j < (small ? 55 : 145); j++) {
      const x = ran() * w,
        y = surface + (ran() - 0.5) * (small ? 5 : 10) + sin(t * 1.16 + x * 0.11) * 1.05;
      line(
        x,
        y,
        x + ran() * 15,
        y + sin(x * 0.27) * 0.6,
        j % 3 ? '#fffde87a' : '#0b576431',
        0.27 + ran() * 0.7,
      );
    }
    for (let i = 0; i < (small ? 23 : 84); i++) {
      const x = ran() * w,
        y = h - ((ran() + t * (0.003 + 0.004 * ran())) % 1) * (h - surface);
      c.globalAlpha = 0.16 + 0.12 * sin(t + i);
      dot(x + sin(t * 0.36 + i) * 3, y, ran() * 0.85, '#f2fffe');
    }
    c.globalAlpha = 1;
    c.save();
    if (small) c.scale(0.58, 0.52);
    const horizon = small ? surface / 0.52 : surface;
    const near = smooth((e - 0.57) / 0.43),
      dy = small ? 63 : 59;
    const tilt = 0.65 - 0.45 * near + 0.047 * sin(t * 0.88) * p;
    const headY = horizon + dy * p + 10 + 2.4 * p * sin(t * 0.97),
      headX = 24 - 5 * e;
    c.translate(headX, headY);
    c.rotate(tilt);
    const size = 0.81 + 0.097 * e;
    c.scale(size, size);
    // A flexible spine carries the flukes. The thorax moves much less than the tail.
    function spine(u) {
      return 4 * sin(u * PI * 1.32) - 2.8 * u + sin(t * 1.43 - u * 4.3) * u * u * u * 14;
    }
    function radius(u) {
      return (
        23.5 * pow(Math.max(0, sin(PI * u)), 0.46) * (1 - u * 0.49) * (1 - 0.73 * smooth((u - 0.47) / 0.48)) +
        2.4
      );
    }
    function point(u, s) {
      let bend = spine(u),
        rr = radius(u);
      return [u * 131, bend + rr * s];
    }
    function trace(a, b, s) {
      for (let i = 0; i <= 72; i++) c.lineTo(...point(a + ((b - a) * i) / 72, s));
    }
    const skin = linear(
      0,
      -22,
      0,
      24,
      day('#53a5ae', '#316079', '#15364e', '#234768'),
      day('#64b6c5', '#275977', '#112946', '#122541'),
    );
    // Far flipper and the small dorsal fin.
    c.save();
    c.translate(...point(0.36, 0.3));
    c.rotate(0.38 + sin(t * 1.26) * 0.17);
    c.fillStyle = '#133451';
    c.fill(new Path2D('M-3 0 Q10 27 52 24 Q38 20 14 -3Z'));
    c.restore();
    let [fx, fy] = point(0.7, -0.86);
    c.beginPath();
    c.moveTo(fx - 12, fy + 1);
    c.quadraticCurveTo(fx - 2, fy, fx + 2, fy - 6);
    c.quadraticCurveTo(fx + 2, fy, fx + 11, fy + 6);
    fill('#2d5c70');
    c.save();
    c.translate(129, spine(0.985));
    c.rotate(0.19 + 0.36 * sin(t * 1.43 - 3.9));
    c.fillStyle = linear(-7, -20, 6, 18, '#599daa', '#1d4a68', '#0b223d', '#8dbeba');
    c.fill(new Path2D('M-6 -2 C4 -4 5 -21 23 -23 Q20 -19 18 -10 Q15 -3 7 0 Q17 5 18 19 C3 16 5 4 -6 3Z'));
    c.restore();
    c.beginPath();
    trace(0, 1, -1);
    trace(1, 0, 1);
    c.bezierCurveTo(-2, 1, -2, -1, 0, -2.4);
    fill(skin);
    c.save();
    c.clip();
    // Throat pleats, mottled skin and the rim of refracted surface light.
    c.beginPath();
    c.moveTo(-3, 0);
    c.bezierCurveTo(20, 14, 31, 1, 46, 10);
    c.quadraticCurveTo(76, 25, 99, 8);
    c.lineTo(83, 43);
    c.lineTo(-4, 39);
    fill(linear(0, 4, 0, 25, '#779cad', '#fff6dc', '#97c6ce', '#558495'));
    for (let i = 0; i < 12; i++) {
      c.beginPath();
      c.moveTo(-2, 1 + i * 0.65);
      c.bezierCurveTo(31, 10 + i * 1.35, 39, 3 + i * 2.7, 78, 18 + i * 0.87);
      stroke('#153c596e', 0.65);
    }
    for (let j = 0; j < 215; j++) {
      const x = ran() * 124,
        y = spine(x / 131) + ran() * 34 - 23;
      oval(x, y, ran() * 1.3, 0.21 + ran() * 0.34, j % 2 ? '#d4ffff39' : '#06223e36', -0.33);
    }
    for (let j = 0; j < 6; j++) {
      c.beginPath();
      c.moveTo(-8 + j * 19, -27);
      c.quadraticCurveTo(j * 19 + sin(t * 0.9 + j) * 6, -10, 23 + 19 * j, -1);
      stroke('#d7fffd14', 4 + (j % 3));
    }
    c.beginPath();
    trace(0, 0.96, -1);
    stroke('#baf5f298', 1.4);
    c.restore();
    for (let i = 0; i < 8; i++) {
      let [x, y] = point(0.018 + i * 0.024, -0.96);
      dot(x, y, 0.7 + ran() * 0.64, '#457488');
    }
    c.beginPath();
    c.moveTo(0, 0.7);
    c.quadraticCurveTo(14, 7, 31, 4);
    stroke('#08243b', 0.95);
    dot(32, 3, 1.75, '#0a1b2f');
    dot(31.4, 2.6, 0.52, '#fff7d5');
    c.save();
    c.translate(47, 6);
    c.rotate(0.17 + 0.21 * cos(t * 1.18));
    c.fillStyle = linear(12, 0, 7, 36, '#214868', '#3f7689', '#bce4e4', '#fff7de');
    c.fill(new Path2D('M-4 0 Q0 12 8 16 Q11 21 16 22 Q21 27 26 27 Q40 33 54 29 C38 24 26 13 18 4 Q7 -4 -4 0'));
    c.beginPath();
    c.moveTo(8, 4);
    c.quadraticCurveTo(28, 24, 51, 29);
    stroke('#e3ffff70', 0.9);
    c.restore();
    c.restore();
    const breath = smooth((e - 0.965) / 0.035);
    if (breath > 0) {
      c.save();
      c.translate(small ? 29 : 49, surface);
      c.scale(small ? 0.47 : 0.82, small ? 0.32 : 0.75);
      for (let i = 0; i < 95; i++) {
        let q = ran(),
          dx = (ran() - 0.5) * q * 37 * breath;
        dot(
          dx,
          -breath * (32 * q + ran() * 10) + dx * dx * 0.031,
          0.28 + ran() * 1.5,
          day('#69babc70', '#edfffda8'),
        );
      }
      c.restore();
    }
    if (dark) {
      const mid = small ? 94 : 147;
      rect(mid, 0, w - mid, h, linear(mid, 0, w - 30, 0, '#09274100', '#03244083', '#03244096'));
    }
    if (!small)
      rect(0, 175, w, 81, linear(0, 179, 0, 243, day('#42759900', '#05173500'), day('#347093c7', '#06142ecd')));
  }

  storyPaper ??= createPaperTexture();
  c.globalAlpha = day(0.4, 0.27);
  rect(0, 0, w, h, c.createPattern(storyPaper, 'repeat'));
}
