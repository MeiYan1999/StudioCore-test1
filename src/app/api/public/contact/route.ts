import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    success: true,
    contact: {
      zalo: "",
      facebook: "https://facebook.com",
      hotline: "",
      email: "hotro@studiocore.io.vn",
    },
  });
}
