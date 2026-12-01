async function proxyWithFallback(urls: string[], contentTypeHint?: string): Promise<Response> {
  let lastRes: Response | null = null;
  for (const upstream of urls) {
    try {
      const res = await fetch(upstream, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        cf: { cacheTtl: 604800, cacheEverything: true },
      });
      if (res.ok) {
        const headers = new Headers(res.headers);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Cache-Control", "public, max-age=604800, immutable");
        if (contentTypeHint && (!headers.get("content-type") || headers.get("content-type")?.includes("text/plain"))) {
          headers.set("Content-Type", contentTypeHint);
        }
        return new Response(res.body, { status: 200, headers });
      }
      lastRes = res;
    } catch {
      // try next mirror
    }
  }
  return new Response(lastRes?.body ?? "Asset not found", {
    status: lastRes?.status ?? 502,
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}

function guessContentType(path: string): string | undefined {
  const lower = path.toLowerCase();
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".ogg") || lower.endsWith(".opus")) return "audio/ogg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".ttf")) return "font/ttf";
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (lower.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
  return undefined;
}

export const onRequestGet: PagesFunction = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const ct = guessContentType(path);

  // 1. 静态语言包：优先通过 Cloudflare Cache 命中，回源使用官方 pokerogue.net + GitHub Raw + jsDelivr 三重容灾
  if (path.startsWith("/locales/")) {
    const rel = path.slice("/locales/".length);
    return proxyWithFallback(
      [
        `https://pokerogue.net/locales/${rel}`,
        `https://raw.githubusercontent.com/pagefaultgames/pokerogue-locales/main/${rel}`,
        `https://cdn.jsdelivr.net/gh/pagefaultgames/pokerogue-locales@main/${rel}`,
      ],
      ct
    );
  }

  // 2. 游戏美术/音频/字体等 32,800+ 资源：优先从官方 pokerogue.net 边缘节点拉取（零并发限流），兜底 GitHub Raw 与 jsDelivr
  const assetPrefixes = [
    "/images/",
    "/audio/",
    "/battle-anims/",
    "/fonts/",
    "/logo128.png",
    "/logo512.png",
    "/manifest.webmanifest",
    "/service-worker.js",
    "/biome-bgm-loop-points.json",
    "/exp-sprites.json",
    "/starter-colors.json",
  ];
  if (assetPrefixes.some((p) => path === p || path.startsWith(p))) {
    const rel = path.replace(/^\/+/, "");
    return proxyWithFallback(
      [
        `https://pokerogue.net/${rel}`,
        `https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/beta/${rel}`,
        `https://cdn.jsdelivr.net/gh/pagefaultgames/pokerogue-assets@beta/${rel}`,
      ],
      ct
    );
  }

  // 3. 其余主程序 dist 静态文件通过 env.ASSETS.fetch 直接读取静态资产
  return env.ASSETS.fetch(request);
};