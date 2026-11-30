// Jelszóvédelem az /ugyfeleknek/ alatti oldalakhoz (Vercel Routing Middleware).
// A jelszó NEM itt van: a Vercel projekt KATA_JELSZO környezeti változójából jön.
export const config = { matcher: ['/ugyfeleknek', '/ugyfeleknek/:path*'] };

const COOKIE = 'adoflow_ugyfel';
const enc = new TextEncoder();

async function token(secret) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('adoflow-ugyfel-v1'));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function page(error) {
  const html = `<!doctype html><html lang="hu"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Ügyfeleknek · adóflow</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts.css">
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f9;color:#17233f;font-family:"Source Sans 3","Segoe UI",Arial,sans-serif;padding:16px;box-sizing:border-box}
form{background:#fff;border:1px solid #d7dde8;border-radius:12px;padding:28px 24px;max-width:380px;width:100%;display:grid;gap:14px;box-sizing:border-box}
a.logo{font-family:"Source Serif 4",Georgia,serif;font-size:1.4rem;font-weight:600;color:#17233f;text-decoration:none}
a.logo span{color:#2c4a86}
h1{font-family:"Source Serif 4",Georgia,serif;font-size:1.35rem;font-weight:600;margin:0}
p{margin:0;color:#56607a;line-height:1.5}
label{display:grid;gap:6px;font-weight:600}
input{font:inherit;font-size:1rem;padding:10px 12px;border:1px solid #d7dde8;border-radius:8px;background:#f4f6f9;color:#17233f}
button{font:inherit;font-weight:600;padding:11px 16px;border-radius:8px;border:1px solid #52b8ad;background:#6ccac0;color:#0c2a33;cursor:pointer}
button:hover{background:#52b8ad}
.err{color:#a43a2f;font-weight:600}
</style></head><body>
<form method="post">
<a class="logo" href="/">adó<span>flow</span></a>
<h1>Csak ügyfeleimnek</h1>
<p>Ez az oldal a szerződéses ügyfeleimnek szól. Írd be a jelszót, amit e-mailben küldtem.</p>
${error ? '<p class="err">Ez nem a jó jelszó. Nézd meg még egyszer az e-mailt.</p>' : ''}
<label>Jelszó<input type="password" name="jelszo" autocomplete="current-password" autocapitalize="characters" required autofocus></label>
<button type="submit">Belépés</button>
<p style="font-size:.9rem">Nincs meg a jelszó? Írj: <a href="mailto:olahalexandra97@gmail.com">olahalexandra97@gmail.com</a></p>
</form></body></html>`;
  return new Response(html, {
    status: 401,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
  });
}

export default async function middleware(request) {
  const secret = process.env.KATA_JELSZO;
  if (!secret) return new Response('Az oldal jelenleg nem érhető el.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const good = await token(secret);

  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (cookie && same(cookie.slice(COOKIE.length + 1), good)) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  if (request.method === 'POST') {
    let given = '';
    try { given = String((await request.formData()).get('jelszo') || '').trim(); } catch (e) {}
    if (given && same(await token(given), good)) {
      const url = new URL(request.url);
      return new Response(null, {
        status: 303,
        headers: {
          location: url.pathname + url.search,
          'set-cookie': `${COOKIE}=${good}; Path=/ugyfeleknek; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
          'cache-control': 'no-store'
        }
      });
    }
    return page(true);
  }
  return page(false);
}
