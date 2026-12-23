import type {
  CartItem,
  DailyStockItem,
  Dish,
  Drink,
  OrderItem,
} from "@/types/pos";

export function getTodayDateISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Retorna o intervalo ISO do "dia operacional" (virada às 06:00 no fuso UTC-4).
 * Ideal para turnos noturnos (ex: 16:00 às 02:00): pedidos feitos após a meia-noite
 * (até 05:59) continuam pertencendo ao mesmo expediente e à mesma sequência de comandas.
 */
export function getOperationalDayRangeISO(
  now: Date = new Date(),
  cutoffHour = 6
): { start: string; end: string; operationalDate: string } {
  const offsetMs = 4 * 60 * 60 * 1000; // UTC-4 (America/Manaus)
  const local = new Date(now.getTime() - offsetMs);
  if (local.getUTCHours() < cutoffHour) {
    local.setUTCDate(local.getUTCDate() - 1);
  }
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, "0");
  const d = String(local.getUTCDate()).padStart(2, "0");
  const operationalDate = `${y}-${m}-${d}`;
  const startDate = new Date(`${operationalDate}T0${cutoffHour}:00:00.000-04:00`);
  const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000 - 1);
  return {
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    operationalDate,
  };
}

export interface StockConsumption {
  drink_id: string | null;
  dish_id: string | null;
  item_name: string;
  quantity: number;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Resolve qual bebida (Drink) está associada a um item da categoria "bebida"
 * pelo `included_drink_id` ou pelo nome idêntico.
 */
export function resolveDrinkForDish(
  dish: Pick<Dish, "id" | "name" | "category" | "included_drink_id">,
  drinks: Drink[]
): Drink | null {
  if (dish.included_drink_id) {
    const byId = drinks.find((d) => d.id === dish.included_drink_id);
    if (byId) return byId;
  }
  if (dish.category === "bebida") {
    const target = normalizeName(dish.name);
    return drinks.find((d) => normalizeName(d.name) === target) ?? null;
  }
  return null;
}

/**
 * Extrai todos os consumos de estoque (bebidas avulsas, bebidas de combo,
 * bebidas extras e eventuais pratos controlados) de uma lista de itens do carrinho.
 */
export function extractConsumptionFromCart(
  items: CartItem[],
  drinks: Drink[]
): StockConsumption[] {
  const map = new Map<string, StockConsumption>();

  const add = (
    drinkId: string | null,
    dishId: string | null,
    itemName: string,
    qty: number
  ) => {
    if (qty <= 0) return;
    const key = drinkId
      ? `drink:${drinkId}`
      : dishId
        ? `dish:${dishId}`
        : `name:${normalizeName(itemName)}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += qty;
    } else {
      map.set(key, {
        drink_id: drinkId,
        dish_id: dishId,
        item_name: itemName,
        quantity: qty,
      });
    }
  };

  for (const item of items) {
    if (item.included_drink) {
      add(
        item.included_drink.id,
        null,
        item.included_drink.name,
        item.quantity
      );
    }
    if (item.extra_drink) {
      add(item.extra_drink.id, null, item.extra_drink.name, item.quantity);
    }
    if (item.dish.category === "bebida") {
      const matchedDrink = resolveDrinkForDish(item.dish, drinks);
      if (matchedDrink) {
        // Evita duplicar se included_drink já apontava para a mesma bebida
        if (item.included_drink?.id !== matchedDrink.id) {
          add(matchedDrink.id, null, matchedDrink.name, item.quantity);
        }
      } else {
        add(null, item.dish.id, item.dish.name, item.quantity);
      }
    } else {
      add(null, item.dish.id, item.dish.name, item.quantity);
    }
  }

  return Array.from(map.values());
}

/**
 * Extrai consumos de estoque a partir dos itens já gravados de uma Comanda (OrderItem),
 * usado para debitar na criação e estornar quando uma comanda é cancelada.
 */
export function extractConsumptionFromOrderItems(
  items: OrderItem[],
  drinks: Drink[]
): StockConsumption[] {
  const map = new Map<string, StockConsumption>();

  const findDrinkByName = (name: string | null): Drink | null => {
    if (!name) return null;
    const norm = normalizeName(name);
    return drinks.find((d) => normalizeName(d.name) === norm) ?? null;
  };

  const add = (
    drinkId: string | null,
    dishId: string | null,
    itemName: string,
    qty: number
  ) => {
    if (qty <= 0) return;
    const key = drinkId
      ? `drink:${drinkId}`
      : dishId
        ? `dish:${dishId}`
        : `name:${normalizeName(itemName)}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += qty;
    } else {
      map.set(key, {
        drink_id: drinkId,
        dish_id: dishId,
        item_name: itemName,
        quantity: qty,
      });
    }
  };

