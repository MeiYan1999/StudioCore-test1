import { NextResponse } from "next/server";
import { releaseDevice } from "@/lib/license/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // body rỗng
  }
  return NextResponse.json(releaseDevice(body));
}
