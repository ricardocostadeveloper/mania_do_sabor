import { NextResponse } from "next/server";
import { canAccessUnit } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import {
  applyStockDelta,
  extractConsumptionFromOrderItems,
} from "@/lib/stock";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import type { DailyStockItem, Drink, OrderItem, OrderStatus } from "@/types/pos";

const VALID_STATUS: OrderStatus[] = [
  "em_preparo",
  "pronto",
  "entregue",
  "cancelado",
];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const body = (await req.json()) as { order_status?: OrderStatus };
  if (!body.order_status || !VALID_STATUS.includes(body.order_status)) {
    return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from("orders")
    .select("id, unit_id, order_status, created_at, items:order_items(*)")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return NextResponse.json(
      { error: "Pedido não encontrado." },
      { status: 404 }
    );
  }

  if (!canAccessUnit(session, existing.unit_id)) {
    return forbiddenResponse();
  }

  if (existing.order_status !== body.order_status) {
    const wasCancelled = existing.order_status === "cancelado";
    const willCancel = body.order_status === "cancelado";
    if (willCancel || wasCancelled) {
      const orderDate = String(existing.created_at).slice(0, 10);
      const [{ data: stockRows }, { data: drinksRows }] = await Promise.all([
        supabaseAdmin
          .from("daily_stock")
          .select("*")
          .eq("stock_date", orderDate),
        supabaseAdmin.from("drinks").select("*"),
      ]);

      const relevantStock: DailyStockItem[] = (stockRows ?? [])
        .filter(
          (s) =>
            !existing.unit_id ||
            s.unit_id === existing.unit_id ||
            s.unit_id === null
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

      if (relevantStock.length > 0) {
        const consumptions = extractConsumptionFromOrderItems(
          (existing.items ?? []) as OrderItem[],
          (drinksRows ?? []) as Drink[]
        );
        const { updated, changedIds } = applyStockDelta(
          relevantStock,
          consumptions,
          willCancel ? "credit" : "debit"
        );
        for (const st of updated.filter((u) => changedIds.includes(u.id))) {
          await supabaseAdmin
            .from("daily_stock")
            .update({ sold_qty: st.sold_qty })
            .eq("id", st.id);
        }
      }
    }
  }

  const { error } = await supabaseAdmin
    .from("orders")
    .update({ order_status: body.order_status })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
