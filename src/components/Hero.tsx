"use client";

import { motion, useMotionValue, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { PointerEvent } from "react";

export type HeroProfile = {
  name: string;
  introduction: string;
  portraitUrl: string | null;
};

export default function Hero({ profile }: { profile?: HeroProfile | null }) {
  const shouldReduceMotion = useReducedMotion();
  const imageX = useMotionValue(0);
  const imageY = useMotionValue(0);
  const displayName = profile?.name.trim() || "Your Name";
  const introduction = profile?.introduction.trim() ||
    "Add your professional introduction through the About page editor.";

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || event.pointerType !== "mouse") return;

    const bounds = event.currentTarget.getBoundingClientRect();
    imageX.set(((event.clientX - bounds.left) / bounds.width - 0.5) * -7);
    imageY.set(((event.clientY - bounds.top) / bounds.height - 0.5) * -7);
  };

  const resetImagePosition = () => {
    imageX.set(0);
    imageY.set(0);
  };

  return (
    <section className="hero-section" id="home" aria-labelledby="hero-title">
        <div className="hero-grid-pattern" aria-hidden="true" />
        <div className="hero-blueprint" aria-hidden="true">
          <svg viewBox="0 0 520 230" fill="none">
            <path d="M260 18c13 28 19 59 20 91l146 48 3 12-149-27-5 38 47 28-5 8-44-17-13 25-13-25-44 17-5-8 47-28-5-38-149 27 3-12 146-48c1-32 7-63 20-91Z" />
            <path d="M260 22v198M115 157h290M162 141l-49 16m293 0-49-16M207 177l-13 27m132-27 13 27" />
            <path d="M90 180v-46m340 46v-46M80 134h20m320 0h20M109 215h302" />
            <path d="M105 210v10m320-10v10M242 69h36m-34 7h32M246 52h28" />
            <circle cx="260" cy="18" r="3" />
            <circle cx="113" cy="157" r="3" />
            <circle cx="407" cy="157" r="3" />
          </svg>
        </div>
        <div className="hero-aura hero-aura--blue" aria-hidden="true" />
        <div className="hero-aura hero-aura--violet" aria-hidden="true" />
        <motion.div
          className="hero-aircraft-flight"
          aria-hidden="true"
          initial={shouldReduceMotion ? false : { x: "-42vw", y: 0, opacity: 0 }}
          animate={shouldReduceMotion ? {} : {
            x: ["-42vw", "18vw", "78vw", "118vw"],
            y: [0, -5, 2, -8],
            opacity: [0, 0.92, 0.92, 0],
          }}
          transition={shouldReduceMotion ? { duration: 0 } : {
            duration: 4.8,
            delay: 0.18,
            times: [0, 0.36, 0.86, 1],
            ease: "linear",
          }}
        >
          <Image
            src="/images/Emirates Boeing 777 Landing Profile.webp"
            alt=""
            fill
            sizes="(max-width: 760px) 40vw, 22vw"
          />
          <span className="hero-aircraft-propeller" />
        </motion.div>

        <div className="hero-layout">
          <div className="hero-copy">
            <motion.div
              className="hero-eyebrow"
              initial={shouldReduceMotion ? false : { opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.42, delay: 0.05 }}
            >
              <span className="eyebrow-marker" aria-hidden="true" />
              <span>Quality assurance / quality control</span>
            </motion.div>

            <h1 className="hero-title" id="hero-title">
              {[displayName, "QA/QC Engineer"].map((line, index) => (
                <motion.span
                  className={`hero-title-line${index === 1 ? " hero-title-role" : ""}`}
                  key={index}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 27 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.56,
                    delay: shouldReduceMotion ? 0 : 0.12 + index * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <span className="hero-title-text">
                    {index === 1 ? <span className="hero-orange">{line}</span> : line}
                  </span>
                </motion.span>
              ))}
            </h1>

            <motion.p
              className="hero-description"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: 0.42 }}
            >
              {introduction}
            </motion.p>

            <motion.div
              className="hero-actions"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.42, delay: 0.52 }}
            >
              <Link className="button button-primary" href="/about" prefetch={false}>
                <span>About Me</span>
                <ArrowRight aria-hidden="true" size={15} strokeWidth={1.7} />
              </Link>
              <Link className="button button-secondary" href="/#contact" prefetch={false}>
                Let&apos;s Connect
              </Link>
            </motion.div>

            <motion.div
              className="hero-profession"
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: 0.68 }}
            >
              <span className="profession-signal" aria-hidden="true"><i /></span>
              <div>
                <strong>QA/QC Engineer</strong>
                <span>Construction &amp; engineering</span>
              </div>
            </motion.div>
          </div>

          <motion.div
            className="hero-visual"
            onPointerMove={handlePointerMove}
            onPointerLeave={resetImagePosition}
            initial={shouldReduceMotion ? false : { opacity: 0, clipPath: "inset(6% 0 0 0)" }}
            animate={{ opacity: 1, clipPath: "inset(0% 0 0 0)" }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.8,
              delay: 0.16,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <div className="aerospace-frame">
              <div className="aerospace-grid" aria-hidden="true" />
              <motion.div className="hero-profile-art" style={{ x: imageX, y: imageY }}>
                {profile?.portraitUrl ? (
                  <Image
                    src={profile.portraitUrl}
                    alt={`${displayName} portrait`}
                    fill
                    priority
                    sizes="(max-width: 760px) 100vw, 58vw"
                    unoptimized
                  />
                ) : (
                  <div className="hero-profile-placeholder" role="img" aria-label="Personal portrait placeholder">
                    <span className="hero-profile-placeholder-silhouette" aria-hidden="true" />
                    <span>Portrait</span>
                  </div>
                )}
              </motion.div>
              <div className="trail-wash trail-wash--blue" aria-hidden="true" />
              <div className="trail-wash trail-wash--orange" aria-hidden="true" />
              <div className="visual-topline" aria-hidden="true">
                <span><i /> Professional profile</span>
                <span>01 — 03</span>
              </div>
              <div className="visual-readout" aria-hidden="true">
                <span>01</span>
                <i />
                <span>QA / QC</span>
              </div>
              <div className="visual-caption">
                <span>Portrait</span>
                <span className="visual-caption-credit">
                  Flyby photo: <a href="https://commons.wikimedia.org/wiki/File:CRW_4662-c1_(29575599964).jpg" target="_blank" rel="noreferrer">CRW 4662-c1 by Farhill, cropped and background removed</a>
                  {" · "}
                  <a href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noreferrer">CC BY-SA 2.0</a>
                </span>
              </div>
              <span className="visual-cross visual-cross--top" aria-hidden="true" />
              <span className="visual-cross visual-cross--bottom" aria-hidden="true" />
            </div>
            <span className="visual-side-label" aria-hidden="true">VECTOR / 01</span>
            <span className="visual-measure" aria-hidden="true"><i /><i /><i /></span>
          </motion.div>
        </div>

        <div className="hero-bottom-panels">
          <div className="info-panel">
            <span className="panel-index">01 / ROLE</span>
            <strong>QA/QC Engineer</strong>
            <span>Construction &amp; engineering</span>
          </div>
          <div className="info-panel">
            <span className="panel-index">02 / METHOD</span>
            <strong>Quality &amp; compliance</strong>
            <span>Construction standards</span>
          </div>
          <div className="info-panel info-panel--statement">
            <span className="panel-index">03 / PRINCIPLE</span>
            <strong>Quality lives in the details.</strong>
            <span>Verified. Considered. Consistent.</span>
          </div>
        </div>

        <a className="scroll-cue" href="#site-footer" aria-label="Scroll to footer">
          <span>Scroll to continue</span>
          <span className="scroll-cue-icon"><ArrowDown aria-hidden="true" size={13} /></span>
        </a>
        <span className="hero-vertical-label" aria-hidden="true">QA/QC / 01</span>
    </section>
  );
}
