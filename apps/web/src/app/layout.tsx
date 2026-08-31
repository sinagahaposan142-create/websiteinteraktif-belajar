import { ToastProvider } from "@belajargratis/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  description: "Platform pembelajaran interaktif untuk siswa, guru, orang tua, dan sekolah.",
  title: {
    default: "BelajarGratis",
    template: "%s · BelajarGratis",
  },
};

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="id">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
