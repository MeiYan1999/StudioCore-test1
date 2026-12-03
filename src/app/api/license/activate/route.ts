import { NextResponse } from "next/server";
import { activateLicense } from "@/lib/license/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // body rỗng — xử lý như chưa nhập mã
  }
  const result = activateLicense(body);
  if (result.ok) {
    return NextResponse.json({ success: true, license: result.license });
  }
  return NextResponse.json({ success: false, error: result.error });
}
