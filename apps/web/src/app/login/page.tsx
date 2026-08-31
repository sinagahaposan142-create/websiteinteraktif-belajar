import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandMark } from "@/features/dashboard/components/brand-mark";
import { getCurrentSession } from "@/server/auth/current-session";

import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Masuk" };

function safeNextPath(value: string | string[] | undefined): string {
  if (typeof value !== "string" || /[\\\u0000-\u001F\u007F]/.test(value)) {
    return "/dashboard";
  }

  try {
    const base = new URL("https://belajargratis.local");
    const candidate = new URL(value, base);
    if (candidate.origin !== base.origin || !candidate.pathname.startsWith("/")) {
      return "/dashboard";
    }
    return `${candidate.pathname}${candidate.search}${candidate.hash}`;
  } catch {
    return "/dashboard";
  }
}

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly next?: string | string[] }>;
}) {
  const nextPath = safeNextPath((await searchParams).next);
  if (await getCurrentSession()) redirect(nextPath);

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <a href="/" className="auth-card__brand"><BrandMark /></a>
        <h1 id="login-title">Selamat datang kembali</h1>
        <p className="auth-card__lead">Masuk untuk membuka dashboard sesuai peran dan melanjutkan perjalanan belajar.</p>
        <LoginForm nextPath={nextPath} />
        <p className="auth-card__footer">Akun baru dapat dibuat melalui endpoint registrasi. UI registrasi akan hadir pada phase produk berikutnya.</p>
      </section>
    </main>
  );
}
