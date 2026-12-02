"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logout } from "@/lib/actions/auth";

export type NavItem = { href: string; label: string };

// App frame: a top bar like the reference site (wordmark, mono nav, lime pill action).
// On phones the links fold into a Menu button. Client component only for the active link + toggle.
export function Shell({
  nav,
  action,
  user,
  children,
}: {
  nav: NavItem[];
  action?: NavItem;
  user: { name: string; role: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Home links ("/admin", "/dashboard") also own their request pages; others match by prefix.
  const isActive = (href: string) =>
    href === "/admin" || href === "/dashboard" ? pathname === href || pathname.startsWith(`${href}/requests`) : pathname.startsWith(href);

  const links = nav.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      className="nav-link"
      aria-current={isActive(item.href) ? "page" : undefined}
      onClick={() => setOpen(false)}
    >
      {item.label}
    </Link>
  ));

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          {/* Nav sits beside the wordmark; a single link is skipped since the wordmark already goes home. */}
          <div className="flex items-center gap-6">
            <Link href="/" className="brand">
              <span className="brand-mark" aria-hidden="true">S</span>
              Skite Studio
            </Link>
            {nav.length > 1 && <nav className="nav" aria-label="Main">{links}</nav>}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-3 md:flex">
              <p className="text-right text-sm leading-tight">
                <span className="block font-medium">{user.name}</span>
                <span className="label">{user.role}</span>
              </p>
              <form action={logout}>
                <button className="nav-link cursor-pointer" type="submit">Log out</button>
              </form>
            </div>
            {action && <Link href={action.href} className="btn btn-primary hidden sm:inline-flex">{action.label}</Link>}
            <button className="menu-toggle" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(!open)}>
              {open ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        <nav id="mobile-menu" className="mobile-menu" data-open={open} aria-label="Main">
          {nav.length > 1 && links}
          {action && (
            <Link href={action.href} className="nav-link" onClick={() => setOpen(false)}>{action.label}</Link>
          )}
          <p className="mt-2 border-t border-rule px-3 pt-3 text-sm">
            <span className="font-medium">{user.name}</span> <span className="label">{user.role}</span>
          </p>
          <form action={logout}>
            <button className="nav-link w-full cursor-pointer" type="submit">Log out</button>
          </form>
        </nav>
      </header>

      <main id="content" className="page">{children}</main>
    </>
  );
}

// Section header in the reference's voice: "• LABEL", a light headline, one line, an action.
export function PageHeader({
  label,
  title,
  lead,
  children,
  center,
}: {
  label: string;
  title: string;
  lead?: string;
  children?: React.ReactNode;
  center?: boolean;
}) {
  return (
    <div className="page-head" data-align={center ? "center" : undefined}>
      <p className="label label-dot">{label}</p>
      <h1 className="page-title">{title}</h1>
      {lead && <p className="lead">{lead}</p>}
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
