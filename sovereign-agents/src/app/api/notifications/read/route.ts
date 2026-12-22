import { NextResponse } from "next/server";
import { markNotificationsRead } from "@/lib/db";

export async function POST() {
  markNotificationsRead();
  return NextResponse.json({ ok: true });
}
