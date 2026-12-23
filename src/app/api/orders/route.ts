import { NextResponse } from "next/server";
import {
  calculateOrderItemTotals,
  isValidPaymentMethod,
  sanitizeText,
} from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import {
  applyStockDelta,
  extractConsumptionFromOrderItems,
  getOperationalDayRangeISO,
  getTodayDateISO,
} from "@/lib/stock";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { DailyStockItem, Drink, OrderItem } from "@/types/pos";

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
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  const requestedUnit = searchParams.get("unitId");

  const effectiveUnitId =
    session.role === "admin" ? requestedUnit : session.unitId;

  let query = supabaseAdmin
    .from("orders")
    .select("*, items:order_items(*)")
    .order("created_at", { ascending: false });

  if (start) query = query.gte("created_at", start);
  if (end) query = query.lte("created_at", end);
  if (effectiveUnitId && effectiveUnitId !== "all") {
    query = query.eq("unit_id", effectiveUnitId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: data ?? [] });
}

interface IncomingOrderItem {
  dish_id: string;
  serving_mode?: "simples" | "completo" | "unico";
  included_garnish_ids?: string[];
  removed_garnishes?: string[];
  extra_garnish_ids?: string[];
  extra_drink_id?: string | null;
  doneness?: string;
  quantity: number;
  item_notes?: string;
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      unit_id?: string | null;
      customer_name?: string;
      payment_method?: unknown;
      cash_received?: number | null;
      notes?: string;
      items?: IncomingOrderItem[];
    };

    const customerName = sanitizeText(body.customer_name, 80);
    if (!customerName) {
      return NextResponse.json(
        { error: "Nome do cliente ou mesa é obrigatório." },
        { status: 400 }
      );
    }

    if (!isValidPaymentMethod(body.payment_method)) {
      return NextResponse.json(
        { error: "Forma de pagamento inválida." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "A comanda precisa ter pelo menos 1 item." },
        { status: 400 }
      );
    }

    const targetUnitId =
      session.role === "admin" ? body.unit_id ?? null : session.unitId;

    if (session.role === "operador" && !targetUnitId) {
      return forbiddenResponse();
    }

    // Busca preços reais do banco para recalcular no servidor
    const [dishRes, meatRes, garnRes, drinkRes] = await Promise.all([
      supabaseAdmin.from("dishes").select("*"),
      supabaseAdmin.from("meats").select("*"),
      supabaseAdmin.from("garnishes").select("*"),
      supabaseAdmin.from("drinks").select("*"),
    ]);

    const dishesMap = new Map(
      (dishRes.data ?? []).map((d) => [String(d.id), d])
    );
    const meatsMap = new Map(
      (meatRes.data ?? []).map((m) => [String(m.id), m])
    );
    const garnishesMap = new Map(
      (garnRes.data ?? []).map((g) => [String(g.id), g])
    );
    const drinksMap = new Map(
      (drinkRes.data ?? []).map((dr) => [String(dr.id), dr])
    );

    let totalAmount = 0;
    const computedItems = body.items.map((raw) => {
      const dish = dishesMap.get(String(raw.dish_id));
      if (!dish) {
        throw new Error("Item do cardápio não encontrado.");
      }

      const mode =
        dish.price_completo !== null &&
        (raw.serving_mode === "simples" || raw.serving_mode === "completo")
          ? raw.serving_mode
          : "unico";

      const basePrice =
        mode === "completo" && dish.price_completo !== null
          ? Number(dish.price_completo)
          : Number(dish.price);

      const extraGarnishes = (
        Array.isArray(raw.extra_garnish_ids) ? raw.extra_garnish_ids : []
      )
        .map((gid) => garnishesMap.get(String(gid)))
        .filter((g): g is NonNullable<typeof g> => Boolean(g));

      const extraDrink = raw.extra_drink_id
        ? drinksMap.get(String(raw.extra_drink_id)) ?? null
        : null;

      const extraPrices = [
        ...extraGarnishes.map((g) => Number(g.extra_price)),
        ...(extraDrink ? [Number(extraDrink.price)] : []),
      ];

      const { unitPrice, subtotal } = calculateOrderItemTotals(
        basePrice,
        extraPrices,
        Number(raw.quantity)
      );

      totalAmount = Number((totalAmount + subtotal).toFixed(2));

      const dishMeats: Array<{ id: string; name: string }> = (
        Array.isArray(dish.meat_ids) ? dish.meat_ids : []
      )
        .map((mid: string) => meatsMap.get(String(mid)))
        .filter(Boolean);

      const includedGarnishes = (
        Array.isArray(raw.included_garnish_ids) ? raw.included_garnish_ids : []
      )
        .map((gid) => garnishesMap.get(String(gid)))
        .filter((g): g is NonNullable<typeof g> => Boolean(g))
        .map((g) => ({ id: g.id, name: g.name, extra_price: 0 }));

      const removedGarnishes = Array.isArray(raw.removed_garnishes)
        ? raw.removed_garnishes.map((s) => sanitizeText(s, 60)).filter(Boolean)
        : [];

      const includedDrink = dish.included_drink_id
        ? drinksMap.get(String(dish.included_drink_id)) ?? null
        : null;

      return {
        dish_id: dish.id,
        dish_number: dish.dish_number,
        dish_name: dish.name,
        category: dish.category,
        serving_mode: mode,
        meat_names: dishMeats.map((m) => m.name).join(", "),
        doneness: sanitizeText(raw.doneness, 40),
        included_drink_name: includedDrink ? includedDrink.name : null,
        extra_drink_name: extraDrink ? extraDrink.name : null,
        included_garnishes_json: includedGarnishes,
        removed_garnishes_json: removedGarnishes,
        extra_garnishes_json: extraGarnishes.map((g) => ({
          id: g.id,
          name: g.name,
          extra_price: Number(g.extra_price),
        })),
        quantity: Number(raw.quantity),
        unit_price: unitPrice,
        subtotal,
        item_notes: sanitizeText(raw.item_notes, 160),
      };
    });

    const cashReceived =
      body.payment_method === "dinheiro" &&
      typeof body.cash_received === "number" &&
      body.cash_received > 0
        ? Number(body.cash_received.toFixed(2))
        : null;
    const changeAmount =
      cashReceived !== null && cashReceived > totalAmount
        ? Number((cashReceived - totalAmount).toFixed(2))
        : cashReceived !== null
          ? 0
          : null;

    const today = getTodayDateISO();
    const { data: stockRows } = await supabaseAdmin
      .from("daily_stock")
      .select("*")
      .eq("stock_date", today);

    const relevantStock: DailyStockItem[] = (stockRows ?? [])
      .filter(
        (s) => !targetUnitId || s.unit_id === targetUnitId || s.unit_id === null
      )
      .map((row) => ({
        ...row,
        initial_qty: Number(row.initial_qty),
        sold_qty: Number(row.sold_qty),
        remaining_qty: Math.max(
          0,
          Number(row.initial_qty) - Number(row.sold_qty)
        ),
        min_alert_qty: Number(row.min_alert_qty),
      }));

    let stockUpdates: DailyStockItem[] = [];
    if (relevantStock.length > 0) {
      const consumptions = extractConsumptionFromOrderItems(
        computedItems as OrderItem[],
        (drinkRes.data ?? []) as Drink[]
      );
      const { updated, changedIds } = applyStockDelta(
        relevantStock,
        consumptions,
        "debit"
      );
      stockUpdates = updated.filter((u) => changedIds.includes(u.id));
    }

    const { start: opStart } = getOperationalDayRangeISO();
    let lastOrderQuery = supabaseAdmin
      .from("orders")
      .select("order_number")
      .gte("created_at", opStart)
      .order("order_number", { ascending: false })
      .limit(1);
    if (targetUnitId) {
      lastOrderQuery = lastOrderQuery.eq("unit_id", targetUnitId);
    }
    const { data: lastOrders } = await lastOrderQuery;
    const nextOrderNumber =
      (lastOrders && lastOrders[0] ? Number(lastOrders[0].order_number) : 0) +
      1;

    const orderPayload = {
      unit_id: targetUnitId,
      created_by_name: session.name,
      customer_name: customerName,
      payment_method: body.payment_method,
      cash_received: cashReceived,
      change_amount: changeAmount,
      order_status: "em_preparo",
      total_amount: totalAmount,
      notes: sanitizeText(body.notes, 200),
    };

    let { data: orderRow, error: orderErr } = await supabaseAdmin
      .from("orders")
      .insert({ ...orderPayload, order_number: nextOrderNumber })
      .select()
      .single();

    // Fallback caso a coluna order_number no Supabase ainda esteja GENERATED ALWAYS
    if (orderErr && orderErr.code === "428C9") {
      const retry = await supabaseAdmin
        .from("orders")
        .insert(orderPayload)
        .select()
        .single();
      orderRow = retry.data;
      orderErr = retry.error;
    }

    if (orderErr || !orderRow) {
      return NextResponse.json(
        { error: orderErr?.message ?? "Erro ao criar pedido." },
        { status: 500 }
      );
    }

    const { data: insertedItems, error: itemsErr } = await supabaseAdmin
      .from("order_items")
      .insert(
        computedItems.map((it) => ({
          ...it,
          order_id: orderRow.id,
        }))
      )
      .select();

    if (itemsErr) {
      return NextResponse.json({ error: itemsErr.message }, { status: 500 });
    }

    for (const st of stockUpdates) {
      await supabaseAdmin
        .from("daily_stock")
        .update({ sold_qty: st.sold_qty })
        .eq("id", st.id);
    }

    return NextResponse.json(
      { order: { ...orderRow, items: insertedItems ?? [] } },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dados inválidos." },
      { status: 400 }
    );
  }
}
