// The core: a point cloud inside instrument rings. The page provides coreState().
const N = 520, TAU = Math.PI * 2, canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const shapes = {
  office: Array.from({length: N}, (_, i) => { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; }),
  daily: Array.from({length: N}, (_, i) => { const a = i / N * TAU * 2, r = .68 + .3 * Math.cos(a * 1.5), j = (i % 4 - 1.5) * .035; return [Math.cos(a) * (r + j), Math.sin(a) * (r + j), .34 * Math.sin(a * 1.5) + j]; })
};
const pts = shapes.office.map(p => [...p]), still = matchMedia('(prefers-reduced-motion:reduce)');
let rgb = [98, 217, 255], amp = 0, spin = 0, phase = 0, last = 0;

function draw(ts) {
  requestAnimationFrame(draw);
  if (ts - last < (still.matches ? 1000 : 32)) return; // 30 frames a second keeps it light on the processor
  if (coreState().paused) return;
  const dt = Math.min(.1, (ts - last) / 1000); last = ts;
  const css = canvas.clientWidth, px = Math.round(css * devicePixelRatio);
  if (canvas.width !== px) canvas.width = canvas.height = px;
  const me = coreState(), {who, speaking, hearing} = me, m = me.mood, R = px / 2, small = css < 200;
  const target = {idle: .02, working: .05, waiting: .09, happy: .22}[m] + (speaking ? .16 : hearing ? .1 : 0);
  amp += (target - amp) * .12;
  if (!still.matches) { spin += dt * {idle: .12, working: .45, waiting: .25, happy: 1.4}[m]; phase += dt * (speaking ? 7 : 2.4); }
  const want = m === 'waiting' ? [255, 122, 82] : me.rgb;
  rgb = rgb.map((v, i) => v + (want[i] - v) * .1);
  const col = (a, c = rgb) => `rgba(${c.map(Math.round)},${a})`;
  const arc = (r, a, b, w, style) => { g.beginPath(); g.arc(0, 0, r * R, a - TAU / 4, b - TAU / 4); g.lineWidth = w * R; g.strokeStyle = style; g.stroke(); };

  g.setTransform(1, 0, 0, 1, R, R); g.clearRect(-R, -R, px, px);
  // Seconds dial
  if (!small) {
    const sec = new Date().getSeconds();
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; arc(i % 5 ? .955 : .945, a - .006, a + .006, i % 5 ? .025 : .05, col(i <= sec ? .85 : .2, me.rgb)); }
  }
  // One arc per open task
  const open = me.open, seg = TAU / Math.max(open.length, 1);
  if (!open.length) arc(.86, 0, TAU, .012, col(.35));
  open.forEach((state, i) => {
    const a = i * seg + .05, len = seg - .1, wait = state === 'waiting';
    arc(.86, a, a + len, .05, col(.14, me.rgb));
    // Claude cannot say how far along it is, so a working task sweeps instead of filling
    if (wait) arc(.86, a, a + len, .05, `rgba(255,122,82,${.7 + .3 * Math.sin(phase * 2)})`);
    else { const w = len * .3, at = a + (len - w) * (.5 - .5 * Math.cos(phase * .7 + i)); arc(.86, at, at + w, .05, col(.95, me.rgb)); }
  });
  // Turning rings
  for (let i = 0; i < 3; i++) arc(.75, spin + i * TAU / 3, spin + i * TAU / 3 + 1.3, .012, col(.6));
  if (!small) for (let i = 0; i < 24; i++) arc(.69, -spin * .6 + i * TAU / 24, -spin * .6 + i * TAU / 24 + .13, .02, col(i % 6 ? .18 : .55));
  // Glow
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, R * .66);
  glow.addColorStop(0, col(.34 + amp)); glow.addColorStop(.45, col(.1)); glow.addColorStop(1, col(0));
  g.fillStyle = glow; g.fillRect(-R, -R, px, px);
  // Points glide between the two shapes when you switch mode
  const goal = shapes[who], c = Math.cos(spin), s = Math.sin(spin), tilt = .42, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < N; i += small ? 2 : 1) {
    const p = pts[i], q = goal[i];
    for (let k = 0; k < 3; k++) p[k] += (q[k] - p[k]) * .09;
    const k = 1 + amp * (Math.sin(p[0] * 4 + phase) + Math.sin(p[1] * 5 - phase * 1.3));
    const x = (p[0] * c - p[2] * s) * k, z0 = (p[0] * s + p[2] * c) * k, y0 = p[1] * k;
    const y = y0 * ct - z0 * st, z = y0 * st + z0 * ct, near = (z + 1.3) / 2.6, d = R * (small ? .024 : .0115) * (.5 + near);
    g.fillStyle = col(Math.max(.14, Math.min(1, near * 1.15)));
    g.fillRect(x * R * .54 - d / 2, y * R * .54 - d / 2, d, d);
  }
}
requestAnimationFrame(draw);
