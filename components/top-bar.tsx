"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ScaleLogo } from "@/components/scale-logo";

const TABS = [
  { href: "/comercial", label: "Comercial" },
  { href: "/marketing", label: "Marketing" },
] as const;

function SignOutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function TopBar({ userEmail, children }: { userEmail: string | null; children?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/auth/signout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-1 pb-1">
      <div className="flex flex-wrap items-center gap-8">
        <ScaleLogo />

        <nav className="flex items-center gap-1 rounded-full border border-white/[0.06] bg-surface-solid p-1">
          {TABS.map((tab) => {
            const active = pathname?.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={
                  "rounded-full px-4 py-1.5 text-[13.5px] font-medium transition-colors duration-200 " +
                  (active ? "bg-white text-ink-strong" : "text-secondary hover:bg-white/[0.06] hover:text-primary")
                }
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5">{children}</div>
        {userEmail && (
          <div className="hidden items-center gap-2 rounded-full border border-white/[0.06] bg-surface-solid py-1 pl-1 pr-3.5 md:flex">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-primary text-[11px] font-medium text-white">
              {userEmail[0]?.toUpperCase()}
            </span>
            <span className="text-[12px] text-secondary">{userEmail}</span>
          </div>
        )}
        <button
          onClick={handleSignOut}
          aria-label="Sair"
          title="Sair"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.06] bg-surface-solid text-secondary transition-colors duration-200 hover:border-white/[0.12] hover:text-primary"
        >
          <SignOutIcon />
        </button>
      </div>
    </div>
  );
}
