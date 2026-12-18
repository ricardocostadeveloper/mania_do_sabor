"use client";

import { useMemo, useState } from "react";
import { DollarSign, Lock, Printer, Unlock } from "lucide-react";
import { PAYMENT_LABELS, formatBRL, formatDateTime } from "@/lib/format";
import type { CashSession, Order, PaymentMethod } from "@/types/pos";

interface CashRegisterViewProps {
  orders: Order[];
  sessions: CashSession[];
  onOpenCash: (openingAmount: number, notes: string) => Promise<void>;
  onCloseCash: (
    sessionId: string,
    closingAmount: number,
    notes: string
  ) => Promise<void>;
}

export function CashRegisterView({
  orders,
  sessions,
  onOpenCash,
  onCloseCash,
}: CashRegisterViewProps) {
  const [openingInput, setOpeningInput] = useState("0,00");
  const [closingInput, setClosingInput] = useState("");
  const [cashNotes, setCashNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const activeSession = useMemo(
    () => sessions.find((s) => s.status === "aberto") ?? null,
    [sessions]
  );

  const validOrders = useMemo(
    () => orders.filter((o) => o.order_status !== "cancelado"),
    [orders]
  );

  const summary = useMemo(() => {
    const byPayment: Record<PaymentMethod, number> = {
      pix: 0,
      dinheiro: 0,
      cartao_credito: 0,
      cartao_debito: 0,
    };

    let total = 0;
    for (const order of validOrders) {
      total += order.total_amount;
      byPayment[order.payment_method] += order.total_amount;
    }

    const count = validOrders.length;
    const averageTicket = count > 0 ? total / count : 0;
    const expectedCash =
      (activeSession?.opening_amount ?? 0) + byPayment.dinheiro;

    return {
      total,
      count,
      averageTicket,
      byPayment,
      expectedCash,
    };
  }, [validOrders, activeSession]);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const amount = Number(openingInput.replace(",", ".")) || 0;
      await onOpenCash(amount, cashNotes);
      setCashNotes("");
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setBusy(true);
    try {
      const amount =
        closingInput.trim() === ""
          ? summary.expectedCash
          : Number(closingInput.replace(",", ".")) || 0;
      await onCloseCash(activeSession.id, amount, cashNotes);
      setClosingInput("");
      setCashNotes("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cards de resumo do dia */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Faturamento Hoje
          </div>
          <div className="mt-1 text-2xl font-black text-[#ff7a00]">
            {formatBRL(summary.total)}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Pedidos Válidos
          </div>
          <div className="mt-1 text-2xl font-black text-stone-900">
            {summary.count}
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold text-stone-500 uppercase">
            Ticket Médio
          </div>
          <div className="mt-1 text-2xl font-black text-stone-900">
            {formatBRL(summary.averageTicket)}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
          <div className="text-xs font-bold text-emerald-800 uppercase">
            Esperado na Gaveta
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-700">
            {formatBRL(summary.expectedCash)}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700">
            Abertura + vendas em dinheiro
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Totais por forma de pagamento */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
              <DollarSign className="h-5 w-5 text-[#ff7a00]" />
              Entradas por Forma de Pagamento
            </h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Resumo
            </button>
          </div>

          <div className="mt-4 divide-y divide-stone-100">
            {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
              <div
                key={method}
                className="flex items-center justify-between py-3 text-sm"
              >
                <span className="font-medium text-stone-700">
                  {PAYMENT_LABELS[method]}
                </span>
                <span className="font-bold text-stone-900">
                  {formatBRL(summary.byPayment[method])}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Controle de Abertura/Fechamento */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-6">
          <h2 className="text-base font-extrabold text-stone-900">
            Controle de Caixa
          </h2>

          {activeSession ? (
            <form onSubmit={handleClose} className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <Unlock className="h-4 w-4" />
                  Caixa Aberto
                </div>
                <div className="text-xs text-emerald-700">
                  Troco inicial: {formatBRL(activeSession.opening_amount)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Valor contado no fechamento (deixe em branco para{" "}
                  {formatBRL(summary.expectedCash)})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={closingInput}
                  onChange={(e) => setClosingInput(e.target.value)}
                  placeholder={summary.expectedCash.toFixed(2).replace(".", ",")}
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Observações do fechamento
                </label>
                <input
                  type="text"
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="Ex: sangria, diferença de troco..."
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f146d] px-4 py-3 text-sm font-bold text-white hover:bg-[#1a2296] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                Fechar Caixa do Dia
              </button>
            </form>
          ) : (
            <form onSubmit={handleOpen} className="mt-4 space-y-4">
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-600">
                Nenhum caixa aberto no momento. Informe o valor inicial (troco na
                gaveta) para abrir.
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Valor inicial (Troco na gaveta)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="Ex: turno manhã/tarde"
                  className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff7a00] px-4 py-3 text-sm font-bold text-white hover:bg-[#ea580c] disabled:opacity-60"
              >
                <Unlock className="h-4 w-4" />
                Abrir Caixa
              </button>
            </form>
          )}

          {sessions.length > 0 && (
            <div className="mt-5 border-t border-stone-100 pt-4">
              <h3 className="text-xs font-bold text-stone-500 uppercase">
                Sessões de Hoje
              </h3>
              <div className="mt-2 space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-stone-800">
                        {s.status === "aberto" ? "Aberto" : "Fechado"}
                      </span>{" "}
                      • {formatDateTime(s.opened_at)}
                    </div>
                    <div className="font-semibold text-stone-700">
                      Inicial: {formatBRL(s.opening_amount)}
                      {s.closing_amount !== null &&
                        ` | Final: ${formatBRL(s.closing_amount)}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
