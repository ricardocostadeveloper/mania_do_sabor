import { NextResponse } from "next/server";
import { buildDefaultDailyStockForDate } from "@/lib/defaults";
import { canAccessUnit, sanitizeText } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import { getTodayDateISO } from "@/lib/stock";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { Drink } from "@/types/pos";

export async function GET(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const stockDate = searchParams.get("date") || getTodayDateISO();
  const requestedUnit = searchParams.get("unitId");
  const effectiveUnitId =
    session.role === "admin" ? requestedUnit : session.unitId;

  let query = supabaseAdmin
    .from("daily_stock")
    .select("*")
    .eq("stock_date", stockDate)
    .order("category", { ascending: true })
    .order("item_name", { ascending: true });

  if (effectiveUnitId && effectiveUnitId !== "all") {
    query = query.or(`unit_id.eq.${effectiveUnitId},unit_id.is.null`);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const items = (data ?? []).map((row) => ({
    ...row,
    initial_qty: Number(row.initial_qty),
    sold_qty: Number(row.sold_qty),
    remaining_qty: Math.max(
      0,
      Number(row.initial_qty) - Number(row.sold_qty)
    ),
    min_alert_qty: Number(row.min_alert_qty),
  }));

  return NextResponse.json({ items });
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
    id?: string;
    stock_date?: string;
    unit_id?: string | null;
    drink_id?: string | null;
    dish_id?: string | null;
    item_name?: string;
    category?: "bebida" | "outro";
    initial_qty?: number;
    min_alert_qty?: number;
  };

  const targetUnitId =
    session.role === "admin" ? body.unit_id ?? null : session.unitId;
  if (targetUnitId && !canAccessUnit(session, targetUnitId)) {
    return forbiddenResponse();
  }

  const stockDate = body.stock_date || getTodayDateISO();
  const initialQty = Math.max(0, Math.floor(Number(body.initial_qty) || 0));
  const minAlertQty = Math.max(0, Math.floor(Number(body.min_alert_qty ?? 5)));
  const itemName = sanitizeText(body.item_name, 100);

  if (!itemName) {
    return NextResponse.json(
      { error: "Nome do item é obrigatório." },
      { status: 400 }
    );
  }

  if (body.id) {
    const { data: existing } = await supabaseAdmin
      .from("daily_stock")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();

    if (existing) {
      const nextInitial = Math.max(Number(existing.sold_qty), initialQty);
      const { data: updated, error } = await supabaseAdmin
        .from("daily_stock")
        .update({
          initial_qty: nextInitial,
          min_alert_qty: minAlertQty,
        })
        .eq("id", body.id)
        .select()
        .single();

      if (error || !updated) {
        return NextResponse.json(
          { error: error?.message ?? "Erro ao atualizar estoque." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        item: {
          ...updated,
          remaining_qty: Math.max(
            0,
            Number(updated.initial_qty) - Number(updated.sold_qty)
          ),
        },
      });
    }
  }

  const { data: created, error } = await supabaseAdmin
    .from("daily_stock")
    .insert({
      stock_date: stockDate,
      unit_id: targetUnitId,
      drink_id: body.drink_id ?? null,
      dish_id: body.dish_id ?? null,
      item_name: itemName,
      category: body.category === "outro" ? "outro" : "bebida",
      initial_qty: initialQty,
      sold_qty: 0,
      min_alert_qty: minAlertQty,
    })
    .select()
    .single();

  if (error || !created) {
    return NextResponse.json(
      { error: error?.message ?? "Erro ao cadastrar estoque." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      item: {
        ...created,
        remaining_qty: Math.max(
          0,
          Number(created.initial_qty) - Number(created.sold_qty)
        ),
      },
    },
    { status: 201 }
  );
}

export async function PUT(req: Request) {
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
    unit_id?: string | null;
    stock_date?: string;
  };
  const targetUnitId =
    session.role === "admin" ? body.unit_id ?? null : session.unitId;
  const stockDate = body.stock_date || getTodayDateISO();

  const [{ data: drinks }, { data: existing }] = await Promise.all([
    supabaseAdmin.from("drinks").select("*").eq("active", true),
    supabaseAdmin
      .from("daily_stock")
      .select("*")
      .eq("stock_date", stockDate),
  ]);

  const existingDrinkIds = new Set(
    (existing ?? [])
      .filter((e) => e.unit_id === targetUnitId && e.drink_id)
      .map((e) => String(e.drink_id))
  );

  const defaults = buildDefaultDailyStockForDate(
    stockDate,
    targetUnitId,
    (drinks ?? []) as Drink[]
  ).filter((d) => d.drink_id && !existingDrinkIds.has(d.drink_id));

  if (defaults.length > 0) {
    const { error } = await supabaseAdmin.from("daily_stock").insert(
      defaults.map((d) => ({
        stock_date: d.stock_date,
        unit_id: d.unit_id,
        drink_id: d.drink_id,
        dish_id: d.dish_id,
        item_name: d.item_name,
        category: d.category,
        initial_qty: d.initial_qty,
        sold_qty: 0,
        min_alert_qty: d.min_alert_qty,
      }))
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { data: allToday } = await supabaseAdmin
    .from("daily_stock")
    .select("*")
    .eq("stock_date", stockDate)
    .order("item_name", { ascending: true });

  return NextResponse.json({
    items: (allToday ?? []).map((row) => ({
      ...row,
      remaining_qty: Math.max(
        0,
        Number(row.initial_qty) - Number(row.sold_qty)
      ),
    })),
  });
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
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("daily_stock")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
