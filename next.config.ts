import type { NextConfig } from "next";

// Next.js가 바깥으로 보내는 익명 사용 통계(텔레메트리)를 이 프로젝트에서는 끕니다.
// 설명: https://nextjs.org/telemetry
process.env.NEXT_TELEMETRY_DISABLED = "1";

const nextConfig: NextConfig = {
  // 이 수업에서는 Cache Components를 쓰지 않습니다. 켜지 마세요.
  // (켜면 데이터를 읽는 화면마다 규칙이 하나 더 생기고, 빠뜨리면 빌드가 실패합니다.)
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
