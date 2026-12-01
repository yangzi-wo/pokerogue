export const onRequestGet: PagesFunction = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // 1. 静态语言包代理至 pokerogue-locales@main（支持中英等全部语言）
  if (path.startsWith("/locales/")) {
    const rel = path.slice("/locales/".length);
    const upstream = `https://cdn.jsdelivr.net/gh/pagefaultgames/pokerogue-locales@main/${rel}`;
    const res = await fetch(upstream, { cf: { cacheTtl: 86400, cacheEverything: true } });
    const headers = new Headers(res.headers);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "public, max-age=86400");
    return new Response(res.body, { status: res.status, headers });
  }

  // 2. 游戏美术/音频/字体等 32,800+ 资源代理至 pokerogue-assets@beta，绕过 Pages 20,000 文件上限并保持同源加速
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
    const upstream = `https://cdn.jsdelivr.net/gh/pagefaultgames/pokerogue-assets@beta/${rel}`;
    const res = await fetch(upstream, { cf: { cacheTtl: 86400, cacheEverything: true } });
    const headers = new Headers(res.headers);
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "public, max-age=86400");
    return new Response(res.body, { status: res.status, headers });
  }

  // 3. 其余主程序 dist 静态文件通过 env.ASSETS.fetch 直接读取静态资产（严禁直接 fetch(request) 导致自身无限递归）
  return env.ASSETS.fetch(request);
};