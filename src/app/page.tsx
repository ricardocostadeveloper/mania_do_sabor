"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  ClipboardList,
  LogOut,
  Package,
  PlusCircle,
  ShieldCheck,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { AdminView } from "@/components/AdminView";
import { CashRegisterView } from "@/components/CashRegisterView";
import { DailyStockView } from "@/components/DailyStockView";
import { DashboardView } from "@/components/DashboardView";
import { LoginScreen } from "@/components/LoginScreen";
import { MenuView } from "@/components/MenuView";
import { NewOrderView } from "@/components/NewOrderView";
import { OrdersQueueView } from "@/components/OrdersQueueView";
import { ReceiptModal } from "@/components/ReceiptModal";
import {
  closeCashSession,
  createDish,
  createDrink,
  createGarnish,
  createMeat,
  createOrder,
  createUnit,
  createUser,
  deleteDailyStock,
  deleteDish,
  deleteDrink,
  deleteGarnish,
  deleteMeat,
  deleteUnit,
  deleteUser,
  fetchMenu,
  fetchSessionUser,
  fetchTodayCashSessions,
  fetchTodayOrders,
  fetchTodayStock,
  fetchUnits,
  fetchUsers,
  isSupabaseConfigured,
  logoutUser,
  openCashSession,
  openDefaultDailyStock,
  updateDish,
  updateDrink,
  updateGarnish,
  updateMeat,
  updateOrderStatus,
  updateUnit,
  updateUser,
  upsertDailyStock,
} from "@/lib/data";
import { DEFAULT_MENU, DEFAULT_UNITS } from "@/lib/defaults";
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

type TabKey =
  | "novo"
  | "pedidos"
  | "estoque"
  | "caixa"
  | "dashboard"
  | "cardapio"
  | "admin";

const SESSION_KEY = "mds_session_user_v1";

