/* The devices of the demo (Nursovolt and others) are encrypted files, like the cases. Their pages live under device/, which does not exist on the
   site: this worker asks an open, signed-in demo page for each file. No signed-in page, no device. So a copied device link opens the demo's door. */
const ROOT = new URL('./', self.location).href, HERE = ROOT + 'device/';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));
self.addEventListener('fetch', ev => {
  if (!ev.request.url.startsWith(HERE)) return;
  if (ev.request.destination === 'document') return ev.respondWith(Response.redirect(ROOT, 302));  // opened alone, not in our frame
  ev.respondWith(answer(ev.request));
});
const ask = (page, path) => new Promise(done => { const line = new MessageChannel(); line.port1.onmessage = m => done(m.data); setTimeout(done, 20000); page.postMessage({ device: path }, [line.port2]); });
async function answer(request) {
  const path = decodeURIComponent(new URL(request.url).pathname.slice(new URL(HERE).pathname.length));
  const pages = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => c.url.startsWith(ROOT) && !c.url.startsWith(HERE));
  const file = await new Promise(done => { if (!pages.length) return done(); let left = pages.length; pages.forEach(p => ask(p, path).then(f => { if (f) done(f); else if (!--left) done(); })); });
  if (!file) return new Response('Sign in to EGYDISPENSE and open this device from your course.', { status: 403 });
  const headers = { 'Content-Type': file.type, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Accept-Ranges': 'bytes' };
  const part = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || ''), size = file.bytes.byteLength;  // Safari asks for sounds in parts
  if (!part || +part[1] >= size) return new Response(file.bytes, { headers });
  const end = Math.min(part[2] ? +part[2] : size - 1, size - 1);
  return new Response(file.bytes.slice(+part[1], end + 1), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${part[1]}-${end}/${size}` } });
}
