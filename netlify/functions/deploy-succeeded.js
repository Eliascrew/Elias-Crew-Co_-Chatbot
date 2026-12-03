// netlify/functions/deploy-succeeded.js
// After each successful production deploy, tell IndexNow (Bing, etc.) about pages
// whose <lastmod> in sitemap.xml is within the last 3 days.

const SITE = "https://eliascrew.com";
const KEY = "bda2c2ca2f3f8bc5d97ea1c0f08d0c1a";

exports.handler = async (event) => {
  try {
    let context = "production";
    try { context = JSON.parse(event.body || "{}")?.payload?.context || "production"; } catch (_) {}
    if (context !== "production") return { statusCode: 200, body: "skip: " + context };

    const xml = await (await fetch(SITE + "/sitemap.xml", { cache: "no-store" })).text();
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const urlList = [];
    for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = (m[1].match(/<loc>([^<]+)<\/loc>/) || [])[1];
      const mod = (m[1].match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
      if (loc && mod && Date.parse(mod) >= cutoff) urlList.push(loc.trim());
    }
    if (!urlList.length) { console.log("IndexNow: nothing recently changed"); return { statusCode: 200, body: "nothing to send" }; }

    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: "eliascrew.com", key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
    });
    console.log("IndexNow:", res.status, urlList.length, "URLs", urlList.join(" "));
    return { statusCode: 200, body: "sent " + urlList.length };
  } catch (err) {
    console.log("IndexNow error:", err && err.message);
    return { statusCode: 200, body: "error logged" };
  }
};
