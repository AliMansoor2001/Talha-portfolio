import { NextResponse, type NextRequest } from "next/server";

export function rejectCrossOriginWrite(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) {
    return NextResponse.json({ message: "This request could not be verified." }, { status: 403 });
  }

  try {
    if (new URL(origin).host !== host) {
      return NextResponse.json({ message: "This request could not be verified." }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ message: "This request could not be verified." }, { status: 403 });
  }

  return null;
}

export function getClientAddress(request: NextRequest) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return realIp || vercelIp || forwardedIp || "unknown";
}
