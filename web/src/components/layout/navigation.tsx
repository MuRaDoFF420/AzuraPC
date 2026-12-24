"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import Image from "next/image";
import { ThemeSwitch } from "./theme-switch";
import {
  BlocksIcon,
  ComputerDesktopIcon,
  HouseIcon,
  LockIcon,
  ShieldUserIcon,
  UserIcon,
} from "@/components/ui/animated-icons";

type NavItem = {
  href: string;
  label: string;
  matchPrefix?: boolean;
  isAccountEdge?: boolean;
};

function isActiveRoute(pathname: string, item: NavItem) {
  if (item.href === "/") return pathname === "/";
  if (item.href === "/login") return ["/login","/register","/forgot-password","/reset-password"].includes(pathname);
  if (item.matchPrefix) return pathname === item.href || pathname.startsWith(`${item.href}/`);
  return pathname === item.href;
}

function renderIcon(href: string) {
  switch (href) {
    case "/":
      return <HouseIcon />;
    case "/components":
      return <BlocksIcon />;
    case "/hardware":
      return <svg className="animated-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>
      </svg>;
    case "/builder":
      return <ComputerDesktopIcon />;
    case "/account":
      return <UserIcon />;
    case "/admin":
      return <ShieldUserIcon />;
    case "/login":
      return <LockIcon />;
    default:
      return null;
  }
}

export function Navigation({ signedIn = false, isAdmin = false }: { signedIn?: boolean; isAdmin?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  const items: NavItem[] = [
    { href: "/", label: "Ana səhifə" },
    { href: "/components", label: "Komponentlər", matchPrefix: true },
    { href: "/hardware", label: "Avadanlıq modelləri", matchPrefix: true },
    { href: "/builder", label: "PC yığ" },
    ...(isAdmin ? [{ href: "/admin", label: "İdarəetmə paneli", matchPrefix: true }] : []),
    signedIn
      ? { href: "/account", label: "Hesab", matchPrefix: true, isAccountEdge: true }
      : { href: "/login", label: "Daxil ol", isAccountEdge: true },
  ];

  return (
    <header
      className="store-header"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <Link className="brand-link" href="/" aria-label="AzuraPC — ana səhifə">
        <Image src="/brand/wordmark-dark.svg" alt="AzuraPC" width={205} height={52} priority />
      </Link>

      <ThemeSwitch />
      <button
        ref={trigger}
        type="button"
        className="menu-trigger"
        aria-label={open ? "Menyu: bağla" : "Menyu: aç"}
        aria-expanded={open}
        aria-controls="store-navigation"
        onClick={() => setOpen((value) => !value)}
      >
        <span>Menyu</span>
        <span className="menu-trigger-glyph" aria-hidden="true">
          {open ? "×" : "☰"}
        </span>
      </button>

      <nav
        id="store-navigation"
        className={open ? "store-navigation is-open" : "store-navigation"}
        aria-label="Əsas naviqasiya"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={item.isAccountEdge ? "nav-account-link" : undefined}
            aria-current={isActiveRoute(pathname, item) ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {renderIcon(item.href)}
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}
