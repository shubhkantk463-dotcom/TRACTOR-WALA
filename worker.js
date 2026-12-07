/* =============================================================
   TRACTOR WALA — Cloudflare Worker (static assets)
   यह सिर्फ़ तुकटा है: repo का index.html (पूरा ऐप) serve करता है।
   ============================================================= */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
