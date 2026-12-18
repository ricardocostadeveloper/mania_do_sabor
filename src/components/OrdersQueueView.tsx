"use client";

import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Printer,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  PAYMENT_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  formatBRL,
  formatDishNumber,
  formatThermalReceiptText,
  formatTime,
} from "@/lib/format";
import type { Order, OrderStatus } from "@/types/pos";

interface OrdersQueueViewProps {
  orders: Order[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onPrintOrder: (order: Order) => void;
}

const FILTERS: { key: "todos" | OrderStatus; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "em_preparo", label: "Na Brasa" },
  { key: "pronto", label: "Pronto" },
  { key: "entregue", label: "Entregue" },
  { key: "cancelado", label: "Cancelados" },
];

export function OrdersQueueView({
  orders,
  loading,
  onRefresh,
  onUpdateStatus,
  onPrintOrder,
}: OrdersQueueViewProps) {
  const [filter, setFilter] = useState<"todos" | OrderStatus>("todos");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    if (filter === "todos") return orders;
    return orders.filter((o) => o.order_status === filter);
  }, [orders, filter]);

  const handleCopy = async (order: Order) => {
    await navigator.clipboard.writeText(formatThermalReceiptText(order));
    setCopiedId(order.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const count =
              f.key === "todos"
                ? orders.length
                : orders.filter((o) => o.order_status === f.key).length;
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#0f146d] text-white shadow-xs"
                    : "border border-stone-200 bg-white text-stone-700 hover:bg-orange-50"
                }`}
              >
                {f.label} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </button>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
          Nenhuma comanda encontrada neste filtro hoje.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-[#ff7a00]">
                        #{String(order.order_number).padStart(3, "0")}
                      </span>
                      <span className="text-base font-bold text-stone-900">
                        {order.customer_name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{formatTime(order.created_at)}</span>
                      <span>•</span>
                      <span>{PAYMENT_LABELS[order.payment_method]}</span>
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      STATUS_COLORS[order.order_status]
                    }`}
                  >
                    {STATUS_LABELS[order.order_status]}
                  </span>
                </div>

                <div className="mt-3 space-y-2 border-t border-stone-100 pt-3 text-sm">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-0.5 rounded-xl bg-stone-50 px-3 py-2"
                    >
                      <div className="flex justify-between font-bold text-stone-900">
                        <span>
                          {item.quantity}x{" "}
                          {item.dish_number
                            ? `[${formatDishNumber(item.dish_number)}] `
                            : ""}
                          {item.dish_name}
                          {item.serving_mode === "simples"
                            ? " (Simples)"
                            : item.serving_mode === "completo"
                              ? " (Completo)"
                              : ""}
                        </span>
                        <span>{formatBRL(item.subtotal)}</span>
                      </div>
                      {item.meat_names && (
                        <div className="text-xs text-stone-700">
                          Carne: {item.meat_names}
                          {item.doneness ? ` (${item.doneness})` : ""}
                        </div>
                      )}
                      {item.included_drink_name && (
                        <div className="text-xs font-semibold text-amber-800">
                          Combo: {item.included_drink_name}
                        </div>
                      )}
                      {item.extra_drink_name && (
                        <div className="text-xs font-semibold text-[#ea580c]">
                          Extra: {item.extra_drink_name}
                        </div>
                      )}
                      {item.removed_garnishes_json.length > 0 && (
                        <div className="inline-block rounded bg-red-100 px-1.5 py-0.5 text-xs font-extrabold text-red-800">
                          SEM: {item.removed_garnishes_json.join(", ")}
                        </div>
                      )}
                      {item.included_garnishes_json.length > 0 && (
                        <div className="text-xs text-stone-500">
                          Acomp:{" "}
                          {item.included_garnishes_json
                            .map((g) => g.name)
                            .join(", ")}
                        </div>
                      )}
                      {item.extra_garnishes_json &&
                        item.extra_garnishes_json.length > 0 && (
                          <div className="text-xs font-semibold text-amber-800">
                            Adicionais:{" "}
                            {item.extra_garnishes_json
                              .map((g) => `+${g.name} (${formatBRL(g.extra_price)})`)
                              .join(", ")}
                          </div>
                        )}
                      {item.item_notes && (
                        <div className="text-xs italic text-stone-500">
                          Obs: {item.item_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {order.notes && (
                  <div className="mt-2 text-xs italic text-stone-600">
                    Obs geral: {order.notes}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2 border-t border-stone-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-500 uppercase">
                    Total
                  </span>
                  <span className="text-lg font-black text-[#ff7a00]">
                    {formatBRL(order.total_amount)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.order_status === "em_preparo" && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(order.id, "pronto")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Marcar Pronto
                    </button>
                  )}
                  {order.order_status === "pronto" && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(order.id, "entregue")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-800 px-3 py-2 text-xs font-bold text-white hover:bg-stone-900"
                    >
                      <Check className="h-4 w-4" />
                      Entregue
                    </button>
                  )}
                  {(order.order_status === "em_preparo" ||
                    order.order_status === "pronto") && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(order.id, "cancelado")}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Cancelar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopy(order)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    {copiedId === order.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onPrintOrder(order)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ff7a00] px-3 py-2 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
