import { NextResponse } from "next/server";
import { hashPin, sanitizeText } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { UserRole } from "@/types/pos";

function redactUser(u: Record<string, unknown>) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    pin_code: "••••",
    role: u.role,
    unit_id: u.unit_id,
    active: u.active,
    created_at: u.created_at,
  };
}

export async function GET() {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("app_users")
    .select("id, name, username, role, unit_id, active, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({
    users: (data ?? []).map((u) => redactUser(u as Record<string, unknown>)),
  });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const body = (await req.json()) as {
    name?: string;
    username?: string;
    pin_code?: string;
    role?: UserRole;
    unit_id?: string | null;
  };

  const name = sanitizeText(body.name, 80);
  const username = sanitizeText(body.username, 40).toLowerCase();
  const pinCode = sanitizeText(body.pin_code, 40);
  const role: UserRole = body.role === "admin" ? "admin" : "operador";

  if (!name || !username || pinCode.length < 4) {
    return NextResponse.json(
      { error: "Nome, login e PIN (mínimo 4 caracteres) são obrigatórios." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("app_users")
    .insert({
      name,
      username,
      pin_code: hashPin(pinCode),
      role,
      unit_id: role === "admin" ? null : body.unit_id ?? null,
      active: true,
    })
    .select("id, name, username, role, unit_id, active, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Erro ao criar usuário." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { user: redactUser(data as Record<string, unknown>) },
    { status: 201 }
  );
}

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const body = (await req.json()) as {
    id?: string;
    patch?: {
      name?: string;
      pin_code?: string;
      role?: UserRole;
      unit_id?: string | null;
      active?: boolean;
    };
  };

  if (!body.id || !body.patch) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const safePatch: Record<string, unknown> = {};
  if (typeof body.patch.name === "string") {
    safePatch.name = sanitizeText(body.patch.name, 80);
  }
  if (typeof body.patch.pin_code === "string" && body.patch.pin_code.trim()) {
    safePatch.pin_code = hashPin(body.patch.pin_code.trim());
  }
  if (body.patch.role === "admin" || body.patch.role === "operador") {
    safePatch.role = body.patch.role;
  }
  if (body.patch.unit_id !== undefined) {
    safePatch.unit_id = body.patch.unit_id;
  }
  if (typeof body.patch.active === "boolean") {
    safePatch.active = body.patch.active;
  }

  const { error } = await supabaseAdmin
    .from("app_users")
    .update(safePatch)
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id || id === session.userId) {
    return NextResponse.json(
      { error: "Não é possível excluir este usuário." },
      { status: 400 }
    );
  }

  const { error } = await supabaseAdmin.from("app_users").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
