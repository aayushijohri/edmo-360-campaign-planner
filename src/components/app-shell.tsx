"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  LayoutGrid,
  Folder,
  Plus,
  Image as ImageIcon,
  ShieldCheck,
  Activity,
  LogOut,
  Menu,
  X,
  GraduationCap,
} from "lucide-react";
import type { AppUser } from "@/lib/types/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  user: AppUser;
  children: React.ReactNode;
}

const MARKETING_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/briefs", label: "Campaigns", icon: Folder },
  { href: "/briefs/new", label: "Create Campaign", icon: Plus },
  { href: "/launches", label: "Asset Studio", icon: ImageIcon, match: "/assets" },
  { href: "/audit-logs", label: "Activity History", icon: Activity },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function getBreadcrumb(pathname: string): Array<{ label: string; href?: string }> {
  const items: Array<{ label: string; href?: string }> = [
    { label: "Workspace", href: "/dashboard" },
  ];
  if (pathname === "/dashboard") {
    items.push({ label: "Dashboard" });
  } else if (pathname === "/briefs") {
    items.push({ label: "Campaigns" });
  } else if (pathname === "/briefs/new") {
    items.push({ label: "Campaigns", href: "/briefs" });
    items.push({ label: "New event brief" });
  } else if (pathname.startsWith("/briefs/")) {
    items.push({ label: "Campaigns", href: "/briefs" });
    if (pathname.endsWith("/recommendations")) items.push({ label: "Channel recommendations" });
    else if (pathname.endsWith("/assets")) items.push({ label: "Asset Studio" });
    else if (pathname.endsWith("/preview")) items.push({ label: "Landing page preview" });
    else if (pathname.endsWith("/compliance")) items.push({ label: "Compliance" });
    else if (pathname.endsWith("/launch")) items.push({ label: "Final review" });
    else items.push({ label: "Event brief" });
  } else if (pathname === "/launches") {
    items.push({ label: "Launches" });
  } else if (pathname === "/audit-logs") {
    items.push({ label: "Activity" });
  }
  return items;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isMarketing = user.role === "marketing_user";
  const briefIdMatch = pathname.match(/^\/briefs\/([0-9a-f-]{36})/i);
  const activeBriefId = briefIdMatch?.[1] ?? null;

  const navItems = isMarketing
    ? [
        { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
        { href: "/briefs", label: "Campaigns", icon: Folder },
        { href: "/briefs/new", label: "Create Campaign", icon: Plus },
        {
          href: activeBriefId ? `/briefs/${activeBriefId}/assets` : "/briefs",
          label: "Asset Studio",
          icon: ImageIcon,
          isActive: pathname.endsWith("/assets"),
        },
        {
          href: activeBriefId ? `/briefs/${activeBriefId}/compliance` : "/briefs",
          label: "Compliance",
          icon: ShieldCheck,
          isActive: pathname.endsWith("/compliance"),
        },
        {
          href: "/audit-logs",
          label: "Activity History",
          icon: Activity,
          isActive: pathname === "/audit-logs" || pathname === "/launches",
        },
      ]
    : [];

  const breadcrumbs = getBreadcrumb(pathname);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function renderNavLink(item: (typeof navItems)[number], onClick?: () => void) {
    const active =
      item.isActive !== undefined
        ? item.isActive
        : item.href === "/dashboard"
          ? pathname === "/dashboard"
          : item.href === "/briefs/new"
            ? pathname === "/briefs/new"
            : item.href === "/briefs"
              ? pathname === "/briefs" ||
                (pathname.startsWith("/briefs/") &&
                  !pathname.endsWith("/assets") &&
                  !pathname.endsWith("/compliance") &&
                  pathname !== "/briefs/new")
              : pathname === item.href;

    const Icon = item.icon;
    return (
      <Link
        key={item.label}
        href={item.href}
        onClick={onClick}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",
          active
            ? "bg-navy-light text-white shadow-sm ring-1 ring-white/5"
            : "text-slate-300/85 hover:bg-navy-light/60 hover:text-white"
        )}
      >
        <Icon className={cn("h-4 w-4 shrink-0", active ? "text-gold" : "text-slate-400")} />
        <span>{item.label}</span>
      </Link>
    );
  }

  void MARKETING_NAV;

  return (
    <div className="min-h-screen flex bg-ivory text-navy-ink">
      {/* Desktop Midnight Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-[244px] lg:flex-col lg:fixed lg:inset-y-0 bg-navy text-white border-r border-navy-muted">
        <div className="px-5 pt-6 pb-5 space-y-5">
          {/* Brand mark */}
          <Link href="/dashboard" className="flex items-center gap-2.5 group">
            <svg
              width="32"
              height="32"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="8" fill="#13294B" />
              <circle
                cx="16"
                cy="16"
                r="9.5"
                stroke="#2563EB"
                strokeWidth="2.5"
                strokeDasharray="46 14"
                strokeLinecap="round"
                transform="rotate(-35 16 16)"
              />
              <path
                d="M16 9.5L22.5 13L16 16.5L9.5 13L16 9.5Z"
                fill="#FFFFFF"
              />
              <path
                d="M12.25 14.9V18.35C12.25 19.35 13.95 20.5 16 20.5C18.05 20.5 19.75 19.35 19.75 18.35V14.9"
                stroke="#14B8A6"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-sans font-bold tracking-[0.03em] text-lg text-white leading-none">
              EDMO
            </span>
            <span className="rounded bg-burgundy/25 border border-burgundy/40 px-1.5 py-0.5 text-[10px] font-semibold text-blue-200 tracking-wide">
              360
            </span>
          </Link>

          {/* Institution Workspace pill */}
          <div className="rounded-lg bg-navy-light border border-white/10 px-3.5 py-2.5 flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-navy-muted flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4 text-gold" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                Connected University
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                University workspace
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3.5 py-1 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400/80">
            Workspace
          </p>
          {navItems.map((item) => renderNavLink(item))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-full bg-navy-muted border border-white/10 flex items-center justify-center text-[11px] font-semibold text-gold shrink-0">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <p className="text-[10px] text-slate-400 truncate">
                {isMarketing ? "Marketing lead" : "Admissions advisor"}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-slate-300 hover:text-white hover:bg-navy-light h-8 px-2 text-xs"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            <LogOut className="h-3.5 w-3.5" />
            {signingOut ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-navy/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-[256px] bg-navy text-white flex flex-col z-10 shadow-2xl">
            <div className="flex items-center justify-between h-16 px-5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 32 32"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect width="32" height="32" rx="8" fill="#13294B" />
                  <circle
                    cx="16"
                    cy="16"
                    r="9.5"
                    stroke="#2563EB"
                    strokeWidth="2.5"
                    strokeDasharray="46 14"
                    strokeLinecap="round"
                    transform="rotate(-35 16 16)"
                  />
                  <path
                    d="M16 9.5L22.5 13L16 16.5L9.5 13L16 9.5Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M12.25 14.9V18.35C12.25 19.35 13.95 20.5 16 20.5C18.05 20.5 19.75 19.35 19.75 18.35V14.9"
                    stroke="#14B8A6"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="font-bold tracking-[0.03em] text-base">EDMO</span>
                <span className="rounded bg-burgundy/25 border border-burgundy/40 px-1.5 py-0.5 text-[10px] font-semibold text-blue-200">
                  360
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-md hover:bg-navy-light text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 px-3.5 py-4 space-y-1">
              {navItems.map((item) =>
                renderNavLink(item, () => setMobileOpen(false))
              )}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <p className="text-xs font-semibold truncate">{user.name}</p>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-slate-200 hover:bg-navy-light hover:text-white"
                onClick={handleSignOut}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[244px] flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 h-14 flex items-center justify-between px-4 sm:px-8 border-b border-ivory-border bg-ivory/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1.5 rounded-md hover:bg-ivory-subtle text-navy lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs truncate">
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="flex items-center gap-2">
                  {idx > 0 && <span className="text-muted-foreground/60">/</span>}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="text-muted-foreground hover:text-navy transition-colors"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-semibold text-navy truncate">
                      {crumb.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-burgundy-soft/80 border border-burgundy-border px-3 py-1 text-[11px] font-medium text-burgundy shrink-0">
            <span className="h-2 w-2 rounded-sm rotate-45 bg-burgundy/80" />
            <span className="hidden sm:inline">Simulation workspace</span>
            <span className="sm:hidden">Simulation</span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 lg:py-8 max-w-[1220px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
