import { NextResponse } from "next/server";
import { checkStatus } from "@/lib/license/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // body rỗng
  }
  const result = checkStatus(body);
  if (result.ok) {
    const lic = result.license;
    return NextResponse.json({
      valid: true,
      certificate: lic.certificate,
      quyen: lic.quyen,
      plan: lic.plan,
      vinhVien: lic.vinhVien,
      expiresAt: lic.expiresAt,
    });
  }
  if (result.notFound) {
    return NextResponse.json({ valid: false, error: result.error }, { status: 404 });
  }
  return NextResponse.json({
    valid: false,
    error: result.error,
    ...(result.reason ? { reason: result.reason } : {}),
    ...(result.sessionTaken ? { sessionTaken: true, sessionTakenBy: "máy đã đăng ký" } : {}),
  });
}
