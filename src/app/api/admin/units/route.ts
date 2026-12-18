import { NextResponse } from "next/server";
import { sanitizeText } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  let query = supabaseAdmin
    .from("units")
    .select("*")
    .order("created_at", { ascending: true });

  if (session.role === "operador" && session.unitId) {
    query = query.eq("id", session.unitId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ units: data ?? [] });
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

  const body = (await req.json()) as { name?: string; address?: string };
  const name = sanitizeText(body.name, 80);
  if (!name) {
    return NextResponse.json(
      { error: "Nome da unidade é obrigatório." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("units")
    .insert({
      name,
      address: sanitizeText(body.address, 140),
      active: true,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ unit: data }, { status: 201 });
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
    patch?: { name?: string; address?: string; active?: boolean };
  };
  if (!body.id || !body.patch) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const safePatch: Record<string, unknown> = {};
  if (typeof body.patch.name === "string") {
    safePatch.name = sanitizeText(body.patch.name, 80);
  }
  if (typeof body.patch.address === "string") {
    safePatch.address = sanitizeText(body.patch.address, 140);
  }
  if (typeof body.patch.active === "boolean") {
    safePatch.active = body.patch.active;
  }

  const { error } = await supabaseAdmin
    .from("units")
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
  if (!id) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("units").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
