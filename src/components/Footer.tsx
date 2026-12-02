"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const footerLinks = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Education", href: "/#education" },
  { label: "Skills", href: "/#skills" },
  { label: "Certificates", href: "/#certificates" },
  { label: "Projects", href: "/#projects" },
  { label: "Contact", href: "/#contact" },
];

export default function Footer() {
  const shouldReduceMotion = useReducedMotion();
  const [currentYear, setCurrentYear] = useState<number | null>(null);

useEffect(() => {
  setCurrentYear(new Date().getFullYear());
}, []);

  return (
    <motion.footer
      className="site-footer"
      id="site-footer"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="footer-heading-row">
        <span className="footer-kicker"><i /> QUALITY / CONTINUOUS PRACTICE</span>
        <span className="footer-coordinate">QA/QC — 01 / 01</span>
      </div>

      <div className="footer-statement">
        <span>Quality is</span>
        <span>a practice<span className="footer-orange">.</span></span>
      </div>

      <div className="footer-content">
        <div className="footer-identity">
          <Link className="footer-brand" href="/" aria-label="QA/QC home">
            QA/QC<span className="footer-orange">.</span>
          </Link>
          <p>
            QA/QC Engineer in construction and engineering, currently pursuing
            a Master&apos;s degree.
          </p>
        </div>

        <nav className="footer-column" aria-label="Footer navigation">
          <h2 className="footer-label">Navigate</h2>
          <ul className="footer-link-list">
            {footerLinks.map((item, index) => (
              <li key={item.label}>
                <Link href={item.href} prefetch={false}>
                  <span>0{index + 1}</span>
                  {item.label}
                  <ArrowUpRight aria-hidden="true" size={11} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="footer-column">
          <h2 className="footer-label">Contact</h2>
          <address className="footer-contact">
            <p>
              <span>Email</span>
              <strong>
                <a href="mailto:talhaqadir2050@gmail.com" aria-label="Email Talha at Gmail">
                  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                    <path fill="#4285f4" d="M22 6.2v11.6c0 1.2-.8 2.2-2 2.2h-1V8.1L12 13.5 5 8.1V20H4c-1.2 0-2-1-2-2.2V6.2c0-.7.3-1.3.8-1.7L12 11l9.2-6.5c.5.4.8 1 .8 1.7Z" />
                    <path fill="#34a853" d="M5 8.1V20H4c-1.2 0-2-1-2-2.2V6.2c0-.7.3-1.3.8-1.7L5 6Z" />
                    <path fill="#ea4335" d="M2.8 4.5 12 11l9.2-6.5c-.4-.3-.9-.5-1.4-.5H4.2c-.5 0-1 .2-1.4.5Z" />
                    <path fill="#fbbc04" d="M19 8.1 22 6.2v11.6c0 1.2-.8 2.2-2 2.2h-1V8.1Z" />
                  </svg>
                </a>
              </strong>
            </p>
            <p>
              <span>Phone</span>
              <strong>
                <a href="https://wa.me/971569309287" target="_blank" rel="noreferrer" aria-label="Message Talha on WhatsApp">
                  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                    <path fill="#25d366" d="M12 2a9.8 9.8 0 0 0-8.4 14.8L2.3 22l5.3-1.3A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3.1.8.8-3-.2-.3A8 8 0 1 1 12 20Z" />
                    <path fill="#25d366" d="M16.4 13.7c-.2-.1-1.4-.7-1.6-.7s-.4-.1-.5.1c-.2.2-.6.7-.8.8-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-1.9-1.2 7.3 7.3 0 0 1-1.3-1.6c-.1-.2 0-.3.1-.4l.4-.4.2-.4v-.4c0-.1-.5-1.3-.7-1.8-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.5.5.2.9.4 1.2.4.5.2 1 .1 1.4.1.4-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1-.1-.1-.2-.2-.4-.3Z" />
                  </svg>
                </a>
              </strong>
            </p>
            <p><span>Location</span><strong>Dubai, United Arab Emirates</strong></p>
          </address>
        </div>

        <div className="footer-column footer-social-column">
          <h2 className="footer-label">Profiles</h2>
          <div className="social-placeholders">
            <a className="social-placeholder" href="https://www.linkedin.com/in/talha-qadir-b8198718b/" target="_blank" rel="noreferrer" aria-label="Talha's LinkedIn profile">
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor">
                <path d="M20.45 2H3.55C2.69 2 2 2.68 2 3.52v16.96c0 .84.69 1.52 1.55 1.52h16.9c.86 0 1.55-.68 1.55-1.52V3.52c0-.84-.69-1.52-1.55-1.52ZM8.1 18.5H5.16V9.03H8.1v9.47ZM6.63 7.74a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4ZM18.84 18.5h-2.93v-4.61c0-1.1-.02-2.51-1.53-2.51-1.53 0-1.77 1.2-1.77 2.43v4.69H9.68V9.03h2.81v1.29h.04c.39-.74 1.35-1.53 2.78-1.53 2.97 0 3.53 1.96 3.53 4.5v5.21Z" />
              </svg>
              <span>LinkedIn</span>
            </a>
            <a className="social-placeholder" href="https://www.instagram.com/talha_qadir/" target="_blank" rel="noreferrer" aria-label="Talha's Instagram profile">
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
              </svg>
              <span>Instagram</span>
            </a>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <p>© {currentYear ?? ""} QA/QC Engineer. All rights reserved.</p>
        <span className="footer-bottom-note">Master&apos;s studies / in progress</span>
        <button
          className="back-to-top"
          type="button"
          onClick={() => {
            window.scrollTo({
              top: 0,
              behavior: shouldReduceMotion ? "auto" : "smooth",
            });
          }}
        >
          Back to top <ArrowUp aria-hidden="true" size={13} />
        </button>
      </div>
    </motion.footer>
  );
}
