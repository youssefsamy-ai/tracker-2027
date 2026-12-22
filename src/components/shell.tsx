"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSettings } from "@/lib/hooks";
import { clearError, useErrorMessage } from "@/lib/notify";
import { hrefOf, LIFE, PLAN, SETTINGS, type NavItem, type Section } from "@/lib/sections";
import { ServiceWorker } from "./service-worker";

const MOBILE = ["", "today", "goals", "my-2027"].map((slug) => PLAN.find((s) => s.slug === slug)!);

function useIsActive() {
  const path = usePathname().replace(/\/$/, "");
  return (section: Section) => path === (section.slug ? `/${section.slug}` : "");
}

function NavItems({ items, nested, onNavigate }: { items: NavItem[]; nested?: boolean; onNavigate?: () => void }) {
  const isActive = useIsActive();
  return (
    <ul className={nested ? "my-0.5 ml-6 border-l border-line pl-2" : "space-y-0.5"}>
      {items.map((item) => (
        <li key={item.slug}>
          <Link
            href={hrefOf(item.slug)}
            onClick={onNavigate}
            aria-current={isActive(item) ? "page" : undefined}
            className="flex min-h-11 items-center gap-3 rounded-full px-3.5 text-muted transition-colors hover:bg-accent-soft hover:text-ink aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:min-h-10"
          >
            {!nested && <item.icon size={18} aria-hidden />}
            {item.label}
          </Link>
          {item.children && [item, ...item.children].some(isActive) && <NavItems items={item.children} nested onNavigate={onNavigate} />}
        </li>
      ))}
    </ul>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      <NavItems items={PLAN} onNavigate={onNavigate} />
      <div>
        <p className="mb-1 px-3.5 font-serif text-muted italic">Parts of my life</p>
        <NavItems items={LIFE} onNavigate={onNavigate} />
      </div>
      <NavItems items={[SETTINGS]} onNavigate={onNavigate} />
    </div>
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

      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto border-r border-line bg-surface/60 px-3 py-6 lg:block">
        <p className="mb-6 px-3.5 font-serif"><span className="block truncate text-3xl">{name}</span><span className="block text-accent italic">{settings?.tagline}</span></p>
        <nav aria-label="Main"><NavLinks /></nav>
      </aside>

      <main id="main" tabIndex={-1} className="px-4 pt-6 pb-28 outline-none sm:px-8 lg:ml-64 lg:pt-10 lg:pb-16 [&>*]:mx-auto [&>*]:max-w-6xl">
        {children}
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-5">
          {MOBILE.map((section) => (
            <li key={section.slug}>
              <Link href={hrefOf(section.slug)} aria-current={isActive(section) ? "page" : undefined} className="tab">
                <section.icon size={21} aria-hidden />
                {section.label}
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
        className="mb-0 max-h-[85dvh] w-full max-w-none rounded-t-3xl bg-surface text-ink lg:hidden"
      >
        <div className="p-4 pb-8">
          <div className="mb-2 flex items-center justify-between pl-3">
            <p className="font-serif text-2xl">{name} <span className="text-accent italic">{settings?.tagline}</span></p>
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
