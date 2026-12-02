import { createHmac } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getClientAddress, rejectCrossOriginWrite } from "@/lib/request-security";
import { contactSubmissionSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 12_000) {
    return NextResponse.json({ message: "The message is too large to submit." }, { status: 413 });
  }

  const supabase = createSupabaseAdminClient();
  const rateLimitSecret = process.env.CONTACT_RATE_LIMIT_SECRET;
  if (!supabase || !rateLimitSecret || rateLimitSecret.length < 32) {
    return NextResponse.json(
      { message: "The contact service is not configured yet. Please try again later." },
      { status: 503 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ message: "Please submit a valid message." }, { status: 400 });
  }

  const parsed = contactSubmissionSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Please check the form and try again." },
      { status: 400 },
    );
  }

  const ipHash = createHmac("sha256", rateLimitSecret)
    .update(getClientAddress(request))
    .digest("hex");
  const { data: allowed, error: rateLimitError } = await supabase.rpc(
    "consume_contact_rate_limit",
    {
      p_ip_hash: ipHash,
      p_idempotency_key: parsed.data.idempotencyKey,
    },
  );
  if (rateLimitError) {
    console.error(`[contact] rate-limit check failed (${rateLimitError.code}): ${rateLimitError.message}`);
    return NextResponse.json(
      { message: "The contact service is temporarily unavailable. Please try again later." },
      { status: 503 },
    );
  }
  if (!allowed) {
    return NextResponse.json(
      { message: "Too many messages were submitted recently. Please try again in 15 minutes." },
      { status: 429 },
    );
  }

  if (parsed.data.website) {
    return NextResponse.json({ message: "Your message has been received." });
  }

  const { error } = await supabase.from("contact_submissions").insert({
    full_name: parsed.data.fullName,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
    subject: parsed.data.subject,
    message: parsed.data.message,
    idempotency_key: parsed.data.idempotencyKey,
    ip_hash: ipHash,
    is_read: false,
  });

  if (error?.code === "23505") {
    return NextResponse.json({ message: "Your message has been received." });
  }
  if (error) {
    console.error(`[contact] message insert failed (${error.code}): ${error.message}`);
    return NextResponse.json(
      { message: "Your message could not be saved. Please try again later." },
      { status: 503 },
    );
  }

  return NextResponse.json({ message: "Your message has been received. Thank you for getting in touch." });
}
