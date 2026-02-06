"use client";

import { useSession, signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { LogOut, User, ChevronDown } from "lucide-react";
import { useState, useRef, useEffect } from "react";

export function UserMenu() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  if (isPending) {
    return (
      <div className="w-8 h-8 rounded-full bg-stone-800 animate-pulse" />
    );
  }

  if (!session?.user) {
    return null;
  }

  const initials = session.user.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "U";

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-stone-800/50 transition-colors"
      >
        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 text-white text-xs flex items-center justify-center font-semibold">
          {initials}
        </div>
        <span className="text-sm text-stone-300 hidden md:block">
          {session.user.name}
        </span>
        <ChevronDown className="h-4 w-4 text-stone-400" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-stone-900 border border-stone-800 rounded-md shadow-lg z-50">
          <div className="px-4 py-3 border-b border-stone-800">
            <p className="text-sm font-medium text-stone-300">My Account</p>
          </div>

          <div className="py-1">
            <div className="px-4 py-2 text-xs text-stone-400 flex items-center">
              <User className="mr-2 h-3 w-3" />
              {session.user.email}
            </div>
          </div>

          <div className="border-t border-stone-800">
            <button
              onClick={async () => {
                setIsOpen(false);
                await signOut();
                router.push("/login");
                router.refresh();
              }}
              className="w-full px-4 py-2 text-sm text-red-400 hover:bg-red-900/20 flex items-center transition-colors"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}