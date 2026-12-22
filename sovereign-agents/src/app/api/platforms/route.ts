import { NextResponse } from "next/server";
import { getPlatforms } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ platforms: getPlatforms() });
}
