"use client";

import { Alert, Button, Input } from "@belajargratis/ui";
import { useState, type FormEvent } from "react";

export function LoginForm({ nextPath }: { readonly nextPath: string }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });

      if (!response.ok) {
        setError(response.status === 403 ? "Akun ini tidak dapat masuk saat ini." : "Email atau kata sandi tidak sesuai.");
        setLoading(false);
        return;
      }

      globalThis.location.assign(nextPath);
    } catch {
      setError("Tidak dapat terhubung ke layanan. Periksa koneksi Anda dan coba lagi.");
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="nama@sekolah.id"
        required
        disabled={loading}
      />
      <Input
        label="Kata sandi"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Masukkan kata sandi"
        required
        disabled={loading}
      />
      <Button type="submit" size="lg" loading={loading}>Masuk ke dashboard</Button>
    </form>
  );
}
