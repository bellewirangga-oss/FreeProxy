const ALLOWED_MODELS = [
  "mimo-v2.6-flash-free",
  "deepseek-v4-flash-free",
  "nemotron-3-ultra-free",
  "north-mini-code-free",
  "mythomax"
];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Access-Control-Max-Age": "86400"
};

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }

  if (req.method !== "POST") {
    res.writeHead(405, { ...CORS, "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "Method not allowed" } }));
  }

  const apiKey = process.env.OPENCODE_KEY_1;
  if (!apiKey) {
    res.writeHead(500, { ...CORS, "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "Missing OPENCODE_KEY_1 in environment variables" } }));
  }

  let body = "";
  try {
    body = await new Promise((resolve, reject) => {
      let data = "";
      req.on("data", (chunk) => (data += chunk));
      req.on("end", () => resolve(data));
      req.on("error", reject);
    });
  } catch {
    res.writeHead(400, { ...CORS, "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "Invalid request body" } }));
  }

  let parsedBody = {};
  try {
    parsedBody = body ? JSON.parse(body) : {};
  } catch {
    res.writeHead(400, { ...CORS, "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: { message: "Malformed JSON body" } }));
  }

  if (!parsedBody.model) {
    parsedBody.model = "mimo-v2.6-flash-free";
  }

  try {
    const upstreamRes = await fetch("https://opencode.ai/zen/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify(parsedBody)
    });

    const isStream = Boolean(parsedBody.stream);
    if (isStream && upstreamRes.ok && upstreamRes.body) {
      res.writeHead(200, {
        ...CORS,
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive"
      });
      const reader = upstreamRes.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(decoder.decode(value, { stream: true }));
      }
      return res.end();
    }

    const text = await upstreamRes.text();
    const contentType = upstreamRes.headers.get("content-type") || "application/json";
    res.writeHead(upstreamRes.status, {
      ...CORS,
      "Content-Type": contentType,
      "Cache-Control": "no-store"
    });
    return res.end(text);
  } catch (err) {
    res.writeHead(502, { ...CORS, "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: { message: `Upstream request failed: ${err.message}` } }));
  }
}
