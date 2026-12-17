"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/Providers";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Moon,
  Sun,
  LogOut,
  LayoutDashboard,
  User,
  Menu,
  X,
  Settings,
  ChevronDown,
  ShieldCheck,
  ShieldAlert,
  Store,
  Pill,
  PhoneCall,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import LocaleToggle from "@/components/LocaleToggle";
import { Avatar } from "@/components/ui/Feedback";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  /** Also treat nested routes (e.g. /chat/abc) as active. */
  prefix?: boolean;
}

/**
 * The navigation is intentionally short. These are the jobs people arrive to
 * do: find a medicine, find a pharmacy, join the network, or manage an
 * account. Everything else belongs in the footer or account menu.
 */
export default function Navbar() {
  const { data: session, status, signOut } = useSession();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);

  const role = session?.user.role;
  const isSignedIn = status === "authenticated";
  const isAdmin = role === "ADMIN";
  const dashboardHref =
    role === "PHARMACY" ? "/dashboard/pharmacy" : role === "ADMIN" ? "/admin" : "/dashboard/patient";

  const primaryLinks: NavItem[] = isSignedIn
    ? role === "ADMIN"
      ? [
          { href: dashboardHref, label: t("nav.admin") },
          { href: "/chat", label: t("nav.messages"), prefix: true },
          { href: "/medicines", label: t("nav.medicines") },
        ]
      : role === "PHARMACY"
        ? [
            { href: dashboardHref, label: t("nav.dashboard") },
            { href: "/chat", label: t("nav.messages"), prefix: true },
            { href: "/medicines", label: t("nav.medicines") },
            { href: "/pharmacies", label: t("nav.pharmacies"), prefix: true },
          ]
        : [
            { href: "/", label: t("nav.findMedicines") },
            { href: "/medicines", label: t("nav.medicines") },
            { href: "/pharmacies", label: t("nav.pharmacies"), prefix: true },
            { href: "/chat", label: t("nav.messages"), prefix: true },
          ]
    : [
        { href: "/", label: t("nav.findMedicines") },
        { href: "/medicines", label: t("nav.medicines") },
        { href: "/pharmacies", label: t("nav.pharmacies"), prefix: true },
      ];

  const accountLinks: NavItem[] = [
    { href: "/profile", label: t("nav.profile") },
    { href: "/settings", label: t("nav.settings") },
  ];

  // Only elevate the bar once the page has actually scrolled — a permanent
  // shadow on a static header reads as "modal", not as chrome.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        setScrolled(window.scrollY > 8);
        frame = 0;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const closeAll = useCallback(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, []);

  // Route changes close every transient surface immediately.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (menuOpen) {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
      if (mobileOpen) {
        setMobileOpen(false);
        mobileButtonRef.current?.focus();
      }
    }
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (menuOpen && menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen, mobileOpen]);

  const isActive = (item: NavItem) =>
    item.prefix ? pathname.startsWith(item.href) : pathname === item.href;

  const renderPrimaryLinks = (variant: "desktop" | "mobile") =>
    primaryLinks.map(({ href, label, prefix }) => {
      const active = isActive({ href, label, prefix });
      return (
        <Link
          key={href}
          href={href}
          onClick={closeAll}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
            variant === "mobile" && "w-full justify-start px-3 py-3 text-[0.9375rem]",
            active ? "text-accent" : "text-fg-muted hover:text-fg"
          )}
        >
          {label}
          {variant === "desktop" && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-accent transition-opacity",
                active ? "opacity-100" : "opacity-0 group-hover:opacity-40"
              )}
            />
          )}
        </Link>
      );
    });

  const accountIcon = (href: string): LucideIcon => {
    if (href === "/profile") return User;
    if (href === "/settings") return Settings;
    return ShieldCheck;
  };

  const renderAccountLinks = () =>
    accountLinks.map(({ href, label }) => {
      const Icon = accountIcon(href);
      return (
        <Link
          key={href}
          href={href}
          onClick={closeAll}
          aria-current={isActive({ href, label }) ? "page" : undefined}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          <Icon className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
          {label}
        </Link>
      );
    });

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-accent-fg"
      >
        {t("nav.skipToContent")}
      </a>

      <header
        className={cn(
          "sticky top-0 z-50 border-b transition-[box-shadow,background-color] duration-200",
          scrolled
            ? "border-line bg-surface/95 shadow-card backdrop-blur-xl"
            : "border-transparent bg-surface/90 backdrop-blur-md"
        )}
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="container-app flex h-16 items-center gap-4 !px-4">
          <Link
            href="/"
            aria-label={`PharmaConnect — ${t("nav.findMedicines")}`}
            className="group flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg shadow-xs transition-transform duration-300 ease-spring group-hover:-rotate-3 group-hover:scale-105 motion-reduce:transition-none">
              <Pill className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-semibold tracking-tight text-fg">
              PharmaConnect
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label={t("nav.primary")}>
            {renderPrimaryLinks("desktop")}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <Link
              href="/emergency"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10 lg:inline-flex"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              {t("nav.emergency")}
            </Link>

            {!isSignedIn && (
              <Link
                href="/for-pharmacies"
                className={cn(buttonClasses({ variant: "outline", size: "sm" }), "hidden lg:inline-flex")}
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                {t("nav.forPharmacies")}
              </Link>
            )}

            <LocaleToggle className="h-9 w-9 justify-center px-0 lg:w-auto lg:justify-start lg:px-2" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t("nav.themeLight") : t("nav.themeDark")}
              title={theme === "dark" ? t("nav.themeLight") : t("nav.themeDark")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {isSignedIn ? (
              <div className="relative" ref={menuRef}>
                <button
                  ref={menuButtonRef}
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  aria-expanded={menuOpen}
                  aria-controls="nav-account-menu"
                  className="ml-0.5 flex items-center gap-1 rounded-full p-0.5 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  <Avatar name={session?.user.name ?? "User"} size="sm" />
                  <ChevronDown
                    className={cn(
                      "hidden h-3.5 w-3.5 text-fg-subtle transition-transform duration-200 sm:block",
                      menuOpen && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                  <span className="sr-only">{t("nav.accountMenu")}</span>
                </button>

                {menuOpen && (
                  <div
                    id="nav-account-menu"
                    className="absolute right-0 z-50 mt-2 w-60 origin-top-right overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-overlay animate-scaleIn motion-reduce:animate-none"
                  >
                    <div className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                      <Avatar name={session?.user.name ?? "User"} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-fg">
                          {session?.user.name}
                        </p>
                        <p className="truncate text-xs text-fg-subtle">{session?.user.email}</p>
                      </div>
                    </div>
                    <div className="my-1.5 h-px bg-line" role="none" />
                    {role === "PATIENT" && (
                      <Link
                        href={dashboardHref}
                        onClick={closeAll}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-fg transition-colors hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                      >
                        <LayoutDashboard className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                        {t("nav.dashboard")}
                      </Link>
                    )}
                    {renderAccountLinks()}
                    <div className="my-1.5 h-px bg-line" role="none" />
                    <button
                      type="button"
                      onClick={() => void signOut({ callbackUrl: "/" })}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t("nav.signOut")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link href="/login" className="buttonBase">
                  {t("nav.login")}
                </Link>
                <Link href="/register" className={buttonClasses({ size: "sm" })}>
                  {t("nav.signup")}
                </Link>
              </div>
            )}

            <button
              ref={mobileButtonRef}
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="ml-0.5 flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring lg:hidden"
              aria-label={mobileOpen ? t("nav.closeMenu") : t("nav.toggleMenu")}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            id="mobile-menu"
            className="relative z-50 overflow-hidden border-b border-line bg-surface shadow-overlay animate-slideUp motion-reduce:animate-none lg:hidden"
          >
            <nav
              aria-label={t("nav.mobileMenu")}
              className="mx-auto flex max-h-[70dvh] w-full max-w-6xl flex-col gap-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4"
            >
                {renderPrimaryLinks("mobile")}

                <Link
                  href="/emergency"
                  onClick={closeAll}
                  className="flex items-center gap-2 rounded-lg px-3 py-3 text-[0.9375rem] font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  {t("nav.emergency")}
                </Link>

                {!isSignedIn && (
                  <Link
                    href="/for-pharmacies"
                    onClick={closeAll}
                    className="mt-2 flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-3 text-[0.9375rem] font-semibold text-fg transition-colors hover:border-line-strong hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                  >
                    <Store className="h-4 w-4 text-accent" aria-hidden="true" />
                    {t("nav.forPharmacies")}
                  </Link>
                )}

                {isSignedIn && (
                  <div className="mt-4 border-t border-line pt-4">
                    <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
                      {session?.user.name}
                    </p>
                    {role === "PATIENT" && (
                      <Link
                        href={dashboardHref}
                        onClick={closeAll}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                      >
                        <LayoutDashboard className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                        {t("nav.dashboard")}
                      </Link>
                    )}
                    {renderAccountLinks()}
                    <button
                      type="button"
                      onClick={() => void signOut({ callbackUrl: "/" })}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t("nav.signOut")}
                    </button>
                  </div>
                )}

                {!isSignedIn && (
                  <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row">
                    <Link href="/login" className={buttonClasses({ variant: "secondary", block: true })}>
                      {t("nav.login")}
                    </Link>
                    <Link href="/register" className={buttonClasses({ block: true })}>
                      {t("nav.signup")}
                    </Link>
                  </div>
                )}

              </nav>
          </div>
        )}
      </header>
    </>
  );
}

const buttonBase =
  "inline-flex h-8 items-center justify-center rounded-lg px-3 text-sm font-semibold text-fg-muted " +
  "transition-colors hover:bg-surface-sunken hover:text-fg " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
