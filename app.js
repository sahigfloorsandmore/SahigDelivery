// Page behaviour. Everything readable is already in the HTML; this adds the 3D truck, the load planner and the slider.
import { ITEMS, pack } from './load.js';
const $ = s => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const steps = [...document.querySelectorAll('.step')], LAST = steps.length - 1;
const canvas = $('#room'), rest = $('#rest'), story = $('#story'), keep = $('#keep');
let room = null, target = 0, shown = 0, running = false, last = 0, aimX = 0, aimY = 0;

// Each step holds its scene while it is centred, then hands over to the next.
function progress() {
  const mid = innerHeight / 2, c = steps.map(s => s.getBoundingClientRect().bottom - mid);
  if (c[0] >= mid) return 0;
  for (let i = 0; i < LAST; i++) if (c[i + 1] > mid) return i + Math.min(1, Math.max(0, ((mid - c[i]) / (c[i + 1] - c[i]) - 0.04) / 0.8));
  return LAST;
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
  shown += (target - shown) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
  if (Math.abs(target - shown) < 0.0008) shown = target;
  const s = room.state;
  s.px += (aimX - s.px) * 0.07; s.py += (aimY - s.py) * 0.07;
  const busy = room.step(dt);
  s.p = s.view = reduced ? Math.round(shown) : shown;
  room.draw();
  const covered = rest.getBoundingClientRect().top <= 0;
  running = !covered && !document.hidden && (busy || shown !== target || Math.abs(aimX - s.px) + Math.abs(aimY - s.py) > 0.002);
  if (running) requestAnimationFrame(frame);
}
function wake() { if (room && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function onScroll() {
  target = progress(); document.body.classList.toggle('blue', target < 0.6); wake();
  const b = story.getBoundingClientRect();
  keep.classList.toggle('up', b.top < innerHeight * 0.35 && target < LAST - 0.5);
  keep.style.setProperty('--done', Math.min(1, Math.max(0, -b.top) / (b.height - innerHeight * 2)));
}
addEventListener('scroll', onScroll, { passive: true });
document.addEventListener('visibilitychange', wake);
if (!reduced && matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => { aimX = e.clientX / innerWidth * 2 - 1; aimY = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
onScroll();

// Load planner: tap things in, watch the truck fill, send the list with the form.
const presets = {
  Moving: { sofa: 1, mattress: 2, dresser: 1, table: 1, carton: 10 },
  Delivery: { fridge: 1, mattress: 1 },
  'Garbage disposal': { bag: 15, wood: 1, mattress: 1 },
};
const LIMIT = 40, items = $('#items'), meter = $('#meter'), say = $('#full');
let load = { ...presets.Moving }, wrote = '';
const count = () => Object.values(load).reduce((a, b) => a + b, 0);
for (const [key, it] of Object.entries(ITEMS)) {
  const row = document.createElement('div'); row.dataset.item = key;
  const less = document.createElement('button'), more = document.createElement('button'), n = document.createElement('b'), name = document.createElement('span');
  less.type = more.type = 'button'; less.className = 'less'; more.className = 'more'; name.textContent = it.name; more.append(name, n);
  less.setAttribute('aria-label', `Remove ${it.add ? it.add + ' ' + it.many : 'a ' + it.one}`);
  more.addEventListener('click', () => change(key, it.add || 1)); less.addEventListener('click', () => change(key, -(it.add || 1)));
  row.append(more, less); items.append(row);
}
function change(key, by) {
  const n = Math.max(0, (load[key] || 0) + by); if (by > 0 && count() + by > LIMIT) { say.textContent = 'That is a big one. Send us the list and we will plan the trips.'; return; }
  load = { ...load, [key]: n }; if (!n) delete load[key]; showLoad();
}
const words = () => Object.entries(load).map(([k, n]) => `${n} ${n === 1 ? ITEMS[k].one : ITEMS[k].many}`).join(', ');
function showLoad() {
  const types = Object.entries(load).flatMap(([k, n]) => Array(n).fill(k)), r = pack(types), pct = Math.round(r.full * 20) * 5;
  for (const row of items.children) {
    const n = load[row.dataset.item] || 0, it = ITEMS[row.dataset.item];
    row.classList.toggle('has', n > 0); row.querySelector('b').textContent = n || '+'; row.querySelector('.less').disabled = !n;
    row.querySelector('.more').setAttribute('aria-label', `Add ${it.add ? it.add + ' ' + it.many : 'a ' + it.one}. ${n} in the truck`);
  }
  meter.style.setProperty('--full', r.left ? 1 : Math.max(types.length ? 0.04 : 0, r.full));
  say.textContent = !types.length ? 'The truck is empty. Tap something to load it.' : r.left ? 'More than one trip in a truck this size.' : pct >= 95 ? 'About one full truck.' : `About ${Math.max(5, pct)}% of the truck.`;
  room?.setLoad(types, r.places); wake();
}
$('#job').addEventListener('change', e => { load = { ...presets[e.target.value] }; showLoad(); });
$('#send').addEventListener('click', () => {
  const d = $('#q-details'), job = $('#job input:checked').value; pickService(job);
  if (count() && (!d.value || d.value === wrote)) { d.value = wrote = `My list: ${words()}.`; d.dispatchEvent(new Event('input', { bubbles: true })); }
});
function pickService(v) { const r = $(`#q-service [value="${v}"]`); if (r) { r.checked = true; askFor(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }
document.querySelectorAll('[data-service]').forEach(a => a.addEventListener('click', () => pickService(a.dataset.service)));
// The form asks only for what that job needs.
function askFor(v) { $('#to').hidden = v === 'Garbage disposal'; $('#q-from-l').textContent = v === 'Garbage disposal' ? 'Where is it?' : 'Pick up from'; }
$('#q-service').addEventListener('change', e => askFor(e.target.value));
// The service pages link here as ?service=moving, so the form opens on the right job.
const asked = { delivery: 'Delivery', moving: 'Moving', 'garbage-disposal': 'Garbage disposal' }[new URLSearchParams(location.search).get('service')];
if (asked) pickService(asked);
showLoad();

// Garage slider: drag to clear it out.
const clear = $('#clear'), wipe = $('#wipe');
function setWipe(v) { v = Math.round(Math.min(97, Math.max(3, v)) * 10) / 10; clear.classList.remove('sweep'); clear.style.setProperty('--at', v + '%'); wipe.setAttribute('aria-valuenow', Math.round(v)); }
let dragging = false;
wipe.addEventListener('pointerdown', e => { dragging = true; e.preventDefault(); wipe.focus({ preventScroll: true }); wipe.setPointerCapture(e.pointerId); });
for (const end of ['pointerup', 'pointercancel']) wipe.addEventListener(end, () => { dragging = false; });
wipe.addEventListener('pointermove', e => { if (dragging) { const b = $('.pic').getBoundingClientRect(); setWipe((e.clientX - b.x) / b.width * 100); } });
wipe.addEventListener('keydown', e => { const d = { ArrowLeft: -4, ArrowDown: -4, ArrowRight: 4, ArrowUp: 4 }[e.key]; if (d) { e.preventDefault(); setWipe(+wipe.getAttribute('aria-valuenow') + d); } });
if (!reduced) {
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); clear.classList.add('sweep'); } }, { threshold: 0.45 }).observe(clear);
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); e.target.classList.add('rose'); e.target.classList.remove('rise'); } }), { threshold: 0.12 });
  document.querySelectorAll('#spaces article>div,#ask>*,.split>div,#quote').forEach(e => { e.classList.add('rise'); seen.observe(e); });
}
// Phones get a button bar between the hero and the form.
const bar = $('#bar'), hide = new Set([$('#hero')]);
const barWatch = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? hide.add(e.target) : hide.delete(e.target)); bar.classList.toggle('up', !hide.size); });
for (const e of ['#hero', '#story', '#quote-area']) barWatch.observe($(e));

