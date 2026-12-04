// AI coach on Cloudflare Workers AI. On the free plan it stops at the daily limit instead of charging.
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const json = (reply, status = 200) => Response.json({ reply }, { status });
export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/api/coach') return env.ASSETS.fetch(req);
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
