import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rejectCrossOriginWrite } from "@/lib/request-security";

const messageActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), id: z.uuid(), is_read: z.boolean() }),
  z.object({ action: z.literal("delete"), id: z.uuid() }),
]);

export async function POST(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;
  if (!(await getPortfolioAdmin())) {
    return NextResponse.json({ message: "Administrator access is required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ message: "Database access is not configured." }, { status: 503 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Submit a valid message action." }, { status: 400 });
  }
  const parsed = messageActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Submit a valid message action." }, { status: 400 });
  }

  const result = parsed.data.action === "read"
    ? await supabase.from("contact_submissions").update({ is_read: parsed.data.is_read }).eq("id", parsed.data.id).select("id").maybeSingle()
    : await supabase.from("contact_submissions").delete().eq("id", parsed.data.id).select("id").maybeSingle();

  if (result.error) {
    console.error(`[admin] contact message update failed (${result.error.code}): ${result.error.message}`);
    return NextResponse.json({ message: "The message could not be updated." }, { status: 503 });
  }
  if (!result.data) {
    return NextResponse.json({ message: "The message was not found." }, { status: 404 });
  }
  return NextResponse.json({ message: "Message updated." });
}
