"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminLogoutButton } from "@/components/admin/AdminLogoutButton";

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/upload", label: "Upload" },
  { href: "/admin/photos", label: "Photos" },
  { href: "/admin/collections", label: "Collections" },
  { href: "/admin/invites", label: "Invites" },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="space-y-1">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gray-800">Admin</p>
        <p className="text-sm text-gray-500">Portfolio control room</p>
      </div>

      <nav aria-label="Admin" className="overflow-x-auto">
        <div className="flex min-w-max items-center gap-2">
          {links.map((link) => {
            const isActive = link.href === "/admin" ? pathname === "/admin" : pathname?.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={
                  isActive
                    ? "inline-flex h-10 items-center rounded-full border border-gray-900 bg-gray-900 px-4 text-xs font-semibold uppercase tracking-[0.16em] text-white"
                    : "inline-flex h-10 items-center rounded-full border border-gray-200 bg-white px-4 text-xs font-semibold uppercase tracking-[0.16em] text-gray-600 transition-colors hover:border-gray-900 hover:text-gray-900"
                }
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="lg:shrink-0">
        <AdminLogoutButton compact />
      </div>
    </div>
  );
}
