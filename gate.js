/* The door of the demo. The cases, answers and medicines are encrypted files (AES-GCM). A right email and password unwraps the key that opens them,
   so nothing useful can be read from this public site without signing in. The real portal checks accounts on its own server instead. */
(async () => {
'use strict';
const app = document.getElementById('app'), stamp = document.currentScript?.dataset.stamp || document.querySelector('[data-stamp]').dataset.stamp, KEEP = 'egydispense-demo-key';
const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), text = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const open = async (key, packed) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: packed.slice(0, 12) }, key, packed.slice(12));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
// A phone can keep the old page for a while and mix it with new files (Ziad, 22 Dec: the bar with the speaking buttons was missing).
// So the page asks which version is online, and opens the new one by itself. The number in the address stops it from trying twice.
const renew = version => { const here = new URL(location.href); if (!(+version > +stamp) || here.searchParams.get('v') === String(version)) return false; here.searchParams.set('v', version); location.replace(here); return true; };
const online = async () => { try { return (await (await fetch(`./?now=${Date.now()}`, { cache: 'no-store' })).text()).match(/data-stamp="(\d+)"/)?.[1]; } catch { /* no connection: stay on this version */ } };
online().then(renew);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !location.hash.startsWith('#/take/')) online().then(v => { if (!location.hash.startsWith('#/take/')) renew(v); }); });
async function enter({ key, role, college }) {
  window.openFile = async path => { const r = await fetch(`${path}?v=${stamp}`); if (!r.ok) throw new Error(path);
    const plain = await open(await aes(bytes(key)), new Uint8Array(await r.arrayBuffer())); return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).json(); };
  window.DEMO = await openFile('data.bin'); if (renew(DEMO.stamp)) return; window.DEMO_ROLE = role; window.DEMO_COLLEGE = college || '';
  const s = document.createElement('script'); s.src = `demo.js?v=${stamp}`; document.body.append(s);
}
window.signOut = () => { try { sessionStorage.removeItem(KEEP); } catch { /* private window */ } location.hash = ''; location.reload(); };
let kept; try { kept = JSON.parse(sessionStorage.getItem(KEEP)); } catch { /* private window */ }
if (kept) { app.innerHTML = '<p class="muted" role="status">Opening…</p>'; try { return await enter(kept); } catch { try { sessionStorage.removeItem(KEEP); } catch { /* private window */ } } }
document.body.classList.add('at-door');
app.innerHTML = `<div class="card narrow door-card"><img src="egydispense-logo.webp" alt="" width="84" height="84"><h1>Welcome to EGY<span>DISPENSE</span></h1><p class="muted">Sign in with the email and password you were given.</p>
  <form class="stack" id="door"><label>Email <input type="email" name="email" required autocomplete="username" autofocus></label><label>Password <input type="password" name="password" required autocomplete="current-password"></label>
  <p class="danger" id="no" role="alert"></p><button class="btn primary big">Sign in</button></form><p class="muted fine">This is a demo with invented students. Nothing you do leaves your browser.</p><p class="made-by">Platform by <b>Omar Alaa</b><span>EGYDISPENSE app by <b>Ziad Elsharkawy</b></span><span>Nursovolt monitor by <b>Noureldin Elkohoky</b></span><span>Supervised by <b>Dr. Amira Kassem</b></span><span>Under the patronage of the Innovation and Entrepreneurship Sector</span><img src="sector-logo.webp" alt="Damanhour University, Innovation and Entrepreneurship Sector" width="800" height="305" loading="lazy"></p></div>`;
document.getElementById('door').addEventListener('submit', async ev => {
  ev.preventDefault(); const f = new FormData(ev.target), b = ev.target.querySelector('button'), no = document.getElementById('no'), email = f.get('email').trim().toLowerCase();
  b.disabled = true; b.textContent = 'Signing in…'; no.textContent = '';
  let found;
  try {
    const accounts = await (await fetch(`accounts.json?v=${stamp}`)).json(), base = await crypto.subtle.importKey('raw', new TextEncoder().encode(email + '\n' + f.get('password').trim()), 'PBKDF2', false, ['deriveKey']);
    for (const a of accounts) {
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(a.salt), iterations: a.rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      try { found = JSON.parse(new TextDecoder().decode(await open(key, bytes(a.box)))); break; } catch { /* not this account */ }
    }
    if (!found) no.textContent = 'Wrong email or password';
    else { try { sessionStorage.setItem(KEEP, JSON.stringify(found)); } catch { /* private window */ } location.hash = ''; document.body.classList.remove('at-door'); return await enter(found); }
  } catch { no.textContent = 'This did not load. Check your connection and try again.'; }
  b.disabled = false; b.textContent = 'Sign in';
});
})();
