import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Похожее — поиск похожих видео на YouTube",
  description:
    "Добавьте от 3 до 10 видео с YouTube и получите до 100 реальных похожих рекомендаций с фильтром по просмотрам. Без регистрации и API-ключа.",
  applicationName: "Похожее",
  openGraph: {
    title: "Похожее — находи, что посмотреть дальше",
    description:
      "Живые рекомендации YouTube по нескольким видео. До 100 находок и фильтр по просмотрам.",
    locale: "ru_RU",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
