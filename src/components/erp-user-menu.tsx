"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Settings2, ShieldCheck } from "lucide-react";
import type { VerifiedSessionUser } from "@/components/auth-gate";

interface ErpUserMenuProps {
  currentUser?: VerifiedSessionUser | null;
  companyName: string;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "TM").trim();
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatRoleLabel(role?: string): string {
  if (role === "admin") return "Administrator";
  if (role === "finance") return "Finance";
  if (role === "staff") return "Operations Staff";
  return "Read-Only Viewer";
}

export function ErpUserMenu({
  currentUser,
  companyName,
  onOpenSettings,
  onSignOut,
}: ErpUserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const initials = getInitials(currentUser?.displayName, currentUser?.email);
  const displayName = currentUser?.displayName || currentUser?.email?.split("@")[0] || "TAMIMA User";
  const email = currentUser?.email || companyName;
  const roleLabel = formatRoleLabel(currentUser?.role);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="User profile menu"
        className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A00]"
      >
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0A1628] text-[10px] font-bold text-white">
          {initials}
        </span>
        <span className="hidden max-w-[116px] truncate text-xs font-semibold text-slate-800 sm:inline">
          {displayName}
        </span>
        <ChevronDown size={13} className="hidden text-slate-400 sm:inline" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-[70] w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A1628] text-xs font-bold text-white">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
                <p className="truncate text-xs text-slate-500">{email}</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <ShieldCheck size={13} className="text-[#FF5A00]" />
              <span>{roleLabel}</span>
            </div>
          </div>

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0A1628]"
            >
              <Settings2 size={14} className="text-slate-500" />
              <span>Workspace Settings</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
            >
              <LogOut size={14} className="text-red-600" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
