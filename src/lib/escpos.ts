import {
  PAYMENT_LABELS,
  formatBRL,
  formatDateTime,
  formatThermalReceiptText,
} from "@/lib/format";
import type { Order } from "@/types/pos";

function stripAccentsForThermal(text: string): string {
  return text
    .replace(/[\u00A0\u202F]/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Gera comandos ESC/POS (58mm / 32 colunas) para impressoras térmicas
 * como a Kapbom KA-1445.
 */
export function buildEscPosBytes(order: Order): Uint8Array {
  const chunks: number[] = [];
  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushText = (text: string) => {
    const clean = stripAccentsForThermal(text);
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      chunks.push(code <= 0x7f ? code : 0x3f);
    }
  };
  const line = (text = "") => {
    pushText(text);
    pushBytes(0x0a);
  };

  // ESC @ (Inicializa impressora)
  pushBytes(0x1b, 0x40);

  // Centralizar + Negrito
  pushBytes(0x1b, 0x61, 0x01);
  pushBytes(0x1b, 0x45, 0x01);
  line("MANIA DO SABOR");
  line(`COMANDA #${String(order.order_number).padStart(3, "0")}`);
  pushBytes(0x1b, 0x45, 0x00);

  // Alinhar à esquerda
  pushBytes(0x1b, 0x61, 0x00);
  line("--------------------------------");
  line(`Data: ${formatDateTime(order.created_at)}`);
  pushBytes(0x1b, 0x45, 0x01);
  line(`Cliente/Mesa: ${order.customer_name}`);
  pushBytes(0x1b, 0x45, 0x00);
  line("--------------------------------");

  for (let idx = 0; idx < order.items.length; idx++) {
    const item = order.items[idx];
    if (idx > 0) {
      line("- - - - - - - - - - - - - - - -");
    }
    pushBytes(0x1b, 0x45, 0x01);
    const numTag = item.dish_number
      ? `[#${String(item.dish_number).padStart(2, "0")}] `
      : "";
    const modeTag =
      item.serving_mode === "simples"
        ? " (Simples)"
        : item.serving_mode === "completo"
          ? " (Completo)"
          : "";
    line(`${item.quantity}x ${numTag}${item.dish_name}${modeTag} - ${formatBRL(item.subtotal)}`);
    pushBytes(0x1b, 0x45, 0x00);

    if (item.meat_names) {
      const donenessTag = item.doneness ? ` (${item.doneness})` : "";
      line(`  Carne: ${item.meat_names}${donenessTag}`);
    }
    if (item.included_drink_name) {
      line(`  Combo: ${item.included_drink_name}`);
    }
    if (item.extra_drink_name) {
      line(`  Bebida Extra: ${item.extra_drink_name}`);
    }
    if (item.removed_garnishes_json.length > 0) {
      pushBytes(0x1b, 0x45, 0x01);
      line(`  ** SEM: ${item.removed_garnishes_json.join(", ")} **`);
      pushBytes(0x1b, 0x45, 0x00);
    }
    if (item.included_garnishes_json.length > 0) {
      const garns = item.included_garnishes_json.map((g) => g.name).join(", ");
      line(`  Acomp: ${garns}`);
    }
    if (item.extra_garnishes_json && item.extra_garnishes_json.length > 0) {
      const extras = item.extra_garnishes_json
        .map((g) => `+ ${g.name} (${formatBRL(g.extra_price)})`)
        .join(", ");
      line(`  Adicionais: ${extras}`);
    }
    if (item.item_notes) {
      line(`  Obs: ${item.item_notes}`);
    }
  }

  line("--------------------------------");
  line(`Pagto: ${PAYMENT_LABELS[order.payment_method]}`);
  if (
    order.payment_method === "dinheiro" &&
    order.cash_received !== null &&
    order.cash_received > 0
  ) {
    line(`Recebido: ${formatBRL(order.cash_received)}`);
    line(`Troco: ${formatBRL(order.change_amount ?? 0)}`);
  }

  pushBytes(0x1b, 0x45, 0x01);
  line(`TOTAL: ${formatBRL(order.total_amount)}`);
  pushBytes(0x1b, 0x45, 0x00);

  if (order.notes) {
    line("--------------------------------");
    line(`Obs Geral: ${order.notes}`);
  }

  line("--------------------------------");
  pushBytes(0x1b, 0x61, 0x01);
  line("Obrigado pela preferencia!");
  pushBytes(0x0a, 0x0a, 0x0a);

  // GS V 66 0 — Avança e aciona a guilhotina automática (80mm T80C-WF e compatíveis)
  pushBytes(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(chunks);
}

export function buildRawBtUrl(order: Order): string {
  const bytes = buildEscPosBytes(order);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return `rawbt:base64,${base64}`;
}

export async function printViaWebBluetooth(order: Order): Promise<void> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices?: boolean;
        optionalServices?: string[];
      }) => Promise<{
        gatt?: {
          connect: () => Promise<{
            getPrimaryServices: () => Promise<
              Array<{
                getCharacteristics: () => Promise<
                  Array<{
                    properties: {
                      write?: boolean;
                      writeWithoutResponse?: boolean;
                    };
                    writeValue: (val: BufferSource) => Promise<void>;
                  }>
                >;
              }>
            >;
          }>;
        };
      }>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error(
      "Seu navegador não suporta Bluetooth direto (use Chrome no Android ou compartilhar no iPhone)."
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      "000018f0-0000-1000-8000-00805f9b34fb",
      "0000ffe0-0000-1000-8000-00805f9b34fb",
      "49535343-fe7d-4ae5-8fa9-9fafd205e455",
      "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    ],
  });

  const server = await device.gatt?.connect();
  if (!server) {
    throw new Error("Não foi possível conectar na impressora Bluetooth.");
  }

  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    const writable = chars.find(
      (c) => c.properties.writeWithoutResponse || c.properties.write
    );
    if (writable) {
      const payload = buildEscPosBytes(order);
      for (let i = 0; i < payload.length; i += 100) {
        const chunk = payload.slice(i, i + 100);
        await writable.writeValue(chunk);
      }
      return;
    }
  }

  throw new Error(
    "Impressora pareada não expôs canal BLE compatível (use o botão RawBT/Compartilhar)."
  );
}

export async function shareReceiptText(order: Order): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.share) {
    return false;
  }
  await navigator.share({
    title: `Comanda #${String(order.order_number).padStart(3, "0")}`,
    text: formatThermalReceiptText(order),
  });
  return true;
}
