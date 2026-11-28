"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "@prisma/client";

export interface NavUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

interface AppShellProps {
  user: NavUser;
  alertCount?: number;
  children: React.ReactNode;
}

export function AppShell({ user, alertCount = 0, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const navItems = [
    { href: "/", label: "Dashboard" },
    { href: "/subscriptions", label: "Subscriptions" },
    { href: "/invoices", label: "Invoices" },
    ...(user.role === "BILLING_ADMIN"
      ? [{ href: "/bulk-billing", label: "Bulk Billing" }]
      : []),
    { href: "/alerts", label: "Alerts", badge: alertCount },
  ];

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/" className="text-base font-semibold text-slate-900">
              Subscription Billing
            </Link>
            <nav className="flex flex-wrap items-center gap-1" aria-label="Primary">
              {navItems.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <span>{item.label}</span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                          active ? "bg-rose-500 text-white" : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right text-xs">
              <div className="font-medium text-slate-900">{user.name}</div>
              <div className="text-slate-500">
                {user.role === "BILLING_ADMIN" ? "Billing Admin" : "Account Manager"}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
