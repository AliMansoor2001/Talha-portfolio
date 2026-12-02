"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginForm() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const formData = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setMessage(result.message ?? "Sign in could not be completed.");
        return;
      }
      router.replace("/admin");
    } catch {
      setMessage("A connection problem prevented sign in. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-login-form" onSubmit={handleSubmit}>
      <label className="admin-field">
        <span>Email address</span>
        <input name="email" type="email" autoComplete="username" required maxLength={254} />
      </label>
      <label className="admin-field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </label>
      {message && <p className="admin-feedback admin-feedback--error" role="alert">{message}</p>}
      <button className="admin-button admin-button--primary" type="submit" disabled={pending}>
        {pending ? "Verifying access…" : "Sign in"}
      </button>
    </form>
  );
}
