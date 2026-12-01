// Cloudflare Worker: pulls Readwise Books data once an hour (Cron Trigger), stores the
// page payload in KV, and serves it plus the browser renderer.
//
// Bindings (see wrangler.toml):
//   READING          KV namespace
//   READWISE_TOKEN   secret — Readwise personal access token (https://readwise.io/access_token)
//   REFRESH_KEY      secret — any random string; protects POST /refresh
//   ALLOWED_ORIGINS  var — comma-separated origins allowed to fetch reading.json.
//                    Supports a leading wildcard like https://*.bearblog.dev
//   TIMEZONE         var — IANA zone used for "today", month and day buckets
import { buildPayload, makeApi, TZ } from "./build.js";
import RENDERER from "./reading.client.js"; // imported as text (see [[rules]] in wrangler.toml)

const KEY = "reading.json";

function originMatcher(list) {
  const pats = String(list || "").split(",").map(s => s.trim()).filter(Boolean).map(o => {
    if (o === "*") return /^.*$/;
    const esc = o.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*|\*/g, "[a-z0-9-]+");
    return new RegExp(`^${esc}$`, "i");
  });
  return o => pats.some(r => r.test(o));
}

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const list = env.ALLOWED_ORIGINS || "*";
  const ok = originMatcher(list)(origin);
  const fallback = list.split(",")[0].trim().replace("*", "") || "*";
  return {
    "Access-Control-Allow-Origin": list.trim() === "*" ? "*" : ok ? origin : fallback,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

async function refresh(env) {
  if (!env.READWISE_TOKEN) throw new Error("READWISE_TOKEN not set");
  const data = await buildPayload(makeApi(env.READWISE_TOKEN), { tz: env.TIMEZONE || TZ });
  await env.READING.put(KEY, JSON.stringify(data));
  await env.READING.put("last_refresh", JSON.stringify({ ok: true, at: data.generated_at }));
  return data;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req, env) });

    if (url.pathname === "/reading.json") {
      const body = await env.READING.get(KEY);
      if (!body) return Response.json({ error: "no data yet — POST /refresh first" }, { status: 503, headers: cors(req, env) });
      return new Response(body, {
        headers: { ...cors(req, env), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=600" },
      });
    }

    if (url.pathname === "/reading.js") {
      return new Response(RENDERER, {
        headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (url.pathname === "/refresh" && req.method === "POST") {
      const key = req.headers.get("X-Refresh-Key");
      if (!env.REFRESH_KEY || key !== env.REFRESH_KEY) return new Response("forbidden", { status: 403 });
      try {
        const d = await refresh(env);
        return Response.json({ ok: true, generated_at: d.generated_at });
      } catch (e) {
        return Response.json({ ok: false, error: String(e.message || e) }, { status: 500 });
      }
    }

    if (url.pathname === "/status") {
      const s = await env.READING.get("last_refresh");
      return new Response(s || "{}", { headers: { "Content-Type": "application/json", ...cors(req, env) } });
    }

    return new Response("Readwise reading data. GET /reading.json · /reading.js · /status\n", { headers: { "Content-Type": "text/plain" } });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      refresh(env).catch(e =>
        env.READING.put("last_refresh", JSON.stringify({ ok: false, at: new Date().toISOString(), error: String(e.message || e) }))
      )
    );
  },
};
