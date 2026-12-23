import {
  DEFAULT_MENU,
  DEFAULT_UNITS,
  DEFAULT_USERS,
  buildDefaultDailyStockForDate,
} from "@/lib/defaults";
import {
  applyStockDelta,
  extractConsumptionFromCart,
  extractConsumptionFromOrderItems,
  getOperationalDayRangeISO,
  getTodayDateISO,
} from "@/lib/stock";
import { isSupabaseConfigured } from "@/lib/supabase";
import type {
  AppUser,
  CartItem,
  CashSession,
  DailyStockItem,
  Dish,
  DishCategory,
  Drink,
  Garnish,
  Meat,
  MenuData,
  Order,
  OrderStatus,
  PaymentMethod,
  Unit,
  UserRole,
} from "@/types/pos";

const LS_KEYS = {
  orders: "mds_orders_v1",
  cash: "mds_cash_sessions_v1",
  menu: "mds_menu_v4",
  counter: "mds_order_counter_v1",
  units: "mds_units_v1",
  users: "mds_users_v1",
  dailyStock: "mds_daily_stock_v1",
};

function getTodayRangeISO() {
  const { start, end } = getOperationalDayRangeISO();
  return { start, end };
}

function readLS<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string"
        ? data.error
        : "Erro na comunicação com o servidor."
    );
  }
  return data as T;
}

// ============================================================================
// Autenticação e Sessão
// ============================================================================
export async function loginUser(
  username: string,
  pinCode: string
): Promise<AppUser> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ user: AppUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, pin_code: pinCode }),
    });
    return data.user;
  }

  const cleanUser = username.trim().toLowerCase();
  const cleanPin = pinCode.trim();
  const users = readLS<AppUser[]>(LS_KEYS.users, DEFAULT_USERS);
  const found = users.find(
    (u) =>
      u.active &&
      u.username.toLowerCase() === cleanUser &&
      u.pin_code === cleanPin
  );
  if (!found) {
    throw new Error("Usuário ou PIN inválido.");
  }
  return { ...found, pin_code: "••••" };
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured) {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
  }
}

export async function fetchSessionUser(): Promise<AppUser | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const res = await fetch("/api/auth/me", { credentials: "include" });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AppUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

// ============================================================================
// Unidades e Usuários (Admin)
// ============================================================================
export async function fetchUnits(): Promise<Unit[]> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ units: Unit[] }>("/api/admin/units");
    return data.units;
  }
  return readLS<Unit[]>(LS_KEYS.units, DEFAULT_UNITS);
}

export async function createUnit(
  name: string,
  address: string
): Promise<Unit> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ unit: Unit }>("/api/admin/units", {
      method: "POST",
      body: JSON.stringify({ name, address }),
    });
    return data.unit;
  }

  const units = readLS<Unit[]>(LS_KEYS.units, DEFAULT_UNITS);
  const created: Unit = {
    id: crypto.randomUUID(),
    name: name.trim(),
    address: address.trim(),
    active: true,
    created_at: new Date().toISOString(),
  };
  writeLS(LS_KEYS.units, [...units, created]);
  return created;
}

export async function updateUnit(
  unitId: string,
  patch: Partial<Pick<Unit, "name" | "address" | "active">>
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/admin/units", {
      method: "PATCH",
      body: JSON.stringify({ id: unitId, patch }),
    });
    return;
  }

  const units = readLS<Unit[]>(LS_KEYS.units, DEFAULT_UNITS);
  writeLS(
    LS_KEYS.units,
    units.map((u) => (u.id === unitId ? { ...u, ...patch } : u))
  );
}

