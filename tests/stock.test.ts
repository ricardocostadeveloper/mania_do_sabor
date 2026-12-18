import { describe, expect, it } from "vitest";
import { DEFAULT_MENU, buildDefaultDailyStockForDate } from "../src/lib/defaults";
import {
  applyStockDelta,
  extractConsumptionFromCart,
  extractConsumptionFromOrderItems,
} from "../src/lib/stock";
import type { CartItem, OrderItem } from "../src/types/pos";

describe("Controle de Estoque Diário — Mania do Sabor", () => {
  it("debita corretamente bebidas avulsas, bebidas de combo e bebidas extras sem duplicar", () => {
    const stock = buildDefaultDailyStockForDate(
      "2026-12-18",
      "unit-matriz",
      DEFAULT_MENU.drinks
    );
    const coca1l = DEFAULT_MENU.drinks.find((d) => d.id === "drink-coca-1l")!;
    const refriLata = DEFAULT_MENU.drinks.find(
      (d) => d.id === "drink-refri-lata"
    )!;
    const dishCoca = DEFAULT_MENU.dishes.find((d) => d.id === "dish-11")!; // Coca-Cola 1 Litro (included_drink_id = drink-coca-1l)
    const pratoExec = DEFAULT_MENU.dishes.find((d) => d.id === "dish-01")!;

    const cart: CartItem[] = [
      {
        tempId: "c1",
        dish: dishCoca,
        serving_mode: "unico",
        meats: [],
        included_garnishes: [],
        removed_garnishes: [],
        extra_garnishes: [],
        included_drink: coca1l,
        extra_drink: null,
        doneness: "",
        quantity: 3,
        unit_price: coca1l.price,
        subtotal: coca1l.price * 3,
        item_notes: "",
      },
      {
        tempId: "c2",
        dish: pratoExec,
        serving_mode: "simples",
        meats: [],
        included_garnishes: [],
        removed_garnishes: [],
        extra_garnishes: [],
        included_drink: null,
        extra_drink: refriLata,
        doneness: "",
        quantity: 2,
        unit_price: 27,
        subtotal: 54,
        item_notes: "",
      },
    ];

    const consumptions = extractConsumptionFromCart(cart, DEFAULT_MENU.drinks);
    const { updated } = applyStockDelta(stock, consumptions, "debit");

    const cocaStock = updated.find((s) => s.drink_id === "drink-coca-1l")!;
    const refriStock = updated.find((s) => s.drink_id === "drink-refri-lata")!;

    expect(cocaStock.sold_qty).toBe(3);
    expect(cocaStock.remaining_qty).toBe(17);
    expect(refriStock.sold_qty).toBe(2);
    expect(refriStock.remaining_qty).toBe(18);
  });

  it("estorna o estoque quando uma comanda é cancelada", () => {
    const stock = buildDefaultDailyStockForDate(
      "2026-12-18",
      "unit-matriz",
      DEFAULT_MENU.drinks
    ).map((s) =>
      s.drink_id === "drink-coca-1l"
        ? { ...s, sold_qty: 5, remaining_qty: 15 }
        : s
    );

    const orderItems: OrderItem[] = [
      {
        id: "oi-1",
        order_id: "o-1",
        dish_id: "dish-11",
        dish_number: 11,
        dish_name: "Coca-Cola 1 Litro",
        category: "bebida",
        serving_mode: "unico",
        meat_names: "",
        doneness: "",
        included_drink_name: "Coca-Cola 1 Litro",
        extra_drink_name: null,
        included_garnishes_json: [],
        removed_garnishes_json: [],
        extra_garnishes_json: [],
        quantity: 2,
        unit_price: 14,
        subtotal: 28,
        item_notes: "",
      },
    ];

    const consumptions = extractConsumptionFromOrderItems(
      orderItems,
      DEFAULT_MENU.drinks
    );
    const { updated } = applyStockDelta(stock, consumptions, "credit");
    const cocaStock = updated.find((s) => s.drink_id === "drink-coca-1l")!;

    expect(cocaStock.sold_qty).toBe(3);
    expect(cocaStock.remaining_qty).toBe(17);
  });

  it("lança erro claro quando a quantidade solicitada excede o estoque disponível", () => {
    const stock = buildDefaultDailyStockForDate(
      "2026-12-18",
      "unit-matriz",
      DEFAULT_MENU.drinks
    ).map((s) =>
      s.drink_id === "drink-agua"
        ? { ...s, initial_qty: 2, sold_qty: 1, remaining_qty: 1 }
        : s
    );

    expect(() =>
      applyStockDelta(
        stock,
        [{ drink_id: "drink-agua", dish_id: null, item_name: "Água Mineral 500ml", quantity: 3 }],
        "debit"
      )
    ).toThrow(/Estoque insuficiente/);
  });
});