  for (const item of items) {
    let includedDrinkId: string | null = null;
    if (item.included_drink_name) {
      const d = findDrinkByName(item.included_drink_name);
      includedDrinkId = d?.id ?? null;
      add(includedDrinkId, null, item.included_drink_name, item.quantity);
    }
    if (item.extra_drink_name) {
      const d = findDrinkByName(item.extra_drink_name);
      add(d?.id ?? null, null, item.extra_drink_name, item.quantity);
    }
    if (item.category === "bebida") {
      const d = findDrinkByName(item.dish_name);
      if (d) {
        if (includedDrinkId !== d.id) {
          add(d.id, null, d.name, item.quantity);
        }
      } else {
        add(null, item.dish_id, item.dish_name, item.quantity);
      }
    } else if (item.dish_id) {
      add(null, item.dish_id, item.dish_name, item.quantity);
    }
  }

  return Array.from(map.values());
}

/**
 * Encontra o registro de estoque diário correspondente a um consumo.
 */
export function findMatchingStockItem(
  stockItems: DailyStockItem[],
  consumption: Pick<StockConsumption, "drink_id" | "dish_id" | "item_name">
): DailyStockItem | undefined {
  if (consumption.drink_id) {
    const byDrink = stockItems.find((s) => s.drink_id === consumption.drink_id);
    if (byDrink) return byDrink;
  }
  if (consumption.dish_id) {
    const byDish = stockItems.find((s) => s.dish_id === consumption.dish_id);
    if (byDish) return byDish;
  }
  const norm = normalizeName(consumption.item_name);
  return stockItems.find((s) => normalizeName(s.item_name) === norm);
}

/**
 * Aplica débito ou estorno sobre uma lista de DailyStockItem (imutável).
 * Lança erro claro caso seja débito e o saldo disponível seja menor que o pedido.
 */
export function applyStockDelta(
  stockItems: DailyStockItem[],
  consumptions: StockConsumption[],
  direction: "debit" | "credit"
): { updated: DailyStockItem[]; changedIds: string[] } {
  const next = stockItems.map((s) => ({ ...s }));
  const changedIds = new Set<string>();

  if (direction === "debit") {
    for (const c of consumptions) {
      const target = findMatchingStockItem(next, c);
      if (!target) continue; // Item não controlado no estoque diário de hoje
      if (target.remaining_qty < c.quantity) {
        throw new Error(
          `Estoque insuficiente para "${target.item_name}": disponível ${target.remaining_qty} un., solicitado ${c.quantity} un.`
        );
      }
    }
  }

  const nowIso = new Date().toISOString();
  for (const c of consumptions) {
    const target = findMatchingStockItem(next, c);
    if (!target) continue;
    if (direction === "debit") {
      target.sold_qty += c.quantity;
    } else {
      target.sold_qty = Math.max(0, target.sold_qty - c.quantity);
    }
    target.remaining_qty = Math.max(0, target.initial_qty - target.sold_qty);
    target.updated_at = nowIso;
    changedIds.add(target.id);
  }

  return { updated: next, changedIds: Array.from(changedIds) };
}
