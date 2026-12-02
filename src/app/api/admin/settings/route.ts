import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { getPortfolioAdmin } from "@/lib/auth";
import { rejectCrossOriginWrite } from "@/lib/request-security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const settingsSchema = z.object({
  site_title: z.string().trim().min(2).max(120),
  site_description: z.string().trim().min(2).max(500),
});

export async function PUT(request: NextRequest) {
  const originError = rejectCrossOriginWrite(request);
  if (originError) return originError;
  if (!(await getPortfolioAdmin())) {
    return NextResponse.json({ message: "Administrator access is required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Submit valid website settings." }, { status: 400 });
  }
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Check the website title and description." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ message: "Database access is not configured." }, { status: 503 });
  }
  const { data, error } = await supabase
    .from("site_settings")
    .update(parsed.data)
    .eq("id", "site")
    .select("id")
    .maybeSingle();
  if (error || !data) {
    if (error) console.error(`[admin] site settings update failed (${error.code}): ${error.message}`);
    return NextResponse.json({ message: "Website settings could not be saved." }, { status: 503 });
  }
  return NextResponse.json({ message: "Website settings saved." });
}
