"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const navigation = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Education", href: "/#education" },
  { label: "Skills", href: "/#skills" },
  { label: "Certificates", href: "/#certificates" },
  { label: "Projects", href: "/#projects" },
  { label: "Contact", href: "/#contact" },
];

export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const pathname = usePathname();

  useEffect(() => {
    const updateScrollState = () => setIsScrolled(window.scrollY > 24);

    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMenuOpen]);

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <motion.header
      className={`site-header${isScrolled ? " site-header--scrolled" : ""}`}
      initial={shouldReduceMotion ? false : { opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="header-inner">
        <Link className="brand" href="/" aria-label="QA/QC home" onClick={closeMenu}>
          <span className="brand-symbol" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="brand-wordmark">
            <span className="brand-title">QA/QC<span>.</span></span>
            <small>Quality / Assurance / Control</small>
          </span>
        </Link>

        <div className="brand-status">
          <span className="status-pulse" aria-hidden="true" />
          <span>Master&apos;s studies / in progress</span>
        </div>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const isActive = pathname === item.href;

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={`nav-link${isActive ? " nav-link--active" : ""}`}
                href={item.href}
                key={item.label}
                prefetch={false}
              >
                {item.label}
                <span className="nav-underline" aria-hidden="true" />
              </Link>
            );
          })}
        </nav>

        <Link className="header-cta" href="/#contact" prefetch={false}>
          <span>Let&apos;s Connect</span>
          <ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.7} />
        </Link>

        <button
          className={`menu-toggle${isMenuOpen ? " menu-toggle--open" : ""}`}
          type="button"
          aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          <span />
          <span />
        </button>
      </div>

      <AnimatePresence>
        {isMenuOpen && (
          <motion.nav
            id="mobile-navigation"
            className="mobile-nav"
            aria-label="Mobile navigation"
            initial={shouldReduceMotion ? false : { opacity: 0, clipPath: "inset(0 0 100% 0)" }}
            animate={{ opacity: 1, clipPath: "inset(0 0 0% 0)" }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mobile-nav-inner">
              <span className="mobile-nav-kicker">Navigation / 01—06</span>
              <div className="mobile-nav-links">
                {navigation.map((item, index) => {
                  const isActive = pathname === item.href;

                  return (
                    <motion.div
                      key={item.label}
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.22,
                        delay: shouldReduceMotion ? 0 : 0.05 + index * 0.04,
                      }}
                    >
                      <Link
                        aria-current={isActive ? "page" : undefined}
                        className={`mobile-nav-link${isActive ? " mobile-nav-link--active" : ""}`}
                        href={item.href}
                        onClick={closeMenu}
                        prefetch={false}
                      >
                        <span className="mobile-nav-index">0{index + 1}</span>
                        <span>{item.label}</span>
                        <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.5} />
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
              <p className="mobile-nav-footer">Quality engineering / continual study</p>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
