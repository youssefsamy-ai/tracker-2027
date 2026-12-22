"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSettings } from "@/lib/hooks";
import { clearError, useErrorMessage } from "@/lib/notify";
import { hrefOf, SECTIONS, type Section } from "@/lib/sections";
import { ServiceWorker } from "./service-worker";

const MOBILE = ["", "islamic-practice", "academics", "opportunities"].map((slug) => SECTIONS.find((s) => s.slug === slug)!);
const MOBILE_LABELS: Record<string, string> = { "islamic-practice": "Worship" };

function useIsActive() {
  const path = usePathname().replace(/\/$/, "");
  return (section: Section) => path === (section.slug ? `/${section.slug}` : "");
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const isActive = useIsActive();
  return (
    <ul className="space-y-0.5">
      {SECTIONS.map((section) => (
        <li key={section.slug}>
          <Link
            href={hrefOf(section.slug)}
            onClick={onNavigate}
            aria-current={isActive(section) ? "page" : undefined}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-muted hover:bg-accent-soft hover:text-ink aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            <section.icon size={19} aria-hidden />
            {section.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ThemeSync({ theme }: { theme: "system" | "light" | "dark" | undefined }) {
  useEffect(() => {
    if (!theme) return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    try {
      localStorage.setItem("tracker-2027-theme", theme);
    } catch {
      // Only used to avoid a flash on load.
    }
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  return null;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const errorMessage = useErrorMessage();
  const isActive = useIsActive();
  const menu = useRef<HTMLDialogElement>(null);
  const name = settings?.appName ?? "2027";
  const inMore = !MOBILE.some(isActive);

  return (
    <>
      <ThemeSync theme={settings?.theme} />
      <a href="#main" className="btn btn-primary sr-only z-20 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto border-r border-line bg-surface px-3 py-5 lg:block">
        <p className="mb-4 truncate px-3 text-2xl font-bold tracking-tight">{name}</p>
        <nav aria-label="Main"><NavLinks /></nav>
      </aside>

      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-6 pb-28 outline-none sm:px-8 lg:ml-64 lg:pt-10 lg:pb-12">
        {children}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-5">
          {MOBILE.map((section) => (
            <li key={section.slug}>
              <Link href={hrefOf(section.slug)} aria-current={isActive(section) ? "page" : undefined} className="tab">
                <section.icon size={21} aria-hidden />
                {MOBILE_LABELS[section.slug] ?? section.label}
              </Link>
            </li>
          ))}
          <li>
            <button className="tab w-full" data-active={inMore} aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
              <Menu size={21} aria-hidden />
              More
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={menu}
        aria-label="All sections"
        onClick={(e) => e.target === e.currentTarget && menu.current?.close()}
        className="mb-0 max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-surface text-ink lg:hidden"
      >
        <div className="p-4 pb-8">
          <div className="mb-2 flex items-center justify-between pl-3">
            <p className="text-xl font-bold">{name}</p>
            <button className="btn border-transparent px-3" aria-label="Close menu" onClick={() => menu.current?.close()}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <nav aria-label="All sections"><NavLinks onNavigate={() => menu.current?.close()} /></nav>
        </div>
      </dialog>
      {errorMessage && (
        <div role="alert" className="fixed inset-x-4 bottom-20 z-20 mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl border border-danger bg-surface p-3 pl-4 text-danger shadow-lg lg:bottom-6">
          {errorMessage}
          <button className="btn" onClick={clearError}>Dismiss</button>
        </div>
      )}
      <ServiceWorker />
    </>
  );
}
