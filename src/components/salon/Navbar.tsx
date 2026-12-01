"use client";

import { CalendarHeart, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

interface NavbarProps {
  salonName: string;
}

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Gallery", href: "#gallery" },
  { label: "Reviews", href: "#reviews" },
  { label: "Contact", href: "#contact" },
];

export function Navbar({ salonName }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-[#ead9d6] bg-white/95 shadow-sm backdrop-blur-md"
          : "border-b border-[#ead9d6]/70 bg-white/90 backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href="#home" className="flex items-center gap-3 group">
          <div className="relative h-12 w-12 overflow-hidden rounded-full border border-[#c79a4b]/50 bg-white p-0.5 shadow-sm transition-transform duration-300 group-hover:scale-105">
            <img
              src="/images/salon-logo.jpg"
              alt={`${salonName} logo`}
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <div className="leading-tight">
            <span className="font-display block text-xl font-semibold tracking-wide text-[#5b3034]">
              {salonName}
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.22em] text-[#c79a4b]">
              Beauty Is Our Passion
            </span>
          </div>
        </a>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-[#4b403e] transition-colors hover:text-[#c47b7e]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <a
            href="#bridal"
            className="rounded-full border border-[#c79a4b]/60 px-4 py-2 text-xs font-medium uppercase tracking-wider text-[#5b3034] transition-colors hover:bg-[#f8eceb]"
          >
            Bridal
          </a>
          <a
            href="#booking"
            className="inline-flex items-center gap-2 rounded-full bg-[#c47b7e] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#5b3034]"
          >
            <CalendarHeart className="h-4 w-4" />
            Book Now
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-full border border-[#ead9d6] bg-white p-2.5 text-[#5b3034] lg:hidden"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#ead9d6] bg-white px-5 pb-6 pt-4 shadow-lg lg:hidden">
          <nav className="flex flex-col gap-3">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-[#4b403e] transition-colors hover:bg-[#f8eceb] hover:text-[#5b3034]"
              >
                {item.label}
              </a>
            ))}
            <a
              href="#bridal"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2 text-sm font-medium text-[#5b3034] hover:bg-[#f8eceb]"
            >
              Bridal Consultations
            </a>
            <a
              href="#booking"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#c47b7e] px-5 py-3 text-sm font-medium text-white shadow-sm hover:bg-[#5b3034]"
            >
              <CalendarHeart className="h-4 w-4" />
              Book Now
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
