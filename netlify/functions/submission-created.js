// netlify/functions/submission-created.js — runs automatically on every
// Netlify Forms submission (e.g. the "estimate-request" form on the contact page)
// and emails the details to Daniel (LEAD_EMAIL) via Resend.
// Uploaded photos arrive as objects { url, filename, type, size }: they are shown
// as links/thumbnails in the email and attached so they never expire.

const { sendEmail } = require("./lib/core.js");

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SKIP = new Set(["bot-field", "form-name", "ip", "user_agent", "referrer"]);
const isFile = (v) => v && typeof v === "object" && typeof v.url === "string";

exports.handler = async (event) => {
  let payload;
  try { payload = JSON.parse(event.body || "{}").payload || {}; } catch { return { statusCode: 400, body: "Bad JSON" }; }
  const data = payload.data || {};
  if (data["bot-field"]) return { statusCode: 200, body: "ignored" };

  const entries = Object.entries(data).filter(([k, v]) => !SKIP.has(k) && v !== "" && v != null);
  const photos = entries.filter(([, v]) => isFile(v)).map(([, v]) => v);
  const rows = entries.filter(([, v]) => !isFile(v)).map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join("<br>");
  const photoHtml = photos.length
    ? `<p><b>Photos (${photos.length}, also attached):</b><br>` + photos.map((p, i) =>
        `<a href="${esc(p.url)}"><img src="${esc(p.url)}" alt="Photo ${i + 1}" width="240" style="margin:4px;border-radius:6px"></a>`).join("") + `</p>`
    : "";
  const attachments = photos.map((p, i) => ({ path: p.url, filename: p.filename || `photo-${i + 1}.jpg` }));

  const who = [data.first_name, data.last_name].filter(Boolean).join(" ") || data.name || payload.email || "website visitor";
  const subject = `New estimate request: ${who}${photos.length ? ` (${photos.length} photo${photos.length > 1 ? "s" : ""})` : ""}`;
  const html = `<h2>New estimate request</h2><p>${rows || "(no fields)"}</p>${photoHtml}<p style="color:#888">Form: ${esc(payload.form_name || "")}</p>`;

  let ok = await sendEmail(subject, html, attachments);
  if (!ok && attachments.length) ok = await sendEmail(subject, html); // photos still linked in the email if attaching fails
  if (!ok) console.error("Estimate email not sent — check RESEND_API_KEY / LEAD_EMAIL");
  return { statusCode: 200, body: ok ? "sent" : "not sent" };
};
