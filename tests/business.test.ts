import { describe, expect, it } from "vitest";
import { buildEscPosBytes } from "@/lib/escpos";
import { formatThermalReceiptText } from "@/lib/format";
import { calculateOrderItemTotals } from "@/lib/security";
import { getOperationalDayRangeISO } from "@/lib/stock";
import type { Order } from "@/types/pos";

describe("Business Logic: Order Totals & Thermal Receipt (Mania do Sabor)", () => {
  it("calculates Simples, Completo, and Adicionais accurately", () => {
    // Espeto Carne Simples (15) + Adicional Vatapá (8) x 2 = 46
    expect(calculateOrderItemTotals(15, [8], 2)).toEqual({
      unitPrice: 23,
      subtotal: 46,
    });

    // Espeto Carne Completo (25) + Adicional Arroz (5) + Coca 1L (15) x 1 = 45
    expect(calculateOrderItemTotals(25, [5, 15], 1)).toEqual({
      unitPrice: 45,
      subtotal: 45,
    });
  });

  it("formats 58mm thermal receipt (32 cols) with Simples/Completo, Adicionais and removed garnishes", () => {
    const order: Order = {
      id: "ord-1",
      order_number: 7,
      unit_id: "unit-matriz",
      created_by_name: "Atendente",
      customer_name: "Mesa 04",
      payment_method: "dinheiro",
      cash_received: 50,
      change_amount: 17,
      order_status: "em_preparo",
      total_amount: 33,
      notes: "Para viagem",
      created_at: "2026-12-16T15:00:00.000Z",
      updated_at: "2026-12-16T15:00:00.000Z",
      items: [
        {
          id: "it-1",
          order_id: "ord-1",
          dish_id: "dish-01",
          dish_number: 1,
          dish_name: "Prato Executivo Carne",
          category: "prato",
          serving_mode: "completo",
          meat_names: "Carne",
          doneness: "Ao ponto",
          included_drink_name: null,
          extra_drink_name: null,
          included_garnishes_json: [
            { id: "garn-arroz", name: "Arroz", extra_price: 0 },
            { id: "garn-maionese", name: "Maionese", extra_price: 0 },
            { id: "garn-vinagrete", name: "Vinagrete", extra_price: 0 },
            { id: "garn-farofa", name: "Farofa", extra_price: 0 },
          ],
          removed_garnishes_json: ["Vatapá"],
          extra_garnishes_json: [
            { id: "garn-vatapa", name: "Vatapá", extra_price: 8 },
          ],
          quantity: 1,
          unit_price: 33,
          subtotal: 33,
          item_notes: "Caprichar na carne",
        },
      ],
    };

    const receipt = formatThermalReceiptText(order);
    expect(receipt).toContain("MANIA DO SABOR");
    expect(receipt).toContain("COMANDA #007");
    expect(receipt).toContain("Cliente/Mesa: Mesa 04");
    expect(receipt).toContain("[#01] Prato Executivo Carne (Completo)");
    expect(receipt).toContain("Carne: Carne (Ao ponto)");
    expect(receipt).toContain("** SEM: Vatapá **");
    expect(receipt).toContain("Adicionais: + Vatapá");
    expect(receipt).toContain("Pagamento: Dinheiro");
    expect(receipt).toContain("Troco: R$");
    expect(receipt).toContain("TOTAL: R$");

    const escposText = new TextDecoder("ascii").decode(buildEscPosBytes(order));
    expect(escposText).toContain("R$ 33,00");
    expect(escposText).not.toContain("R$?");
  });

  it("keeps 16:00 to 02:00 in the same operational day and resets after 06:00", () => {
    const open16h = getOperationalDayRangeISO(
      new Date("2026-12-23T16:00:00.000-04:00")
    );
    const late0130 = getOperationalDayRangeISO(
      new Date("2026-12-24T01:30:00.000-04:00")
    );
    const nextDay16h = getOperationalDayRangeISO(
      new Date("2026-12-24T16:00:00.000-04:00")
    );

    expect(open16h.operationalDate).toBe("2026-12-23");
    expect(late0130.operationalDate).toBe("2026-12-23");
    expect(late0130.start).toBe(open16h.start);
    expect(nextDay16h.operationalDate).toBe("2026-12-24");
    expect(nextDay16h.start).not.toBe(open16h.start);
  });
});
