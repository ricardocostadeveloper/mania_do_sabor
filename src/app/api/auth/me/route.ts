import { NextResponse } from "next/server";
import { getServerSession, unauthorizedResponse } from "@/lib/serverAuth";

export async function GET() {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();

  return NextResponse.json({
    user: {
      id: session.userId,
      name: session.name,
      username: session.username,
      pin_code: "••••",
      role: session.role,
      unit_id: session.unitId,
      active: true,
      created_at: "",
    },
  });
}