export async function deleteUnit(unitId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/admin/units?id=${encodeURIComponent(unitId)}`, {
      method: "DELETE",
    });
    return;
  }

  const units = readLS<Unit[]>(LS_KEYS.units, DEFAULT_UNITS);
  writeLS(
    LS_KEYS.units,
    units.filter((u) => u.id !== unitId)
  );
}

export async function fetchUsers(): Promise<AppUser[]> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ users: AppUser[] }>("/api/admin/users");
    return data.users;
  }
  return readLS<AppUser[]>(LS_KEYS.users, DEFAULT_USERS).map((u) => ({
    ...u,
    pin_code: "••••",
  }));
}

export async function createUser(input: {
  name: string;
  username: string;
  pin_code: string;
  role: UserRole;
  unit_id: string | null;
}): Promise<AppUser> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ user: AppUser }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return data.user;
  }

  const cleanUsername = input.username.trim().toLowerCase();
  const users = readLS<AppUser[]>(LS_KEYS.users, DEFAULT_USERS);
  if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
    throw new Error("Já existe um usuário com esse login.");
  }

  const created: AppUser = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    username: cleanUsername,
    pin_code: input.pin_code.trim(),
    role: input.role,
    unit_id: input.role === "admin" ? null : input.unit_id,
    active: true,
    created_at: new Date().toISOString(),
  };
  writeLS(LS_KEYS.users, [...users, created]);
  return { ...created, pin_code: "••••" };
}

export async function updateUser(
  userId: string,
  patch: Partial<
    Pick<
      AppUser,
      "name" | "username" | "pin_code" | "role" | "unit_id" | "active"
    >
  >
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/admin/users", {
      method: "PATCH",
      body: JSON.stringify({ id: userId, patch }),
    });
    return;
  }

  const users = readLS<AppUser[]>(LS_KEYS.users, DEFAULT_USERS);
  writeLS(
    LS_KEYS.users,
    users.map((u) => (u.id === userId ? { ...u, ...patch } : u))
  );
}

export async function deleteUser(userId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/admin/users?id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
    return;
  }

  const users = readLS<AppUser[]>(LS_KEYS.users, DEFAULT_USERS);
  writeLS(
    LS_KEYS.users,
    users.filter((u) => u.id !== userId)
  );
}

// ============================================================================
// Cardápio
// ============================================================================
export async function fetchMenu(): Promise<MenuData> {
  if (isSupabaseConfigured) {
    const data = await apiJson<MenuData>("/api/menu");
    return {
      dishes: data.dishes.map((d) => ({
        ...d,
        price: Number(d.price),
        price_completo:
          d.price_completo !== null ? Number(d.price_completo) : null,
      })),
      meats: data.meats,
      garnishes: data.garnishes.map((g) => ({
        ...g,
        extra_price: Number(g.extra_price),
      })),
      drinks: data.drinks.map((dr) => ({
        ...dr,
        price: Number(dr.price),
      })),
    };
  }

  return readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
}

export async function createDish(input: {
  dish_number: number;
  name: string;
  category: DishCategory;
  description: string;
  price: number;
  price_completo: number | null;
  meat_ids: string[];
  garnish_ids: string[];
  simples_garnish_ids: string[];
  included_drink_id: string | null;
  image_url: string;
}): Promise<Dish> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ item: Dish }>("/api/menu", {
      method: "POST",
      body: JSON.stringify({ entity: "dishes", payload: input }),
    });
    return {
      ...data.item,
      price: Number(data.item.price),
      price_completo:
        data.item.price_completo !== null
          ? Number(data.item.price_completo)
          : null,
    };
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  const newDish: Dish = {
    id: crypto.randomUUID(),
    dish_number: input.dish_number,
    name: input.name.trim(),
    category: input.category,
    description: input.description.trim(),
    price: input.price,
    price_completo: input.price_completo,
    meat_ids: input.meat_ids,
    garnish_ids: input.garnish_ids,
    simples_garnish_ids: input.simples_garnish_ids,
    included_drink_id: input.included_drink_id,
    image_url: input.image_url.trim(),
    sort_order: menu.dishes.length + 1,
    active: true,
  };
  menu.dishes = [...menu.dishes, newDish].sort(
    (a, b) => a.dish_number - b.dish_number
  );
  writeLS(LS_KEYS.menu, menu);
  return newDish;
}

export async function updateDish(
  dishId: string,
  patch: Partial<
    Pick<
      Dish,
      | "dish_number"
      | "name"
      | "category"
      | "description"
      | "price"
      | "price_completo"
      | "meat_ids"
      | "garnish_ids"
      | "simples_garnish_ids"
      | "included_drink_id"
      | "image_url"
      | "active"
    >
  >
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/menu", {
      method: "PATCH",
      body: JSON.stringify({ entity: "dishes", id: dishId, patch }),
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.dishes = menu.dishes
    .map((d) => (d.id === dishId ? { ...d, ...patch } : d))
    .sort((a, b) => a.dish_number - b.dish_number);
  writeLS(LS_KEYS.menu, menu);
}

export async function deleteDish(dishId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/menu?entity=dishes&id=${encodeURIComponent(dishId)}`, {
      method: "DELETE",
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.dishes = menu.dishes.filter((d) => d.id !== dishId);
  writeLS(LS_KEYS.menu, menu);
}

export async function createMeat(name: string): Promise<Meat> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Digite o nome da carne.");

  if (isSupabaseConfigured) {
    const data = await apiJson<{ item: Meat }>("/api/menu", {
      method: "POST",
      body: JSON.stringify({ entity: "meats", payload: { name: cleanName } }),
    });
    return data.item;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  if (menu.meats.some((m) => m.name.toLowerCase() === cleanName.toLowerCase())) {
    throw new Error("Essa carne já está cadastrada.");
  }
  const newMeat: Meat = {
    id: crypto.randomUUID(),
    name: cleanName,
    sort_order: menu.meats.length + 1,
    active: true,
  };
  menu.meats = [...menu.meats, newMeat];
  writeLS(LS_KEYS.menu, menu);
  return newMeat;
}

export async function updateMeat(
  meatId: string,
  patch: Partial<Pick<Meat, "name" | "active">>
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/menu", {
      method: "PATCH",
      body: JSON.stringify({ entity: "meats", id: meatId, patch }),
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.meats = menu.meats.map((m) =>
    m.id === meatId ? { ...m, ...patch } : m
  );
  writeLS(LS_KEYS.menu, menu);
}

export async function deleteMeat(meatId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/menu?entity=meats&id=${encodeURIComponent(meatId)}`, {
      method: "DELETE",
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.meats = menu.meats.filter((m) => m.id !== meatId);
  menu.dishes = menu.dishes.map((d) => ({
    ...d,
    meat_ids: d.meat_ids.filter((id) => id !== meatId),
  }));
  writeLS(LS_KEYS.menu, menu);
}

export async function createGarnish(
  name: string,
  extraPrice: number
): Promise<Garnish> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Digite o nome da guarnição.");

  if (isSupabaseConfigured) {
    const data = await apiJson<{ item: Garnish }>("/api/menu", {
      method: "POST",
      body: JSON.stringify({
        entity: "garnishes",
        payload: { name: cleanName, extra_price: extraPrice },
      }),
    });
    return { ...data.item, extra_price: Number(data.item.extra_price) };
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  if (
    menu.garnishes.some((g) => g.name.toLowerCase() === cleanName.toLowerCase())
  ) {
    throw new Error("Essa guarnição já está cadastrada.");
  }
  const newGarnish: Garnish = {
    id: crypto.randomUUID(),
    name: cleanName,
    extra_price: extraPrice,
    sort_order: menu.garnishes.length + 1,
    active: true,
  };
  menu.garnishes = [...menu.garnishes, newGarnish];
  writeLS(LS_KEYS.menu, menu);
  return newGarnish;
}

export async function updateGarnish(
  garnishId: string,
  patch: Partial<Pick<Garnish, "name" | "extra_price" | "active">>
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/menu", {
      method: "PATCH",
      body: JSON.stringify({ entity: "garnishes", id: garnishId, patch }),
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.garnishes = menu.garnishes.map((g) =>
    g.id === garnishId ? { ...g, ...patch } : g
  );
  writeLS(LS_KEYS.menu, menu);
}

export async function deleteGarnish(garnishId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(
      `/api/menu?entity=garnishes&id=${encodeURIComponent(garnishId)}`,
      { method: "DELETE" }
    );
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.garnishes = menu.garnishes.filter((g) => g.id !== garnishId);
  menu.dishes = menu.dishes.map((d) => ({
    ...d,
    garnish_ids: d.garnish_ids.filter((id) => id !== garnishId),
  }));
  writeLS(LS_KEYS.menu, menu);
}

export async function createDrink(
  name: string,
  price: number
): Promise<Drink> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Digite o nome da bebida.");

  if (isSupabaseConfigured) {
    const data = await apiJson<{ item: Drink }>("/api/menu", {
      method: "POST",
      body: JSON.stringify({
        entity: "drinks",
        payload: { name: cleanName, price },
      }),
    });
    return { ...data.item, price: Number(data.item.price) };
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  if (
    menu.drinks.some((d) => d.name.toLowerCase() === cleanName.toLowerCase())
  ) {
    throw new Error("Essa bebida já está cadastrada.");
  }
  const newDrink: Drink = {
    id: crypto.randomUUID(),
    name: cleanName,
    price: Math.max(0, price),
    sort_order: menu.drinks.length + 1,
    active: true,
  };
  menu.drinks = [...menu.drinks, newDrink];
  writeLS(LS_KEYS.menu, menu);
  return newDrink;
}

export async function updateDrink(
  drinkId: string,
  patch: Partial<Pick<Drink, "name" | "price" | "active">>
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/menu", {
      method: "PATCH",
      body: JSON.stringify({ entity: "drinks", id: drinkId, patch }),
    });
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.drinks = menu.drinks.map((d) =>
    d.id === drinkId ? { ...d, ...patch } : d
  );
  writeLS(LS_KEYS.menu, menu);
}

export async function deleteDrink(drinkId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(
      `/api/menu?entity=drinks&id=${encodeURIComponent(drinkId)}`,
      { method: "DELETE" }
    );
    return;
  }

  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  menu.drinks = menu.drinks.filter((d) => d.id !== drinkId);
  menu.dishes = menu.dishes.map((d) => ({
    ...d,
    included_drink_id:
      d.included_drink_id === drinkId ? null : d.included_drink_id,
  }));
  writeLS(LS_KEYS.menu, menu);
}

// ============================================================================
// Pedidos
// ============================================================================
export async function fetchOrdersByRange(
  startIso: string,
  endIso: string,
  unitId?: string | null
): Promise<Order[]> {
  if (isSupabaseConfigured) {
    const params = new URLSearchParams({ start: startIso, end: endIso });
    if (unitId) params.set("unitId", unitId);
    const data = await apiJson<{ orders: Order[] }>(
      `/api/orders?${params.toString()}`
    );
    return data.orders.map((o) => ({
      ...o,
      total_amount: Number(o.total_amount),
      cash_received: o.cash_received !== null ? Number(o.cash_received) : null,
      change_amount: o.change_amount !== null ? Number(o.change_amount) : null,
      items: (o.items ?? []).map((it) => ({
        ...it,
        unit_price: Number(it.unit_price),
        subtotal: Number(it.subtotal),
      })),
    }));
  }

  const all = readLS<Order[]>(LS_KEYS.orders, []);
  return all.filter((o) => {
    const inRange = o.created_at >= startIso && o.created_at <= endIso;
    if (!inRange) return false;
    if (unitId && unitId !== "all") {
      return o.unit_id === unitId;
    }
    return true;
  });
}

export async function fetchTodayOrders(
  unitId?: string | null
): Promise<Order[]> {
  const { start, end } = getTodayRangeISO();
  return fetchOrdersByRange(start, end, unitId);
}

export interface CreateOrderInput {
  unit_id: string | null;
  created_by_name: string;
  customer_name: string;
  payment_method: PaymentMethod;
  cash_received: number | null;
  change_amount: number | null;
  notes: string;
  items: CartItem[];
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ order: Order }>("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        unit_id: input.unit_id,
        customer_name: input.customer_name,
        payment_method: input.payment_method,
        cash_received: input.cash_received,
        notes: input.notes,
        items: input.items.map((it) => ({
          dish_id: it.dish.id,
          serving_mode: it.serving_mode,
          included_garnish_ids: it.included_garnishes.map((g) => g.id),
          removed_garnishes: it.removed_garnishes,
          extra_garnish_ids: it.extra_garnishes.map((g) => g.id),
          extra_drink_id: it.extra_drink?.id ?? null,
          doneness: it.doneness,
          quantity: it.quantity,
          item_notes: it.item_notes,
        })),
      }),
    });
    return {
      ...data.order,
      total_amount: Number(data.order.total_amount),
      items: (data.order.items ?? []).map((it) => ({
        ...it,
        unit_price: Number(it.unit_price),
        subtotal: Number(it.subtotal),
      })),
    };
  }

  const total_amount = input.items.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  // Debita estoque diário no modo localStorage (se houver itens controlados hoje)
  const today = getTodayDateISO();
  const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
  const allStock = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
  const dayStock = allStock.filter(
    (s) =>
      s.stock_date === today &&
      (!input.unit_id || s.unit_id === input.unit_id || s.unit_id === null)
  );
  if (dayStock.length > 0) {
    const consumptions = extractConsumptionFromCart(input.items, menu.drinks);
    const { updated } = applyStockDelta(dayStock, consumptions, "debit");
    const updatedMap = new Map(updated.map((u) => [u.id, u]));
    writeLS(
      LS_KEYS.dailyStock,
      allStock.map((s) => updatedMap.get(s.id) ?? s)
    );
  }

  const existing = readLS<Order[]>(LS_KEYS.orders, []);
  const { start: opStart } = getOperationalDayRangeISO();
  const maxTodayNumber = existing
    .filter(
      (o) =>
        o.created_at >= opStart &&
        (!input.unit_id || o.unit_id === input.unit_id)
    )
    .reduce((max, o) => Math.max(max, Number(o.order_number) || 0), 0);
  const nextCounter = maxTodayNumber + 1;

  const now = new Date().toISOString();
  const orderId = crypto.randomUUID();

  const newOrder: Order = {
    id: orderId,
    order_number: nextCounter,
    unit_id: input.unit_id,
    created_by_name: input.created_by_name,
    customer_name: input.customer_name.trim(),
    payment_method: input.payment_method,
    cash_received: input.cash_received,
    change_amount: input.change_amount,
    order_status: "em_preparo",
    total_amount,
    notes: input.notes.trim(),
    created_at: now,
    updated_at: now,
    items: input.items.map((item) => ({
      id: crypto.randomUUID(),
      order_id: orderId,
      dish_id: item.dish.id,
      dish_number: item.dish.dish_number,
      dish_name: item.dish.name,
      category: item.dish.category,
      serving_mode: item.serving_mode,
      meat_names: item.meats.map((m) => m.name).join(", "),
      doneness: item.doneness,
      included_drink_name: item.included_drink?.name ?? null,
      extra_drink_name: item.extra_drink?.name ?? null,
      included_garnishes_json: item.included_garnishes,
      removed_garnishes_json: item.removed_garnishes,
      extra_garnishes_json: item.extra_garnishes,
      quantity: item.quantity,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
      item_notes: item.item_notes.trim(),
    })),
  };

  writeLS(LS_KEYS.orders, [newOrder, ...existing]);
  return newOrder;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: "PATCH",
      body: JSON.stringify({ order_status: status }),
    });
    return;
  }

  const existing = readLS<Order[]>(LS_KEYS.orders, []);
  const targetOrder = existing.find((o) => o.id === orderId);
  if (targetOrder && targetOrder.order_status !== status) {
    const wasCancelled = targetOrder.order_status === "cancelado";
    const willCancel = status === "cancelado";
    if (willCancel || wasCancelled) {
      const orderDate = targetOrder.created_at.slice(0, 10);
      const menu = readLS<MenuData>(LS_KEYS.menu, DEFAULT_MENU);
      const allStock = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
      const dayStock = allStock.filter(
        (s) =>
          s.stock_date === orderDate &&
          (!targetOrder.unit_id ||
            s.unit_id === targetOrder.unit_id ||
            s.unit_id === null)
      );
      if (dayStock.length > 0) {
        const consumptions = extractConsumptionFromOrderItems(
          targetOrder.items,
          menu.drinks
        );
        const { updated } = applyStockDelta(
          dayStock,
          consumptions,
          willCancel ? "credit" : "debit"
        );
        const updatedMap = new Map(updated.map((u) => [u.id, u]));
        writeLS(
          LS_KEYS.dailyStock,
          allStock.map((s) => updatedMap.get(s.id) ?? s)
        );
      }
    }
  }

  const updated = existing.map((o) =>
    o.id === orderId
      ? { ...o, order_status: status, updated_at: new Date().toISOString() }
      : o
  );
  writeLS(LS_KEYS.orders, updated);
}

// ============================================================================
// Sessões de Caixa
// ============================================================================
export async function fetchTodayCashSessions(
  unitId?: string | null
): Promise<CashSession[]> {
  const { start, end } = getTodayRangeISO();

  if (isSupabaseConfigured) {
    const params = new URLSearchParams({ start, end });
    if (unitId) params.set("unitId", unitId);
    const data = await apiJson<{ sessions: CashSession[] }>(
      `/api/cash?${params.toString()}`
    );
    return data.sessions.map((s) => ({
      ...s,
      opening_amount: Number(s.opening_amount),
      closing_amount:
        s.closing_amount !== null ? Number(s.closing_amount) : null,
    }));
  }

  const all = readLS<CashSession[]>(LS_KEYS.cash, []);
  return all.filter((s) => {
    const inRange = s.opened_at >= start && s.opened_at <= end;
    if (!inRange) return false;
    if (unitId && unitId !== "all") {
      return s.unit_id === unitId;
    }
    return true;
  });
}

export async function openCashSession(
  openingAmount: number,
  notes: string,
  unitId: string | null,
  openedByName: string
): Promise<CashSession> {
  if (isSupabaseConfigured) {
    const data = await apiJson<{ session: CashSession }>("/api/cash", {
      method: "POST",
      body: JSON.stringify({
        opening_amount: openingAmount,
        notes,
        unit_id: unitId,
      }),
    });
    return {
      ...data.session,
      opening_amount: Number(data.session.opening_amount),
      closing_amount: null,
    };
  }

  const all = readLS<CashSession[]>(LS_KEYS.cash, []);
  const session: CashSession = {
    id: crypto.randomUUID(),
    unit_id: unitId,
    opened_by_name: openedByName,
    status: "aberto",
    opening_amount: openingAmount,
    closing_amount: null,
    notes: notes.trim(),
    opened_at: new Date().toISOString(),
    closed_at: null,
  };
  writeLS(LS_KEYS.cash, [session, ...all]);
  return session;
}

export async function closeCashSession(
  sessionId: string,
  closingAmount: number,
  notes: string
): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson("/api/cash", {
      method: "PATCH",
      body: JSON.stringify({
        id: sessionId,
        closing_amount: closingAmount,
        notes,
      }),
    });
    return;
  }

  const closedAt = new Date().toISOString();
  const all = readLS<CashSession[]>(LS_KEYS.cash, []);
  writeLS(
    LS_KEYS.cash,
    all.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            status: "fechado",
            closing_amount: closingAmount,
            notes: notes.trim(),
            closed_at: closedAt,
          }
        : s
    )
  );
}

// ============================================================================
// Controle de Estoque Diário (Bebidas & Itens)
// ============================================================================
export async function fetchTodayStock(
  unitId?: string | null
): Promise<DailyStockItem[]> {
  const date = getTodayDateISO();
  if (isSupabaseConfigured) {
    const params = new URLSearchParams({ date });
    if (unitId) params.set("unitId", unitId);
    const data = await apiJson<{ items: DailyStockItem[] }>(
      `/api/stock?${params.toString()}`
    );
    return data.items;
  }

  const all = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
  return all.filter((s) => {
    if (s.stock_date !== date) return false;
    if (unitId && unitId !== "all") {
      return s.unit_id === unitId || s.unit_id === null;
    }
    return true;
  });
}

export async function upsertDailyStock(input: {
  id?: string;
  unit_id: string | null;
  drink_id: string | null;
  dish_id: string | null;
  item_name: string;
  category: "bebida" | "outro";
  initial_qty: number;
  min_alert_qty?: number;
}): Promise<DailyStockItem> {
  const stockDate = getTodayDateISO();
  if (isSupabaseConfigured) {
    const data = await apiJson<{ item: DailyStockItem }>("/api/stock", {
      method: "POST",
      body: JSON.stringify({ ...input, stock_date: stockDate }),
    });
    return data.item;
  }

  const all = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
  const nowIso = new Date().toISOString();
  if (input.id) {
    let updatedItem: DailyStockItem | null = null;
    const next = all.map((s) => {
      if (s.id !== input.id) return s;
      const initialQty = Math.max(s.sold_qty, Math.floor(input.initial_qty));
      updatedItem = {
        ...s,
        initial_qty: initialQty,
        remaining_qty: Math.max(0, initialQty - s.sold_qty),
        min_alert_qty: input.min_alert_qty ?? s.min_alert_qty,
        updated_at: nowIso,
      };
      return updatedItem;
    });
    writeLS(LS_KEYS.dailyStock, next);
    if (updatedItem) return updatedItem;
  }

  const initialQty = Math.max(0, Math.floor(input.initial_qty));
  const created: DailyStockItem = {
    id: crypto.randomUUID(),
    stock_date: stockDate,
    unit_id: input.unit_id,
    drink_id: input.drink_id,
    dish_id: input.dish_id,
    item_name: input.item_name.trim(),
    category: input.category,
    initial_qty: initialQty,
    sold_qty: 0,
    remaining_qty: initialQty,
    min_alert_qty: input.min_alert_qty ?? 5,
    updated_at: nowIso,
  };
  writeLS(LS_KEYS.dailyStock, [created, ...all]);
  return created;
}

export async function openDefaultDailyStock(
  unitId: string | null,
  drinks: Drink[]
): Promise<DailyStockItem[]> {
  const stockDate = getTodayDateISO();
  if (isSupabaseConfigured) {
    const data = await apiJson<{ items: DailyStockItem[] }>("/api/stock", {
      method: "PUT",
      body: JSON.stringify({ unit_id: unitId, stock_date: stockDate }),
    });
    return data.items;
  }

  const all = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
  const existingDrinkIds = new Set(
    all
      .filter((s) => s.stock_date === stockDate && s.unit_id === unitId && s.drink_id)
      .map((s) => s.drink_id as string)
  );
  const defaults = buildDefaultDailyStockForDate(stockDate, unitId, drinks).filter(
    (d) => d.drink_id && !existingDrinkIds.has(d.drink_id)
  );
  const next = [...all, ...defaults];
  writeLS(LS_KEYS.dailyStock, next);
  return next.filter(
    (s) =>
      s.stock_date === stockDate &&
      (!unitId || s.unit_id === unitId || s.unit_id === null)
  );
}

export async function deleteDailyStock(stockId: string): Promise<void> {
  if (isSupabaseConfigured) {
    await apiJson(`/api/stock?id=${encodeURIComponent(stockId)}`, {
      method: "DELETE",
    });
    return;
  }

  const all = readLS<DailyStockItem[]>(LS_KEYS.dailyStock, []);
  writeLS(
    LS_KEYS.dailyStock,
    all.filter((s) => s.id !== stockId)
  );
}

export { isSupabaseConfigured };
