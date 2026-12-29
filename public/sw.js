// 인터넷이 없어도 앱이 열리게 하는 파일(서비스 워커)입니다.
// 화면을 그리는 데 필요한 파일만 폰에 보관합니다. 훈련 기록과 로그인 정보는 다루지 않습니다.

const CACHE = "app-v1";
const EXTRA = ["/trail-bg.webp"];
const WAIT_MS = 4000; // 신호가 약할 때 이만큼 기다린 뒤 보관해 둔 화면을 엽니다.

// 화면(HTML)과 그 화면이 쓰는 파일을 한 벌로 보관합니다.
// 하나라도 못 받으면 예전 것을 그대로 두어, 반쪽짜리 화면이 열리지 않게 합니다.
async function savePage(response) {
  const html = await response.clone().text();
  const files = [
    ...new Set([...(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? []), ...EXTRA]),
  ];
  const cache = await caches.open(CACHE);
  await Promise.all(
    files.map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file);
    }),
  );
  await cache.put("/", response);

  // 지난 판에서만 쓰던 파일은 지웁니다.
  const keep = new Set(["/", ...files].map((file) => new URL(file, self.location.origin).href));
  for (const request of await cache.keys()) {
    if (!keep.has(request.url)) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch("/", { cache: "no-cache" });
      if (!response.ok) throw new Error("첫 화면을 받지 못했습니다.");
      await savePage(response);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Supabase처럼 다른 주소로 가는 요청은 건드리지 않습니다.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && url.pathname === "/") {
    // 화면: 인터넷이 되면 늘 최신 것을, 안 되면 보관해 둔 것을 엽니다.
    const network = fetch(request);
    event.waitUntil(
      network
        .then((response) => (response.ok ? savePage(response.clone()) : undefined))
        .catch(() => {}),
    );
    event.respondWith(
      (async () => {
        const saved = await caches.match("/");
        if (!saved) return network;
        const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), WAIT_MS));
        return Promise.race([network.catch(() => saved), timeout]);
      })(),
    );
  } else if (url.pathname.startsWith("/_next/static/") || EXTRA.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
  }
});
