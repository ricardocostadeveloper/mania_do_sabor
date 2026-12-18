import type { Order, OrderStatus, PaymentMethod } from "@/types/pos";

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value) || 0);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDishNumber(num: number | null | undefined): string {
  if (!num || num <= 0) return "";
  return `#${String(num).padStart(2, "0")}`;
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao_credito: "Cartão Crédito",
  cartao_debito: "Cartão Débito",
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  em_preparo: "Em Preparo",
  pronto: "Pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  em_preparo: "bg-amber-100 text-amber-900 border-amber-300",
  pronto: "bg-emerald-100 text-emerald-800 border-emerald-300",
  entregue: "bg-stone-100 text-stone-700 border-stone-300",
  cancelado: "bg-red-100 text-red-800 border-red-300",
};

/**
 * Formata a comanda em 32 colunas para impressoras térmicas 58mm
 * (ex: Kapbom KA-1445 via RawBT / Bluetooth no celular).
 */
export function formatThermalReceiptText(order: Order): string {
  const line = "--------------------------------";
  const lines: string[] = [
    "       MANIA DO SABOR",
    `COMANDA #${String(order.order_number).padStart(3, "0")}`,
    `Data: ${formatDateTime(order.created_at)}`,
    `Cliente/Mesa: ${order.customer_name}`,
    line,
  ];

  for (let idx = 0; idx < order.items.length; idx++) {
    const item = order.items[idx];
    if (idx > 0) {
      lines.push("- - - - - - - - - - - - - - - -");
    }
    const numTag = item.dish_number ? `[#${String(item.dish_number).padStart(2, "0")}] ` : "";
    const modeTag =
      item.serving_mode === "simples"
        ? " (Simples)"
        : item.serving_mode === "completo"
          ? " (Completo)"
          : "";
    lines.push(
      `${item.quantity}x ${numTag}${item.dish_name}${modeTag} - ${formatBRL(item.subtotal)}`
    );
    if (item.meat_names) {
      const donenessTag = item.doneness ? ` (${item.doneness})` : "";
      lines.push(`   Carne: ${item.meat_names}${donenessTag}`);
    }
    if (item.included_drink_name) {
      lines.push(`   Combo: ${item.included_drink_name}`);
    }
    if (item.extra_drink_name) {
      lines.push(`   Bebida Extra: ${item.extra_drink_name}`);
    }
    if (item.removed_garnishes_json.length > 0) {
      lines.push(`   ** SEM: ${item.removed_garnishes_json.join(", ")} **`);
    }
    if (item.included_garnishes_json.length > 0) {
      const garns = item.included_garnishes_json.map((g) => g.name).join(", ");
      lines.push(`   Acomp: ${garns}`);
    }
    if (item.extra_garnishes_json && item.extra_garnishes_json.length > 0) {
      const extras = item.extra_garnishes_json
        .map((g) => `+ ${g.name} (${formatBRL(g.extra_price)})`)
        .join(", ");
      lines.push(`   Adicionais: ${extras}`);
    }
    if (item.item_notes) {
      lines.push(`   Obs: ${item.item_notes}`);
    }
  }

  lines.push(line);
  lines.push(`Pagamento: ${PAYMENT_LABELS[order.payment_method]}`);
  if (
    order.payment_method === "dinheiro" &&
    order.cash_received !== null &&
    order.cash_received > 0
  ) {
    lines.push(`Recebido: ${formatBRL(order.cash_received)}`);
    lines.push(`Troco: ${formatBRL(order.change_amount ?? 0)}`);
  }
  lines.push(`TOTAL: ${formatBRL(order.total_amount)}`);

  if (order.notes) {
    lines.push(line);
    lines.push(`Obs Geral: ${order.notes}`);
  }

  lines.push(line);
  lines.push("   Obrigado pela preferencia!");
  lines.push("");

  return lines.join("\n");
}