// Requests go to the lead center on the main Sahig site. It accepts them only from the address set there as DELIVERY_SITE_URL.
const LEADS = 'https://sahig.ca/api/leads';
// Photos for the price form. Each is made smaller here first, which also drops the location a phone hides in the file.
const picker = $('#q-files'), shots = $('#q-photos ul'), photoHint = $('#q-hint'), hintText = photoHint.textContent;
let picked = [], reading = Promise.resolve();
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); img.close();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (!blob) throw new Error('No picture'); return blob;
}
function showShots() {
  shots.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
  shots.hidden = !picked.length; photoHint.textContent = picked.length ? `${picked.length} of 6 photos added. Only our team can see them.` : hintText;
  shots.replaceChildren(...picked.map((p, i) => {
    const li = document.createElement('li'), img = new Image(), x = document.createElement('button');
    img.src = URL.createObjectURL(p); img.alt = `Photo ${i + 1}`; x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', `Remove photo ${i + 1}`);
    x.addEventListener('click', () => { picked = picked.filter(q => q !== p); showShots(); picker.focus(); }); li.append(img, x); return li;
  }));
}
picker.addEventListener('change', () => {
  const chosen = [...picker.files]; picker.value = '';
  reading = reading.then(async () => {
    let bad = 0, extra = 0; photoHint.textContent = 'Getting your photos ready...';
    for (const f of chosen) { if (picked.length >= 6) { extra++; continue; } try { picked.push(await shrink(f)); } catch { bad++; } }
    showShots();
    const trouble = [bad && `${bad === 1 ? 'One file' : `${bad} files`} could not be opened. Try a JPG or PNG.`, extra && 'You can add up to 6 photos.'].filter(Boolean).join(' ');
    if (trouble) photoHint.textContent = trouble;
  });
});
async function sendPhoto(blob, number, pass) {
  for (let i = 0; i < 2; i++) try { if ((await fetch(`${LEADS}/photos/${number}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'X-Photo-Pass': pass }, body: blob })).ok) return true; } catch {}
  return false;
}
$('#quote').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget, say = $('#sent'), button = form.querySelector('.go'), call = 'call (778) 956-7287';
  if (/claude/.test(location.hostname)) { say.textContent = 'This is a preview, so nothing was sent.'; return; }
  button.disabled = true; say.textContent = 'Sending...';
  try {
    await reading;
    const mine = picked, body = { ...Object.fromEntries(new FormData(form)), business: 'delivery', photos: mine.length };
    if ($('#to').hidden) delete body.to;
    const res = await fetch(LEADS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      // The request is safe now. A photo that fails never makes it look lost.
      let missed = 0;
      for (const [i, p] of mine.entries()) { say.textContent = `Sending photo ${i + 1} of ${mine.length}...`; if (!data.photoPass || !await sendPhoto(p, i + 1, data.photoPass)) missed++; }
      form.reset(); wrote = ''; picked = []; showShots(); askFor($('#q-service input:checked').value);
      say.textContent = 'Thank you. We have your request and will contact you with a price.' + (missed ? ` ${missed === mine.length ? 'Your photos' : `${missed} of your photos`} did not come through. You can email them to admin@sahig.ca.` : '');
    } else say.textContent = `${data.message || 'Your request did not go through.'} You can also ${call}.`;
  } catch { say.textContent = `Your request did not go through. Please try again, or ${call}.`; }
  button.disabled = false;
});

async function start() {
  try {
    const { createRoom } = await import('./scene.js');
    room = createRoom(canvas, { reduced }); room.onchange = wake;
    shown = target = progress(); showLoad();
    new ResizeObserver(() => { room.resize(); target = progress(); running = false; wake(); }).observe(canvas);
    canvas.classList.add('on'); window.sahigTruck = room; wake();
  } catch (err) { console.warn('3D truck unavailable, page works without it:', err); }
}
if (document.readyState === 'complete') start(); else addEventListener('load', start);
