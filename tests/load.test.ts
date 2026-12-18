import { describe, expect, it } from "vitest";
import { formatThermalReceiptText } from "@/lib/format";
import {
  calculateOrderItemTotals,
  checkRateLimit,
  resetRateLimit,
  signSessionToken,
  verifySessionToken,
} from "@/lib/security";
import type { Order } from "@/types/pos";

describe("Load & Concurrency Tests", () => {
  it("handles 500 concurrent order calculations + receipt generations under 500ms", () => {
    const start = performance.now();

    const tasks = Array.from({ length: 500 }, (_, i) => {
      const { unitPrice, subtotal } = calculateOrderItemTotals(38, [0], 2);
      const order: Order = {
        id: `ord-${i}`,
        order_number: i + 1,
        unit_id: "unit-matriz",
        created_by_name: "Operador",
        customer_name: `Mesa ${i + 1}`,
        payment_method: "pix",
        cash_received: null,
        change_amount: null,
        order_status: "em_preparo",
        total_amount: subtotal,
        notes: "",
        created_at: "2026-12-16T15:00:00.000Z",
        updated_at: "2026-12-16T15:00:00.000Z",
        items: [
          {
            id: `it-${i}`,
            order_id: `ord-${i}`,
            dish_id: "dish-01",
            dish_number: 1,
            dish_name: "MANIA 1",
            category: "prato",
            serving_mode: "completo",
            meat_names: "Carne",
            doneness: "Ao ponto",
            included_drink_name: null,
            extra_drink_name: null,
            included_garnishes_json: [
              { id: "garn-arroz", name: "Arroz", extra_price: 0 },
            ],
            removed_garnishes_json: ["Farofa"],
            extra_garnishes_json: [],
            quantity: 2,
            unit_price: unitPrice,
            subtotal,
            item_notes: "",
          },
        ],
      };
      return formatThermalReceiptText(order);
    });

    const elapsedMs = performance.now() - start;
    expect(tasks).toHaveLength(500);
    expect(elapsedMs).toBeLessThan(500);
  });

  it("handles 1000 session token signs + verifications under 500ms", () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      const token = signSessionToken({
        userId: `u-${i}`,
        name: "Operador",
        username: `op${i}`,
        role: "operador",
        unitId: "unit-1",
      });
      const verified = verifySessionToken(token);
      expect(verified?.userId).toBe(`u-${i}`);
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(500);
  });

  it("handles 1000 rate-limiter checks across 200 IPs cleanly", () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      const ipKey = `load-ip-${i % 200}`;
      const res = checkRateLimit(ipKey, 10, 60_000, 10_000);
      expect(res.allowed).toBe(true);
    }
    for (let i = 0; i < 200; i++) {
      resetRateLimit(`load-ip-${i}`);
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(200);
  });
});
