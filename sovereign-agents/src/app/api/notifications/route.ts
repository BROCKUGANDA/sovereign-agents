import { NextResponse } from "next/server";
import { getNotifications, markNotificationsRead } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ notifications: getNotifications() });
}

export async function POST() {
  markNotificationsRead();
  return NextResponse.json({ ok: true });
}
