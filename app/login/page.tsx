"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ScaleLogo } from "@/components/scale-logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError("E-mail ou senha inválidos.");
      setPending(false);
      return;
    }

    router.replace("/comercial");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="relative w-full max-w-sm overflow-hidden rounded-card border border-white/[0.06] bg-surface-solid p-8">
        <div className="mb-8 flex flex-col items-center gap-3">
          <ScaleLogo size="lg" />
          <h1 className="text-lg font-medium text-primary">Dashboard comercial</h1>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-[13px] text-secondary">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-full border border-white/[0.08] bg-bg-secondary px-4 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent-light"
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-[13px] text-secondary">
              Senha
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-full border border-white/[0.08] bg-bg-secondary px-4 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent-light"
            />
          </div>

          {error && (
            <p className="rounded-[12px] bg-status-critical/15 px-4 py-2.5 text-sm text-status-critical-light">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="mt-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-ink-strong transition-colors hover:bg-white/85 disabled:opacity-60"
          >
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-muted">
          Acesso por convite. Fale com o administrador do time se precisar de uma conta.
        </p>
      </div>
    </main>
  );
}
