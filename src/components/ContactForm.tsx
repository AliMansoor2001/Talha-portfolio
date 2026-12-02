"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, LoaderCircle } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import Reveal, { RevealSection } from "@/components/Reveal";

type SubmissionStatus = "idle" | "submitting" | "success" | "error";

export default function ContactForm() {
  const reduceMotion = useReducedMotion();
  const [status, setStatus] = useState<SubmissionStatus>("idle");
  const [message, setMessage] = useState("");
  const idempotencyKey = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setMessage("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();

    if (!email && !phone) {
      setStatus("error");
      setMessage("Please provide an email address or an international phone number.");
      return;
    }

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: formData.get("fullName"),
          email,
          phone,
          subject: formData.get("subject"),
          message: formData.get("message"),
          website: formData.get("website"),
          idempotencyKey: idempotencyKey.current ?? (idempotencyKey.current = crypto.randomUUID()),
        }),
      });
      const result = (await response.json()) as { message?: string };

      if (!response.ok) {
        setStatus("error");
        setMessage(result.message ?? "Your message could not be sent. Please try again.");
        return;
      }

      form.reset();
      idempotencyKey.current = null;
      setStatus("success");
      setMessage(result.message ?? "Your message has been received.");
    } catch {
      setStatus("error");
      setMessage("A connection problem prevented your message from being sent. Please try again.");
    }
  }

  return (
    <RevealSection className="portfolio-section contact-section" id="contact" aria-labelledby="contact-title">
      <div className="section-grid-lines" aria-hidden="true" />
      <div className="portfolio-section-inner contact-layout">
        <Reveal className="contact-intro">
          <span className="section-index">07 / CONTACT</span>
          <h2 id="contact-title">Let&apos;s discuss <span>the details.</span></h2>
          <p>
            For professional enquiries, collaboration, or a conversation about
            quality and engineering.
          </p>
          <span className="contact-coordinate" aria-hidden="true">TRANSMISSION / OPEN</span>
        </Reveal>

        <motion.form
          className="contact-form"
          onSubmit={handleSubmit}
          noValidate
          initial={{ opacity: 0, y: reduceMotion ? 0 : 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{
            duration: reduceMotion ? 0 : 0.48,
            delay: reduceMotion ? 0 : 0.12,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <div className="contact-form-grid">
            <label className="floating-field">
              <span>Full name <i aria-hidden="true">*</i></span>
              <input autoComplete="name" name="fullName" required maxLength={120} />
            </label>
            <label className="floating-field">
              <span>Email address</span>
              <input autoComplete="email" name="email" type="email" maxLength={254} />
            </label>
            <label className="floating-field">
              <span>Phone with country code</span>
              <input autoComplete="tel" name="phone" type="tel" placeholder="+1234567890" maxLength={16} />
            </label>
            <label className="floating-field">
              <span>Subject <i aria-hidden="true">*</i></span>
              <input name="subject" required maxLength={160} />
            </label>
            <label className="floating-field floating-field--wide">
              <span>Message <i aria-hidden="true">*</i></span>
              <textarea name="message" required rows={4} maxLength={5000} />
            </label>
            <label className="contact-honeypot" aria-hidden="true">
              Leave this field empty
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="contact-form-bottom">
            <p>At least one contact method is required. Your details are only used to respond to this message.</p>
            <motion.button
              className="button button-primary contact-submit"
              type="submit"
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              disabled={status === "submitting"}
            >
              {status === "submitting"
                ? <><LoaderCircle aria-hidden="true" className="spin-icon" size={15} /> Sending</>
                : <>Send message <ArrowUpRight aria-hidden="true" size={15} /></>}
            </motion.button>
          </div>
          <p className={`form-feedback form-feedback--${status}`} role="status" aria-live="polite">
            {status === "success" && <Check aria-hidden="true" size={14} />}
            {message}
          </p>
        </motion.form>
      </div>
    </RevealSection>
  );
}