export default function HomePage() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>("novo");
  const [menu, setMenu] = useState<MenuData>(DEFAULT_MENU);
  const [units, setUnits] = useState<Unit[]>(DEFAULT_UNITS);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");

  const [orders, setOrders] = useState<Order[]>([]);
  const [sessions, setSessions] = useState<CashSession[]>([]);
  const [dailyStock, setDailyStock] = useState<DailyStockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (isSupabaseConfigured) {
          const serverUser = await fetchSessionUser();
          if (active && serverUser) {
            setCurrentUser(serverUser);
            setSelectedUnitId(
              serverUser.role === "admin" ? "all" : serverUser.unit_id ?? "all"
            );
          }
        } else {
          const raw = window.localStorage.getItem(SESSION_KEY);
          if (active && raw) {
            const parsed = JSON.parse(raw) as AppUser;
            setCurrentUser(parsed);
            setSelectedUnitId(
              parsed.role === "admin" ? "all" : parsed.unit_id ?? "all"
            );
          }
        }
      } catch {
        // ignore
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = (user: AppUser) => {
    setCurrentUser(user);
    setSelectedUnitId(user.role === "admin" ? "all" : user.unit_id ?? "all");
    setActiveTab("novo");
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    void logoutUser();
    setCurrentUser(null);
    setActiveTab("novo");
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const effectiveUnitFilter = useMemo(() => {
    if (!currentUser) return "all";
    if (currentUser.role === "operador") {
      return currentUser.unit_id ?? "all";
    }
    return selectedUnitId;
  }, [currentUser, selectedUnitId]);

  const activeOperationalUnit = useMemo(() => {
    if (effectiveUnitFilter !== "all") {
      return units.find((u) => u.id === effectiveUnitFilter) ?? units[0] ?? null;
    }
    return units.find((u) => u.active) ?? units[0] ?? null;
  }, [effectiveUnitFilter, units]);

  const loadAll = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const isUserAdmin = currentUser.role === "admin";
      const [menuData, unitsData, ordersData, stockData, cashData, usersData] =
        await Promise.all([
          fetchMenu(),
          fetchUnits(),
          fetchTodayOrders(effectiveUnitFilter),
          fetchTodayStock(effectiveUnitFilter),
          isUserAdmin
            ? fetchTodayCashSessions(effectiveUnitFilter)
            : Promise.resolve([]),
          isUserAdmin ? fetchUsers() : Promise.resolve([]),
        ]);
      setMenu(menuData);
      setUnits(unitsData);
      setOrders(ordersData);
      setDailyStock(stockData);
      if (isUserAdmin) {
        setSessions(cashData);
        setUsers(usersData);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, effectiveUnitFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!authChecked) {
    return null;
  }

  if (!currentUser) {
    return <LoginScreen onSuccess={handleLogin} />;
  }

  const isAdmin = currentUser.role === "admin";

  const navItems: {
    key: TabKey;
    label: string;
    mobileLabel: string;
    icon: typeof PlusCircle;
  }[] = [
    { key: "novo", label: "Nova Comanda", mobileLabel: "Novo", icon: PlusCircle },
    {
      key: "pedidos",
      label: "Comandas",
      mobileLabel: "Comandas",
      icon: ClipboardList,
    },
    {
      key: "estoque",
      label: "Estoque",
      mobileLabel: "Estoque",
      icon: Package,
    },
    ...(isAdmin
      ? [
          { key: "caixa" as const, label: "Caixa", mobileLabel: "Caixa", icon: Wallet },
          {
            key: "dashboard" as const,
            label: "Dashboard",
            mobileLabel: "Painel",
            icon: BarChart3,
          },
          {
            key: "cardapio" as const,
            label: "Cardápio",
            mobileLabel: "Cardápio",
            icon: UtensilsCrossed,
          },
          {
            key: "admin" as const,
            label: "Admin",
            mobileLabel: "Admin",
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  const handleCreateOrder = async (payload: {
    customer_name: string;
    payment_method: PaymentMethod;
    cash_received: number | null;
    change_amount: number | null;
    notes: string;
    items: CartItem[];
  }) => {
    const created = await createOrder({
      ...payload,
      unit_id: activeOperationalUnit?.id ?? null,
      created_by_name: currentUser.name,
    });
    setOrders((prev) => [created, ...prev]);
    void fetchTodayStock(effectiveUnitFilter).then(setDailyStock);
    return created;
  };

  const handleUpdateStatus = async (orderId: string, status: OrderStatus) => {
    await updateOrderStatus(orderId, status);
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, order_status: status } : o
      )
    );
    void fetchTodayStock(effectiveUnitFilter).then(setDailyStock);
  };

  const handleUpsertStock = async (input: {
    id?: string;
    unit_id: string | null;
    drink_id: string | null;
    dish_id: string | null;
    item_name: string;
    category: "bebida" | "outro";
    initial_qty: number;
    min_alert_qty?: number;
  }) => {
    await upsertDailyStock(input);
    const updated = await fetchTodayStock(effectiveUnitFilter);
    setDailyStock(updated);
  };

  const handleOpenDefaultStock = async () => {
    const items = await openDefaultDailyStock(
      activeOperationalUnit?.id ?? null,
      menu.drinks
    );
    setDailyStock(items);
  };

  const handleDeleteStock = async (stockId: string) => {
    await deleteDailyStock(stockId);
    setDailyStock((prev) => prev.filter((s) => s.id !== stockId));
  };

  const handleOpenCash = async (openingAmount: number, notes: string) => {
    const created = await openCashSession(
      openingAmount,
      notes,
      activeOperationalUnit?.id ?? null,
      currentUser.name
    );
    setSessions((prev) => [created, ...prev]);
  };

  const handleCloseCash = async (
    sessionId: string,
    closingAmount: number,
    notes: string
  ) => {
    await closeCashSession(sessionId, closingAmount, notes);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              status: "fechado",
              closing_amount: closingAmount,
              notes,
              closed_at: new Date().toISOString(),
            }
          : s
      )
    );
  };

  // Pratos & Combos CRUD
  const handleCreateDish = async (input: {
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
  }) => {
    const created = await createDish(input);
    setMenu((prev) => ({
      ...prev,
      dishes: [...prev.dishes, created].sort(
        (a, b) => a.dish_number - b.dish_number
      ),
    }));
  };

  const handleUpdateDish = async (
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
  ) => {
    await updateDish(dishId, patch);
    setMenu((prev) => ({
      ...prev,
      dishes: prev.dishes
        .map((d) => (d.id === dishId ? { ...d, ...patch } : d))
        .sort((a, b) => a.dish_number - b.dish_number),
    }));
  };

  const handleDeleteDish = async (dishId: string) => {
    await deleteDish(dishId);
    setMenu((prev) => ({
      ...prev,
      dishes: prev.dishes.filter((d) => d.id !== dishId),
    }));
  };

  // Carnes CRUD
  const handleCreateMeat = async (name: string) => {
    const created = await createMeat(name);
    setMenu((prev) => ({ ...prev, meats: [...prev.meats, created] }));
  };

  const handleUpdateMeat = async (
    meatId: string,
    patch: Partial<Pick<Meat, "name" | "active">>
  ) => {
    await updateMeat(meatId, patch);
    setMenu((prev) => ({
      ...prev,
      meats: prev.meats.map((m) => (m.id === meatId ? { ...m, ...patch } : m)),
    }));
  };

  const handleDeleteMeat = async (meatId: string) => {
    await deleteMeat(meatId);
    setMenu((prev) => ({
      ...prev,
      meats: prev.meats.filter((m) => m.id !== meatId),
      dishes: prev.dishes.map((d) => ({
        ...d,
        meat_ids: d.meat_ids.filter((id) => id !== meatId),
      })),
    }));
  };

  // Guarnições CRUD
  const handleCreateGarnish = async (name: string, extraPrice: number) => {
    const created = await createGarnish(name, extraPrice);
    setMenu((prev) => ({ ...prev, garnishes: [...prev.garnishes, created] }));
  };

  const handleUpdateGarnish = async (
    garnishId: string,
    patch: Partial<Pick<Garnish, "name" | "extra_price" | "active">>
  ) => {
    await updateGarnish(garnishId, patch);
    setMenu((prev) => ({
      ...prev,
      garnishes: prev.garnishes.map((g) =>
        g.id === garnishId ? { ...g, ...patch } : g
      ),
    }));
  };

  const handleDeleteGarnish = async (garnishId: string) => {
    await deleteGarnish(garnishId);
    setMenu((prev) => ({
      ...prev,
      garnishes: prev.garnishes.filter((g) => g.id !== garnishId),
      dishes: prev.dishes.map((d) => ({
        ...d,
        garnish_ids: d.garnish_ids.filter((id) => id !== garnishId),
      })),
    }));
  };

  // Bebidas CRUD
  const handleCreateDrink = async (name: string, price: number) => {
    const created = await createDrink(name, price);
    setMenu((prev) => ({ ...prev, drinks: [...prev.drinks, created] }));
  };

  const handleUpdateDrink = async (
    drinkId: string,
    patch: Partial<Pick<Drink, "name" | "price" | "active">>
  ) => {
    await updateDrink(drinkId, patch);
    setMenu((prev) => ({
      ...prev,
      drinks: prev.drinks.map((d) =>
        d.id === drinkId ? { ...d, ...patch } : d
      ),
    }));
  };

  const handleDeleteDrink = async (drinkId: string) => {
    await deleteDrink(drinkId);
    setMenu((prev) => ({
      ...prev,
      drinks: prev.drinks.filter((d) => d.id !== drinkId),
      dishes: prev.dishes.map((d) => ({
        ...d,
        included_drink_id:
          d.included_drink_id === drinkId ? null : d.included_drink_id,
      })),
    }));
  };

  // Admin CRUD
  const handleCreateUnit = async (name: string, address: string) => {
    const created = await createUnit(name, address);
    setUnits((prev) => [...prev, created]);
  };

  const handleUpdateUnit = async (
    unitId: string,
    patch: Partial<Pick<Unit, "name" | "address" | "active">>
  ) => {
    await updateUnit(unitId, patch);
    setUnits((prev) =>
      prev.map((u) => (u.id === unitId ? { ...u, ...patch } : u))
    );
  };

  const handleDeleteUnit = async (unitId: string) => {
    await deleteUnit(unitId);
    setUnits((prev) => prev.filter((u) => u.id !== unitId));
    if (selectedUnitId === unitId) setSelectedUnitId("all");
  };

  const handleCreateUser = async (input: {
    name: string;
    username: string;
    pin_code: string;
    role: UserRole;
    unit_id: string | null;
  }) => {
    const created = await createUser(input);
    setUsers((prev) => [...prev, created]);
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Partial<
      Pick<AppUser, "name" | "username" | "pin_code" | "role" | "unit_id" | "active">
    >
  ) => {
    await updateUser(userId, patch);
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, ...patch } : u))
    );
  };

  const handleDeleteUser = async (userId: string) => {
    await deleteUser(userId);
    setUsers((prev) => prev.filter((u) => u.id !== userId));
  };

  const pendingCount = orders.filter(
    (o) => o.order_status === "em_preparo" || o.order_status === "pronto"
  ).length;

  const lowStockCount = dailyStock.filter(
    (s) => s.remaining_qty <= s.min_alert_qty
  ).length;

  return (
    <div className="min-h-screen bg-[#fff9f4]">
      {/* Header Mania do Sabor (Azul Marinho + Laranja Vibrante) */}
      <header className="no-print sticky top-0 z-30 border-b-4 border-[#ff7a00] bg-[#0f146d] text-white shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/images/logo-mania-oficial.jpg"
              alt="Mania do Sabor"
              className="h-10 w-10 shrink-0 rounded-full border-2 border-[#ff7a00] bg-[#f77a00] object-cover shadow-sm sm:h-12 sm:w-12"
            />
            <div className="min-w-0">
              <h1 className="font-display truncate text-base font-black tracking-tight text-white sm:text-xl">
                Mania do Sabor
              </h1>
              <p className="truncate text-[11px] text-blue-200">
                {currentUser.name} •{" "}
                {isAdmin
                  ? "Admin Geral"
                  : activeOperationalUnit?.name ?? "Operador"}
                {!isSupabaseConfigured && " (Local)"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin ? (
              <div className="flex items-center gap-1 rounded-xl border border-[#ff7a00]/50 bg-[#1a2296] px-2 py-1">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#ff7a00]" />
                <select
                  value={selectedUnitId}
                  onChange={(e) => setSelectedUnitId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none"
                  aria-label="Filtrar unidade"
                >
                  <option value="all" className="text-stone-900">
                    Todas Unidades
                  </option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id} className="text-stone-900">
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#ff7a00]/50 bg-[#1a2296] px-2.5 py-1 text-[11px] font-bold text-orange-100">
                <Building2 className="h-3 w-3 text-[#ff7a00]" />
                {activeOperationalUnit?.name ?? "Unidade"}
              </span>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-blue-400/30 bg-[#1a2296] px-2.5 py-1.5 text-xs font-semibold text-blue-100 hover:bg-[#232db3]"
              title="Sair"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* Navegação topo (desktop md+) */}
        <nav className="mx-auto hidden max-w-6xl gap-1 px-4 pb-2.5 md:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  active
                    ? "bg-[#ff7a00] text-white shadow-sm"
                    : "text-blue-100 hover:bg-[#1a2296] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                {item.key === "pedidos" && pendingCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                      active
                        ? "bg-white text-[#0f146d]"
                        : "bg-[#ff7a00] text-white"
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
                {item.key === "estoque" && lowStockCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                      active
                        ? "bg-white text-red-600"
                        : "bg-red-500 text-white"
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Conteúdo principal */}
      <main className="no-print mx-auto max-w-6xl px-3 pt-4 pb-28 sm:px-4 md:py-6 md:pb-10">
        {activeTab === "novo" && (
          <NewOrderView
            menu={menu}
            unit={activeOperationalUnit}
            dailyStock={dailyStock}
            onCreateOrder={handleCreateOrder}
            onOrderCreated={(order) => setPrintingOrder(order)}
          />
        )}

        {activeTab === "pedidos" && (
          <OrdersQueueView
            orders={orders}
            loading={loading}
            onRefresh={loadAll}
            onUpdateStatus={handleUpdateStatus}
            onPrintOrder={(order) => setPrintingOrder(order)}
          />
        )}

        {activeTab === "estoque" && (
          <DailyStockView
            stockItems={dailyStock}
            menu={menu}
            unit={activeOperationalUnit}
            isAdmin={isAdmin}
            onUpsertStock={handleUpsertStock}
            onOpenDefaultStock={handleOpenDefaultStock}
            onDeleteStock={handleDeleteStock}
          />
        )}

        {activeTab === "caixa" && isAdmin && (
          <CashRegisterView
            orders={orders}
            sessions={sessions}
            onOpenCash={handleOpenCash}
            onCloseCash={handleCloseCash}
          />
        )}

        {activeTab === "dashboard" && isAdmin && (
          <DashboardView
            selectedUnitId={effectiveUnitFilter}
            units={units}
            onPrintOrder={(order) => setPrintingOrder(order)}
          />
        )}

        {activeTab === "cardapio" && isAdmin && (
          <MenuView
            menu={menu}
            onCreateDish={handleCreateDish}
            onUpdateDish={handleUpdateDish}
            onDeleteDish={handleDeleteDish}
            onCreateMeat={handleCreateMeat}
            onUpdateMeat={handleUpdateMeat}
            onDeleteMeat={handleDeleteMeat}
            onCreateGarnish={handleCreateGarnish}
            onUpdateGarnish={handleUpdateGarnish}
            onDeleteGarnish={handleDeleteGarnish}
            onCreateDrink={handleCreateDrink}
            onUpdateDrink={handleUpdateDrink}
            onDeleteDrink={handleDeleteDrink}
          />
        )}

        {activeTab === "admin" && isAdmin && (
          <AdminView
            currentUser={currentUser}
            units={units}
            users={users}
            onCreateUnit={handleCreateUnit}
            onUpdateUnit={handleUpdateUnit}
            onDeleteUnit={handleDeleteUnit}
            onCreateUser={handleCreateUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        )}
      </main>

      {/* Barra de Navegação Inferior fixa para Celular (< md) */}
      <nav
        aria-label="Navegação principal"
        className="no-print fixed right-0 bottom-0 left-0 z-40 border-t border-amber-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div
          className={`grid ${isAdmin ? "grid-cols-7" : "grid-cols-3"}`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-bold transition ${
                  active ? "text-[#ff7a00]" : "text-stone-500"
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {item.key === "pedidos" && pendingCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff7a00] px-1 text-[10px] font-black text-white">
                      {pendingCount}
                    </span>
                  )}
                  {item.key === "estoque" && lowStockCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">
                      {lowStockCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{item.mobileLabel}</span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-7 rounded-full bg-[#ff7a00]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal e área de impressão térmica 58mm */}
      <ReceiptModal
        order={printingOrder}
        onClose={() => setPrintingOrder(null)}
      />
    </div>
  );
}
