"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  Calendar,
  Printer,
  Search,
  TrendingUp,
} from "lucide-react";
import { fetchOrdersByRange } from "@/lib/data";
import {
  PAYMENT_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  formatBRL,
  formatDateTime,
} from "@/lib/format";
import type { Order, PaymentMethod, Unit } from "@/types/pos";

interface DashboardViewProps {
  selectedUnitId: string;
  units: Unit[];
  onPrintOrder: (order: Order) => void;
}

type PresetPeriod = "hoje" | "turno" | "7dias" | "30dias" | "personalizado";

function toLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DashboardView({
  selectedUnitId,
  units,
  onPrintOrder,
}: DashboardViewProps) {
  const todayStr = useMemo(() => toLocalDateInput(new Date()), []);
  const [preset, setPreset] = useState<PresetPeriod>("7dias");
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toLocalDateInput(d);
  });
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [startTime, setStartTime] = useState<string>("00:00");
  const [endTime, setEndTime] = useState<string>("23:59");
  const [searchTerm, setSearchTerm] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);

  const applyPreset = (next: PresetPeriod) => {
    setPreset(next);
    const now = new Date();
    const end = toLocalDateInput(now);
    if (next === "hoje") {
      setStartDate(end);
      setEndDate(end);
      setStartTime("00:00");
      setEndTime("23:59");
    } else if (next === "turno") {
      const start = new Date(now);
      const finish = new Date(now);
      if (now.getHours() < 6) {
        start.setDate(start.getDate() - 1);
      } else {
        finish.setDate(finish.getDate() + 1);
      }
      setStartDate(toLocalDateInput(start));
      setEndDate(toLocalDateInput(finish));
      setStartTime("20:00");
      setEndTime("01:00");
    } else if (next === "7dias") {
      const start = new Date();
      start.setDate(now.getDate() - 6);
      setStartDate(toLocalDateInput(start));
      setEndDate(end);
      setStartTime("00:00");
      setEndTime("23:59");
    } else if (next === "30dias") {
      const start = new Date();
      start.setDate(now.getDate() - 29);
      setStartDate(toLocalDateInput(start));
      setEndDate(end);
      setStartTime("00:00");
      setEndTime("23:59");
    }
  };

  const loadPeriod = useCallback(async () => {
    if (!startDate || !endDate) return;
    setLoading(true);
    try {
      const safeStart = startTime || "00:00";
      const safeEnd = endTime || "23:59";
      const start = new Date(`${startDate}T${safeStart}:00`);
      const end = new Date(`${endDate}T${safeEnd}:59.999`);
      const data = await fetchOrdersByRange(
        start.toISOString(),
        end.toISOString(),
        selectedUnitId
      );
      setOrders(data);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, startTime, endTime, selectedUnitId]);

  useEffect(() => {
    void loadPeriod();
  }, [loadPeriod]);

  const validOrders = useMemo(
    () => orders.filter((o) => o.order_status !== "cancelado"),
    [orders]
  );

  const stats = useMemo(() => {
    const byPayment: Record<PaymentMethod, number> = {
      pix: 0,
      dinheiro: 0,
      cartao_credito: 0,
      cartao_debito: 0,
    };

    const dailyMap = new Map<
      string,
      { dateKey: string; label: string; total: number; count: number }
    >();

    let totalRevenue = 0;

    for (const order of validOrders) {
      totalRevenue += order.total_amount;
      byPayment[order.payment_method] += order.total_amount;

      const d = new Date(order.created_at);
      const dateKey = toLocalDateInput(d);
      const label = new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        weekday: "short",
      }).format(d);

      const current = dailyMap.get(dateKey) ?? {
        dateKey,
        label,
        total: 0,
        count: 0,
      };
      current.total += order.total_amount;
      current.count += 1;
      dailyMap.set(dateKey, current);
    }

    const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
    const maxDaily = Math.max(
      1,
      ...dailyBreakdown.map((item) => item.total)
    );

    const count = validOrders.length;
    const averageTicket = count > 0 ? totalRevenue / count : 0;

    const unitMap = new Map<
      string,
      { unitId: string; unitName: string; total: number; count: number }
    >();
    for (const u of units) {
      unitMap.set(u.id, {
        unitId: u.id,
        unitName: u.name,
        total: 0,
        count: 0,
      });
    }
    for (const order of validOrders) {
      const key = order.unit_id ?? "sem-unidade";
      const existing = unitMap.get(key) ?? {
        unitId: key,
        unitName: "Sem unidade",
        total: 0,
        count: 0,
      };
      existing.total += order.total_amount;
      existing.count += 1;
      unitMap.set(key, existing);
    }
    const unitBreakdown = Array.from(unitMap.values()).sort(
      (a, b) => b.total - a.total
    );

    return {
      totalRevenue,
      count,
      averageTicket,
      byPayment,
      dailyBreakdown,
      maxDaily,
      unitBreakdown,
    };
  }, [validOrders, units]);

  const filteredHistory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.customer_name.toLowerCase().includes(q) ||
        String(o.order_number).includes(q)
    );
  }, [orders, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Filtros de Período / Dia */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "hoje", label: "Hoje" },
                { key: "turno", label: "Turno Noite (20h–01h)" },
                { key: "7dias", label: "Últimos 7 dias" },
                { key: "30dias", label: "Últimos 30 dias" },
                { key: "personalizado", label: "Período personalizado" },
              ] as { key: PresetPeriod; label: string }[]
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => applyPreset(btn.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  preset === btn.key
                    ? "bg-[#ff7a00] text-white shadow-xs"
                    : "border border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="h-4 w-4 text-[#ff7a00]" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset("personalizado");
                setStartDate(e.target.value);
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-700"
            />
            <input
              type="time"
              value={startTime}
              onChange={(e) => {
                setPreset("personalizado");
                setStartTime(e.target.value);
              }}
              aria-label="Horário inicial"
              className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-semibold text-stone-700"
            />
            <span className="text-stone-400">até</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset("personalizado");
                setEndDate(e.target.value);
              }}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 font-semibold text-stone-700"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => {
                setPreset("personalizado");
                setEndTime(e.target.value);
              }}
              aria-label="Horário final"
              className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 font-semibold text-stone-700"
            />
          </div>
        </div>
      </section>

      {/* KPIs do Período */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#0f146d]/20 bg-gradient-to-br from-[#0f146d] to-[#ff7a00] p-4 text-white shadow-xs">
          <div className="text-xs font-bold text-orange-100 uppercase">
            Faturamento do Período
          </div>
          <div className="mt-1 text-2xl font-black">
            {formatBRL(stats.totalRevenue)}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Pedidos Concluídos/Válidos
          </div>
          <div className="mt-1 text-2xl font-black text-stone-900">
            {stats.count}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Ticket Médio
          </div>
          <div className="mt-1 text-2xl font-black text-stone-900">
            {formatBRL(stats.averageTicket)}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Pix + Cartão + Dinheiro
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-stone-700">
            <div className="flex justify-between">
              <span>Pix:</span>
              <span className="font-bold">{formatBRL(stats.byPayment.pix)}</span>
            </div>
            <div className="flex justify-between">
              <span>Dinheiro:</span>
              <span className="font-bold">
                {formatBRL(stats.byPayment.dinheiro)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Cartões:</span>
              <span className="font-bold">
                {formatBRL(
                  stats.byPayment.cartao_credito + stats.byPayment.cartao_debito
                )}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Faturamento por Unidade (quando Admin vê todas as unidades) */}
      {selectedUnitId === "all" && stats.unitBreakdown.length > 0 && (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
            <Building2 className="h-5 w-5 text-[#ff7a00]" />
            Faturamento por Unidade
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats.unitBreakdown.map((u) => (
              <div
                key={u.unitId}
                className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5"
              >
                <div className="text-sm font-bold text-stone-900">
                  {u.unitName}
                </div>
                <div className="mt-1 text-xl font-black text-[#ff7a00]">
                  {formatBRL(u.total)}
                </div>
                <div className="text-xs text-stone-500">
                  {u.count} {u.count === 1 ? "pedido" : "pedidos"} no período
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Faturamento por Dia */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
            <BarChart3 className="h-5 w-5 text-[#ff7a00]" />
            Faturamento por Dia
          </h2>
          <span className="text-xs text-stone-500">
            Clique em um dia para filtrar exatamente aquela data
          </span>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-stone-500">Carregando dados...</p>
        ) : stats.dailyBreakdown.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">
            Nenhum pedido válido encontrado neste período.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {stats.dailyBreakdown.map((day) => {
              const pct = Math.round((day.total / stats.maxDaily) * 100);
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => {
                    setPreset("personalizado");
                    setStartDate(day.dateKey);
                    setEndDate(day.dateKey);
                  }}
                  className="block w-full rounded-xl border border-stone-100 bg-stone-50/60 p-3 text-left transition hover:border-[#ff7a00]/30 hover:bg-amber-50/40"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-stone-800 capitalize">
                      {day.label}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-stone-500">
                        {day.count} {day.count === 1 ? "pedido" : "pedidos"}
                      </span>
                      <span className="font-extrabold text-[#ff7a00]">
                        {formatBRL(day.total)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                    <div
                      className="h-full rounded-full bg-[#ff7a00]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Histórico Completo de Pedidos do Período */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
            <TrendingUp className="h-5 w-5 text-[#ff7a00]" />
            Histórico de Pedidos ({filteredHistory.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar cliente ou nº..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pr-3 pl-9 text-xs outline-none focus:border-[#ff7a00] focus:bg-white"
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">
            Nenhum pedido encontrado para o filtro selecionado.
          </p>
        ) : (
          <>
            {/* Cards para Celular (< md) */}
            <div className="mt-4 space-y-3 md:hidden">
              {filteredHistory.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-[#ff7a00]">
                          #{String(order.order_number).padStart(3, "0")}
                        </span>
                        <span className="font-bold text-stone-900">
                          {order.customer_name}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {formatDateTime(order.created_at)} •{" "}
                        {PAYMENT_LABELS[order.payment_method]}
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        STATUS_COLORS[order.order_status]
                      }`}
                    >
                      {STATUS_LABELS[order.order_status]}
                    </span>
                  </div>

                  <div className="mt-2 text-xs text-stone-600">
                    {order.items
                      .map(
                        (it) =>
                          `${it.quantity}x ${it.dish_name}${it.meat_names ? ` (${it.meat_names})` : ""}`
                      )
                      .join(", ")}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-stone-200 pt-2">
                    <span className="text-sm font-black text-stone-900">
                      {formatBRL(order.total_amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPrintOrder(order)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#ff7a00] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Comanda
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabela para Tablet/Desktop (md+) */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-xs text-stone-500 uppercase">
                    <th className="py-2 pr-3">Pedido</th>
                    <th className="py-2 pr-3">Data / Hora</th>
                    <th className="py-2 pr-3">Cliente</th>
                    <th className="py-2 pr-3">Itens</th>
                    <th className="py-2 pr-3">Pagamento</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2 text-right">Comanda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredHistory.map((order) => (
                    <tr key={order.id} className="hover:bg-orange-50/30">
                      <td className="py-2.5 pr-3 font-black text-[#ea580c]">
                        #{String(order.order_number).padStart(3, "0")}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-stone-600">
                        {formatDateTime(order.created_at)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-stone-900">
                        {order.customer_name}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-stone-600">
                        {order.items
                          .map(
                            (it) =>
                              `${it.quantity}x ${it.dish_name}${it.meat_names ? ` (${it.meat_names})` : ""}`
                          )
                          .join(", ")}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-stone-700">
                        {PAYMENT_LABELS[order.payment_method]}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                            STATUS_COLORS[order.order_status]
                          }`}
                        >
                          {STATUS_LABELS[order.order_status]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold text-stone-900">
                        {formatBRL(order.total_amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onPrintOrder(order)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
