"use client";

import { useState } from "react";
import {
  Bluetooth,
  Check,
  Copy,
  Printer,
  Share2,
  Smartphone,
  X,
} from "lucide-react";
import {
  buildRawBtUrl,
  printViaWebBluetooth,
  shareReceiptText,
} from "@/lib/escpos";
import {
  PAYMENT_LABELS,
  formatBRL,
  formatDateTime,
  formatDishNumber,
  formatThermalReceiptText,
} from "@/lib/format";
import type { Order } from "@/types/pos";

interface ReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export function ReceiptModal({ order, onClose }: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [btBusy, setBtBusy] = useState(false);
  const [btStatus, setBtStatus] = useState<string | null>(null);

  if (!order) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = async () => {
    const text = formatThermalReceiptText(order);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    setBtStatus(null);
    try {
      const shared = await shareReceiptText(order);
      if (!shared) {
        await handleCopy();
        setBtStatus("Texto copiado! Cole no app da sua impressora.");
      }
    } catch {
      // Usuário cancelou compartilhamento
    }
  };

  const handleWebBluetooth = async () => {
    setBtStatus(null);
    setBtBusy(true);
    try {
      await printViaWebBluetooth(order);
      setBtStatus("Comanda enviada via Bluetooth!");
    } catch (err) {
      setBtStatus(
        err instanceof Error
          ? err.message
          : "Não foi possível imprimir via Bluetooth direto."
      );
    } finally {
      setBtBusy(false);
    }
  };

  const rawBtHref = buildRawBtUrl(order);

  return (
    <>
      {/* Modal interativo (oculto na impressão) */}
      <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
        <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
          <div className="flex items-center justify-between border-b border-[#ff7a00]/30 bg-[#0f146d] px-4 py-3 text-white">
            <div>
              <h3 className="font-bold text-amber-400">
                Comanda #{String(order.order_number).padStart(3, "0")}
              </h3>
              <p className="text-xs text-stone-300">
                Pronta para Kapbom KA-1445 (58mm)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-300 hover:bg-[#1a2296]"
              aria-label="Fechar comanda"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="overflow-y-auto bg-stone-100 p-4">
            <div className="mx-auto w-[240px] rounded-md border border-dashed border-stone-300 bg-amber-50/70 p-3 font-mono text-xs leading-relaxed text-stone-900 shadow-xs">
              <div className="text-center font-bold text-[#0f146d]">MANIA DO SABOR</div>
              <div className="text-center text-[11px]">
                COMANDA #{String(order.order_number).padStart(3, "0")}
              </div>
              <div className="my-1.5 border-t border-dashed border-stone-400" />
              <div>Data: {formatDateTime(order.created_at)}</div>
              <div className="font-bold">
                Cliente/Mesa: {order.customer_name}
              </div>
              <div className="my-1.5 border-t border-dashed border-stone-400" />

              <div className="space-y-2.5">
                {order.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className={
                      idx > 0
                        ? "border-t border-dashed border-stone-400 pt-2"
                        : ""
                    }
                  >
                    <div className="flex justify-between font-bold">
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
                      <div>
                        Carne: {item.meat_names}
                        {item.doneness ? ` (${item.doneness})` : ""}
                      </div>
                    )}
                    {item.included_drink_name && (
                      <div>Combo: {item.included_drink_name}</div>
                    )}
                    {item.extra_drink_name && (
                      <div>Extra: {item.extra_drink_name}</div>
                    )}
                    {item.removed_garnishes_json.length > 0 && (
                      <div className="font-bold text-red-700">
                        ** SEM: {item.removed_garnishes_json.join(", ")} **
                      </div>
                    )}
                    {item.included_garnishes_json.length > 0 && (
                      <div>
                        Acomp:{" "}
                        {item.included_garnishes_json
                          .map((g) => g.name)
                          .join(", ")}
                      </div>
                    )}
                    {item.extra_garnishes_json &&
                      item.extra_garnishes_json.length > 0 && (
                        <div className="font-semibold">
                          Adicionais:{" "}
                          {item.extra_garnishes_json
                            .map(
                              (g) => `+${g.name} (${formatBRL(g.extra_price)})`
                            )
                            .join(", ")}
                        </div>
                      )}
                    {item.item_notes && <div>Obs: {item.item_notes}</div>}
                  </div>
                ))}
              </div>

              <div className="my-1.5 border-t border-dashed border-stone-400" />
              <div>Pagto: {PAYMENT_LABELS[order.payment_method]}</div>
              {order.payment_method === "dinheiro" &&
                order.cash_received !== null &&
                order.cash_received > 0 && (
                  <>
                    <div>Recebido: {formatBRL(order.cash_received)}</div>
                    <div>Troco: {formatBRL(order.change_amount ?? 0)}</div>
                  </>
                )}
              <div className="mt-1 flex justify-between text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatBRL(order.total_amount)}</span>
              </div>

              {order.notes && (
                <>
                  <div className="my-1.5 border-t border-dashed border-stone-400" />
                  <div>Obs Geral: {order.notes}</div>
                </>
              )}

              <div className="my-1.5 border-t border-dashed border-stone-400" />
              <div className="text-center text-[11px]">
                Obrigado pela preferência!
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-100 bg-white p-3.5">
            {btStatus && (
              <div className="rounded-xl border border-[#ff7a00]/30 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                {btStatus}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0f146d] px-3 py-3 text-xs font-bold text-white hover:bg-[#1a2296]"
              >
                <Share2 className="h-4 w-4" />
                Enviar p/ App (iPhone)
              </button>

              <a
                href={rawBtHref}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#ff7a00] px-3 py-3 text-xs font-bold text-white shadow-xs hover:bg-[#ea580c]"
              >
                <Smartphone className="h-4 w-4" />
                Imprimir RawBT (Android)
              </a>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={btBusy}
                onClick={handleWebBluetooth}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2 py-2.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-60"
                title="Bluetooth direto (Chrome Android/PC)"
              >
                <Bluetooth className="h-3.5 w-3.5 text-sky-600" />
                {btBusy ? "..." : "BT Direto"}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2 py-2.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
              >
                {copied ? (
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
                onClick={handlePrint}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2 py-2.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Printer className="h-3.5 w-3.5" />
                Sistema
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Área exclusiva de impressão 58mm */}
      <div className="print-only">
        <div style={{ textAlign: "center", fontWeight: "bold" }}>
          MANIA DO SABOR
        </div>
        <div style={{ textAlign: "center", fontWeight: "bold" }}>
          COMANDA #{String(order.order_number).padStart(3, "0")}
        </div>
        <div>--------------------------------</div>
        <div>Data: {formatDateTime(order.created_at)}</div>
        <div style={{ fontWeight: "bold" }}>
          Cliente/Mesa: {order.customer_name}
        </div>
        <div>--------------------------------</div>
        {order.items.map((item, idx) => (
          <div
            key={item.id}
            style={{
              marginBottom: "6px",
              paddingTop: idx > 0 ? "6px" : "0px",
              borderTop: idx > 0 ? "1px dashed #000000" : "none",
            }}
          >
            <div style={{ fontWeight: "bold" }}>
              {item.quantity}x{" "}
              {item.dish_number
                ? `[${formatDishNumber(item.dish_number)}] `
                : ""}
              {item.dish_name}
              {item.serving_mode === "simples"
                ? " (Simples)"
                : item.serving_mode === "completo"
                  ? " (Completo)"
                  : ""} - {formatBRL(item.subtotal)}
            </div>
            {item.meat_names && (
              <div>
                Carne: {item.meat_names}
                {item.doneness ? ` (${item.doneness})` : ""}
              </div>
            )}
            {item.included_drink_name && (
              <div>Combo: {item.included_drink_name}</div>
            )}
            {item.extra_drink_name && (
              <div>Extra: {item.extra_drink_name}</div>
            )}
            {item.removed_garnishes_json.length > 0 && (
              <div style={{ fontWeight: "bold" }}>
                ** SEM: {item.removed_garnishes_json.join(", ")} **
              </div>
            )}
            {item.included_garnishes_json.length > 0 && (
              <div>
                Acomp:{" "}
                {item.included_garnishes_json.map((g) => g.name).join(", ")}
              </div>
            )}
            {item.extra_garnishes_json &&
              item.extra_garnishes_json.length > 0 && (
                <div style={{ fontWeight: "bold" }}>
                  Adicionais:{" "}
                  {item.extra_garnishes_json
                    .map((g) => `+${g.name} (${formatBRL(g.extra_price)})`)
                    .join(", ")}
                </div>
              )}
            {item.item_notes && <div>Obs: {item.item_notes}</div>}
          </div>
        ))}
        <div>--------------------------------</div>
        <div>Pagto: {PAYMENT_LABELS[order.payment_method]}</div>
        {order.payment_method === "dinheiro" &&
          order.cash_received !== null &&
          order.cash_received > 0 && (
            <>
              <div>Recebido: {formatBRL(order.cash_received)}</div>
              <div>Troco: {formatBRL(order.change_amount ?? 0)}</div>
            </>
          )}
        <div style={{ fontWeight: "bold", fontSize: "13px", marginTop: "2px" }}>
          TOTAL: {formatBRL(order.total_amount)}
        </div>
        {order.notes && (
          <>
            <div>--------------------------------</div>
            <div>Obs: {order.notes}</div>
          </>
        )}
        <div>--------------------------------</div>
        <div style={{ textAlign: "center" }}>Obrigado pela preferencia!</div>
      </div>
    </>
  );
}
