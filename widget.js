const orb = document.getElementById('core'), badge = document.getElementById('badge');
let state = {who: 'office', rgb: [98, 217, 255], mood: 'idle', open: [], speaking: false, hearing: false};
const coreState = () => state;
desktop.onWidgetState(s => {
  state = {...s, paused: false}; document.body.dataset.persona = s.who; document.title = s.name;
  badge.textContent = s.total; badge.hidden = !s.total;
  orb.setAttribute('aria-label', `Open ${s.name}. ${s.total} waiting for approval.`);
});
// The orb is both a button and a drag handle, so Windows' own drag region cannot be used on it
let press = null, dragged = false;
orb.addEventListener('pointerdown', e => {
  dragged = false; if (e.button) return;
  press = {x: e.screenX, y: e.screenY}; e.currentTarget.setPointerCapture(e.pointerId); desktop.dragStart();
});
orb.addEventListener('pointermove', e => {
  if (!press || !dragged && Math.hypot(e.screenX - press.x, e.screenY - press.y) < 5) return;
  dragged = true; desktop.dragMove();
});
for (const ev of ['pointerup', 'pointercancel']) orb.addEventListener(ev, () => { press = null; desktop.dragEnd(); });
document.addEventListener('keydown', () => dragged = false);
orb.addEventListener('click', () => { if (!dragged) desktop.restore(); });
