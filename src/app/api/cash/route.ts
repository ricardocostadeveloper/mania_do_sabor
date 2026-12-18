import { NextResponse } from "next/server";
import { canAccessUnit, sanitizeText } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(req: Request) {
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
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  const requestedUnit = searchParams.get("unitId");

  const effectiveUnitId =
    session.role === "admin" ? requestedUnit : session.unitId;

  let query = supabaseAdmin
    .from("cash_sessions")
    .select("*")
    .order("opened_at", { ascending: false });

  if (start) query = query.gte("opened_at", start);
  if (end) query = query.lte("opened_at", end);
  if (effectiveUnitId && effectiveUnitId !== "all") {
    query = query.eq("unit_id", effectiveUnitId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sessions: data ?? [] });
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
    opening_amount?: number;
    notes?: string;
    unit_id?: string | null;
  };

  const amount = Number(body.opening_amount ?? 0);
  if (!Number.isFinite(amount) || amount < 0) {
    return NextResponse.json(
      { error: "Valor inicial inválido." },
      { status: 400 }
    );
  }

  const targetUnitId =
    session.role === "admin" ? body.unit_id ?? null : session.unitId;

  const { data, error } = await supabaseAdmin
    .from("cash_sessions")
    .insert({
      unit_id: targetUnitId,
      opened_by_name: session.name,
      status: "aberto",
      opening_amount: Number(amount.toFixed(2)),
      notes: sanitizeText(body.notes, 200),
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Erro ao abrir caixa." },
      { status: 500 }
    );
  }

  return NextResponse.json({ session: data }, { status: 201 });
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
    closing_amount?: number;
    notes?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Sessão inválida." }, { status: 400 });
  }

  const closingAmount = Number(body.closing_amount ?? 0);
  if (!Number.isFinite(closingAmount) || closingAmount < 0) {
    return NextResponse.json(
      { error: "Valor de fechamento inválido." },
      { status: 400 }
    );
  }

  const { data: existing } = await supabaseAdmin
    .from("cash_sessions")
    .select("id, unit_id")
    .eq("id", body.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { error: "Sessão de caixa não encontrada." },
      { status: 404 }
    );
  }

  if (!canAccessUnit(session, existing.unit_id)) {
    return forbiddenResponse();
  }

  const { error } = await supabaseAdmin
    .from("cash_sessions")
    .update({
      status: "fechado",
      closing_amount: Number(closingAmount.toFixed(2)),
      notes: sanitizeText(body.notes, 200),
      closed_at: new Date().toISOString(),
    })
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
