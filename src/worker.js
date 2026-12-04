// AI coach on Cloudflare Workers AI. On the free plan it stops at the daily limit instead of charging.
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const json = (reply, status = 200) => Response.json({ reply }, { status });
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/vosk/model.tar.gz') return model(req, env);
    if (path !== '/api/coach') return env.ASSETS.fetch(req);
    if (req.method !== 'POST') return json('Send a question.', 405);
    try {
      const { question, stats } = await req.json();
      if (!question) return json('Send a question.', 400);
      const out = await env.AI.run(MODEL, { max_tokens: 300, messages: [
        { role: 'system', content: 'You are a short, honest flash mental math coach. Scores: ' + JSON.stringify(stats ?? []).slice(0, 3000) },
        { role: 'user', content: String(question).slice(0, 1000) },
      ] });
      return json(out.response);
    } catch { return json('The coach is unavailable right now. The free daily limit may be used up.', 503); }
  },
};

// The voice model is too big for one Cloudflare file (25 MB), so it is stored in two parts and joined here.
export const PARTS = ['/vosk/model.part0', '/vosk/model.part1'];
async function model(req, env) {
  const parts = await Promise.all(PARTS.map(p => env.ASSETS.fetch(new Request(new URL(p, req.url)))));
  if (parts.some(r => !r.ok)) return new Response('Voice model missing', { status: 404 });
  const { readable, writable } = new TransformStream();
  (async () => {
    try { for (const r of parts) await r.body.pipeTo(writable, { preventClose: true }); await writable.close(); }
    catch (e) { await writable.abort(e).catch(() => {}); }
  })();
  return new Response(readable, { headers: { 'content-type': 'application/gzip', 'cache-control': 'public, max-age=31536000, immutable' } });
}
