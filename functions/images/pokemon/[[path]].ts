function guessContentType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

async function fetchSprite(rel: string, contentType: string): Promise<Response> {
  const upstreams = [
    `https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/beta/images/pokemon/${rel}`,
    `https://pokerogue.net/images/pokemon/${rel}`,
  ];

  let lastStatus = 502;
  for (const upstream of upstreams) {
    try {
      const res = await fetch(upstream, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        cf: { cacheTtl: 2592000, cacheEverything: true },
      });
      if (res.ok) {
        const headers = new Headers();
        headers.set("Content-Type", contentType);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Cache-Control", "public, max-age=2592000, immutable");
        const etag = res.headers.get("etag");
        if (etag) headers.set("ETag", etag);
        return new Response(res.body, { status: 200, headers });
      }
      lastStatus = res.status;
    } catch {
      // fallback to next upstream
    }
  }

  return new Response("Pokemon sprite not found", {
    status: lastStatus,
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
  });
}

export const onRequest: PagesFunction = async (context) => {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const url = new URL(request.url);
  const prefix = "/images/pokemon/";
  const rel = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : "";
  if (!rel) {
    return new Response("Not Found", { status: 404 });
  }

  const ct = guessContentType(url.pathname);
  const resp = await fetchSprite(rel, ct);
  if (request.method === "HEAD") {
    return new Response(null, { status: resp.status, headers: resp.headers });
  }
  return resp;
};