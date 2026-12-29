import type { Metadata } from "next";
import { siteDescription, siteTitle } from "@/data/site";
import { RegisterServiceWorker } from "./register-sw";
import "./globals.css";

// 브라우저 탭에 보이는 제목과 설명
export const metadata: Metadata = {
  title: siteTitle,
  description: siteDescription,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-stone-50 text-stone-900">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
