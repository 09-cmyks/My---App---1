// 휴대폰에서 "홈 화면에 추가"를 누르면 쓰는 앱 정보(웹 앱 매니페스트)입니다.
// 홈 화면 아이콘 이름, 아이콘 그림, 열었을 때 주소창 없이 앱처럼 보일지 등을 정합니다.

import type { MetadataRoute } from "next";
import { siteDescription, siteTitle } from "@/data/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteTitle,
    short_name: "훈련 기록장", // 홈 화면 아이콘 아래에 보이는 짧은 이름
    description: siteDescription,
    start_url: "/",
    display: "standalone", // 주소창 없이 앱처럼 열립니다.
    background_color: "#f5f5f4",
    theme_color: "#0f766e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        // 안드로이드가 아이콘을 동그랗게 잘라도 그림이 잘리지 않는 판
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
