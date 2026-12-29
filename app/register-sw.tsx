"use client";

// 인터넷이 없어도 앱이 열리도록 public/sw.js를 브라우저에 등록합니다. 화면에는 아무것도 보이지 않습니다.

import { useEffect } from "react";

export function RegisterServiceWorker() {
  useEffect(() => {
    // 개발 중(npm run dev)에는 고친 화면이 바로 보이도록 등록하지 않습니다.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch((error) => console.error("서비스 워커 등록 실패", error));
  }, []);
  return null;
}
