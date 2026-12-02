import { Suspense } from "react";
import Link from "next/link";
import AdminLoginForm from "@/components/admin/AdminLoginForm";
import { isSupabaseConfigured } from "@/lib/supabase/config";

async function AdminLoginContent({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured() &&
    Boolean(process.env.ADMIN_EMAIL?.trim()) &&
    Boolean(process.env.SUPABASE_SECRET_KEY);

  return (
    <main className="admin-login-page">
      <div className="admin-login-shell">
        <Link className="admin-brand" href="/">QA/QC<span>.</span></Link>
        <span className="section-index">RESTRICTED ACCESS / ADMIN 01</span>
        <h1>Portfolio<br /><span>administration.</span></h1>
        <p className="admin-login-description">
          Sign in with the pre-authorized administrator account. Public registration is disabled.
        </p>
        {params.reason === "session-expired" && (
          <p className="admin-feedback admin-feedback--error" role="status">
            Your administrator session expired after three hours. Please sign in again.
          </p>
        )}
        {configured
          ? <AdminLoginForm />
          : <p className="admin-setup-note" role="status">
              Admin access is not configured. Add the Supabase environment variables and
              authorized administrator email described in <code>.env.example</code>.
            </p>}
        <Link className="admin-back-link" href="/">Return to portfolio</Link>
      </div>
      <span className="admin-login-coordinate" aria-hidden="true">AUTH / VERIFIED SESSION REQUIRED</span>
    </main>
  );
}

export default function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<main className="admin-login-page"><p className="admin-loading">Verifying session status…</p></main>}>
      <AdminLoginContent searchParams={searchParams} />
    </Suspense>
  );
}
