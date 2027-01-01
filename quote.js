// The price form, used on the homepage and on the booking page (book/).
const $ = s => document.querySelector(s);

export function pickService(v) { const r = $(`#q-service [value="${v}"]`); if (r) { r.checked = true; askFor(v); r.dispatchEvent(new Event('input', { bubbles: true })); } }
// The form asks only for what that job needs.
function askFor(v) { $('#to').hidden = v === 'Garbage disposal'; $('#q-from-l').textContent = v === 'Garbage disposal' ? 'Where is it?' : 'Pick up from'; }
$('#q-service').addEventListener('change', e => askFor(e.target.value));
// A link can end in ?service=moving, so the form opens on the right job.
const asked = { delivery: 'Delivery', moving: 'Moving', 'garbage-disposal': 'Garbage disposal' }[new URLSearchParams(location.search).get('service')];
if (asked) pickService(asked);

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
      form.reset(); picked = []; showShots(); askFor($('#q-service input:checked').value);
      say.textContent = 'Thank you. We have your request and will contact you with a price.' + (missed ? ` ${missed === mine.length ? 'Your photos' : `${missed} of your photos`} did not come through. You can email them to admin@sahig.ca.` : '');
    } else say.textContent = `${data.message || 'Your request did not go through.'} You can also ${call}.`;
  } catch { say.textContent = `Your request did not go through. Please try again, or ${call}.`; }
  button.disabled = false;
});
