"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CupSoda,
  Flame,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { ProductImage } from "@/components/ProductImage";
import { PAYMENT_LABELS, formatBRL, formatDishNumber } from "@/lib/format";
import {
  applyStockDelta,
  extractConsumptionFromCart,
  findMatchingStockItem,
  resolveDrinkForDish,
} from "@/lib/stock";
import type {
  CartItem,
  DailyStockItem,
  Dish,
  DishCategory,
  Drink,
  Garnish,
  Meat,
  MenuData,
  Order,
  PaymentMethod,
  SelectedGarnish,
  ServingMode,
  Unit,
} from "@/types/pos";

interface NewOrderViewProps {
  menu: MenuData;
  unit: Unit | null;
  dailyStock?: DailyStockItem[];
  onCreateOrder: (payload: {
    customer_name: string;
    payment_method: PaymentMethod;
    cash_received: number | null;
    change_amount: number | null;
    notes: string;
    items: CartItem[];
  }) => Promise<Order>;
  onOrderCreated: (order: Order) => void;
}

const DONENESS_OPTIONS = ["", "Ao ponto", "Bem passada", "Mal passada"] as const;

const CATEGORY_TABS: { key: "todos" | DishCategory; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "prato", label: "Pratos (Mania 1-5)" },
  { key: "novidade", label: "MS Burguer" },
  { key: "promocao", label: "Carne na Pedra" },
  { key: "bebida", label: "Bebidas" },
  { key: "sobremesa", label: "Sobremesas" },
];

const CATEGORY_BADGES: Record<DishCategory, string> = {
  prato: "Prato",
  promocao: "Pedra",
  novidade: "Burguer",
  bebida: "Bebida",
  sobremesa: "Doce",
};

const PEDRA_COMBO_OPTIONS = [
  {
    id: "mania-1",
    label: "MANIA 1",
    detail: "Arroz, Farofa e Salada",
    garnishes: ["Arroz", "Farofa", "Salada"],
  },
  {
    id: "mania-2",
    label: "MANIA 2",
    detail: "Arroz, Farofa, Salada e Batatonese",
    garnishes: ["Arroz", "Farofa", "Salada", "Batatonese"],
  },
  {
    id: "mania-3",
    label: "MANIA 3",
    detail: "Arroz, Farofa, Salada e Vatapá",
    garnishes: ["Arroz", "Farofa", "Salada", "Vatapá"],
  },
  {
    id: "mania-4",
    label: "MANIA 4",
    detail: "Arroz, Farofa, Salada e Creme do Chef",
    garnishes: ["Arroz", "Farofa", "Salada", "Creme do Chef"],
  },
  {
    id: "mania-5",
    label: "MANIA 5",
    detail: "Arroz, Farofa, Salada, Batatonese, Vatapá e Creme do Chef",
    garnishes: [
      "Arroz",
      "Farofa",
      "Salada",
      "Batatonese",
      "Vatapá",
      "Creme do Chef",
    ],
  },
] as const;

function getPedraSlotCount(dish: Dish | undefined): number {
  if (!dish) return 0;
  const n = dish.name.toLowerCase();
  if (!n.includes("carne na pedra")) return 0;
  if (n.includes("3 pessoas")) return 3;
  if (n.includes("2 pessoas")) return 2;
  return 0;
}

export function NewOrderView({
  menu,
  unit,
  dailyStock = [],
  onCreateOrder,
  onOrderCreated,
}: NewOrderViewProps) {
  const activeDishes = useMemo(
    () =>
      menu.dishes
        .filter((d) => d.active)
        .sort((a, b) => a.dish_number - b.dish_number),
    [menu.dishes]
  );
  const activeMeats = useMemo(
    () => menu.meats.filter((m) => m.active),
    [menu.meats]
  );
  const activeGarnishes = useMemo(
    () => menu.garnishes.filter((g) => g.active),
    [menu.garnishes]
  );
  const activeDrinks = useMemo(
    () => menu.drinks.filter((d) => d.active),
    [menu.drinks]
  );

  const [customerName, setCustomerName] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"todos" | DishCategory>(
    "todos"
  );
  const [dishSearch, setDishSearch] = useState("");

  const [selectedDishId, setSelectedDishId] = useState<string>("");
  const [selectedMeatId, setSelectedMeatId] = useState<string>("");
  const [pedraChoices, setPedraChoices] = useState<string[]>([]);
  const [pedraRemovedGarnishes, setPedraRemovedGarnishes] = useState<
    Record<number, string[]>
  >({});
  const [kidsExtraQty, setKidsExtraQty] = useState(0);
  const [kidsRemovedGarnishes, setKidsRemovedGarnishes] = useState<string[]>(
    []
  );
  const [servingMode, setServingMode] = useState<ServingMode>("completo");
  const [selectedGarnishIds, setSelectedGarnishIds] = useState<string[]>([]);
  const [extraGarnishIds, setExtraGarnishIds] = useState<string[]>([]);
  const [doneness, setDoneness] = useState<string>("Ao ponto");
  const [extraDrinkId, setExtraDrinkId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState("");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [isTakeout, setIsTakeout] = useState(false);
  const [generalNotes, setGeneralNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmItems, setConfirmItems] = useState<CartItem[] | null>(null);

  const kidsDish = useMemo(
    () => activeDishes.find((d) => d.name.toLowerCase().includes("kids")),
    [activeDishes]
  );

  const selectedDish: Dish | undefined = activeDishes.find(
    (d) => d.id === selectedDishId
  );

  const getDefaultGarnishIdsForMode = (dish: Dish, mode: ServingMode) => {
    if (mode === "simples") {
      return dish.simples_garnish_ids;
    }
    return dish.garnish_ids;
  };

  const handleDeselectDish = () => {
    setSelectedDishId("");
    setPedraChoices([]);
    setPedraRemovedGarnishes({});
    setKidsExtraQty(0);
    setKidsRemovedGarnishes([]);
    setSelectedGarnishIds([]);
    setExtraGarnishIds([]);
    setExtraDrinkId("");
    setQuantity(1);
    setItemNotes("");
  };

  const handleSelectDish = (dish: Dish) => {
    if (selectedDishId === dish.id) {
      handleDeselectDish();
      return;
    }
    setSelectedDishId(dish.id);
    const slots = getPedraSlotCount(dish);
    setPedraChoices(slots > 0 ? Array.from({ length: slots }, () => "MANIA 1") : []);
    setPedraRemovedGarnishes({});
    setKidsExtraQty(0);
    setKidsRemovedGarnishes([]);
    const nextMode: ServingMode =
      dish.price_completo !== null ? "completo" : "unico";
    setServingMode(nextMode);
    setSelectedGarnishIds(getDefaultGarnishIdsForMode(dish, nextMode));
    setExtraGarnishIds([]);
    setExtraDrinkId("");
    setQuantity(1);
    setItemNotes("");
  };

  const filteredDishes = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return activeDishes.filter((d) => {
      if (kidsDish && d.id === kidsDish.id) {
        return false;
      }
      if (categoryFilter !== "todos" && d.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const numStr = String(d.dish_number);
      const padNum = String(d.dish_number).padStart(2, "0");
      return (
        numStr.includes(q) ||
        padNum.includes(q) ||
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });
  }, [activeDishes, categoryFilter, dishSearch]);

  const dishMeats: Meat[] = useMemo(() => {
    if (!selectedDish) return [];
    return activeMeats.filter((m) => selectedDish.meat_ids.includes(m.id));
  }, [activeMeats, selectedDish]);

  const chosenMeats: Meat[] = useMemo(() => {
    if (dishMeats.length <= 1) return dishMeats;
    const picked = dishMeats.find((m) => m.id === selectedMeatId);
    return picked ? [picked] : [dishMeats[0]];
  }, [dishMeats, selectedMeatId]);

  const includedDrink: Drink | null = useMemo(() => {
    if (!selectedDish?.included_drink_id) return null;
    return (
      activeDrinks.find((d) => d.id === selectedDish.included_drink_id) ?? null
    );
  }, [activeDrinks, selectedDish]);

  const extraDrink: Drink | null = useMemo(() => {
    if (!extraDrinkId) return null;
    return activeDrinks.find((d) => d.id === extraDrinkId) ?? null;
  }, [activeDrinks, extraDrinkId]);

  const activeDefaultGarnishIds = useMemo(() => {
    if (!selectedDish) return [];
    return getDefaultGarnishIdsForMode(selectedDish, servingMode);
  }, [selectedDish, servingMode]);

  const dishDefaultGarnishes: Garnish[] = useMemo(() => {
    return activeGarnishes.filter((g) =>
      activeDefaultGarnishIds.includes(g.id)
    );
  }, [activeGarnishes, activeDefaultGarnishIds]);

  const selectedGarnishes: SelectedGarnish[] = useMemo(() => {
    return dishDefaultGarnishes
      .filter((g) => selectedGarnishIds.includes(g.id))
      .map((g) => ({
        id: g.id,
        name: g.name,
        extra_price: 0,
      }));
  }, [dishDefaultGarnishes, selectedGarnishIds]);

  const removedGarnishes: string[] = useMemo(() => {
    return dishDefaultGarnishes
      .filter((g) => !selectedGarnishIds.includes(g.id))
      .map((g) => g.name);
  }, [dishDefaultGarnishes, selectedGarnishIds]);

  const selectedExtraGarnishes: SelectedGarnish[] = useMemo(() => {
    return activeGarnishes
      .filter((g) => extraGarnishIds.includes(g.id))
      .map((g) => ({
        id: g.id,
        name: g.name,
        extra_price: g.extra_price,
      }));
  }, [activeGarnishes, extraGarnishIds]);

  const baseDishPrice = useMemo(() => {
    if (!selectedDish) return 0;
    if (
      servingMode === "completo" &&
      selectedDish.price_completo !== null
    ) {
      return selectedDish.price_completo;
    }
    return selectedDish.price;
  }, [selectedDish, servingMode]);

  const currentUnitPrice = useMemo(() => {
    const extrasPrice = selectedExtraGarnishes.reduce(
      (s, g) => s + g.extra_price,
      0
    );
    const drinkExtra = extraDrink?.price ?? 0;
    return baseDishPrice + extrasPrice + drinkExtra;
  }, [baseDishPrice, selectedExtraGarnishes, extraDrink]);

  const currentSubtotal = currentUnitPrice * quantity;

  const isFoodDish =
    selectedDish &&
    selectedDish.category !== "bebida" &&
    selectedDish.category !== "sobremesa";

  const pedraSlotCount = getPedraSlotCount(selectedDish);

  const kidsExtraSubtotal =
    pedraSlotCount > 0 && kidsDish && kidsExtraQty > 0
      ? kidsDish.price * kidsExtraQty
      : 0;

  const buildCurrentCartItems = (): CartItem[] => {
    if (!selectedDish) return [];
    const comboSummary =
      pedraSlotCount > 0
        ? `Pratos: ${pedraChoices
            .slice(0, pedraSlotCount)
            .map((p, idx) => {
              const removed = pedraRemovedGarnishes[idx] ?? [];
              return removed.length > 0
                ? `${idx + 1}º ${p} (SEM: ${removed.join(", ")})`
                : `${idx + 1}º ${p}`;
            })
            .join(" | ")}`
        : "";
    const trimmedNotes = itemNotes.trim();
    const finalItemNotes = comboSummary
      ? trimmedNotes
        ? `${comboSummary} • ${trimmedNotes}`
        : comboSummary
      : trimmedNotes;

    const mainItem: CartItem = {
      tempId: crypto.randomUUID(),
      dish: selectedDish,
      serving_mode:
        selectedDish.price_completo !== null ? servingMode : "unico",
      meats: chosenMeats,
      included_garnishes: selectedGarnishes,
      removed_garnishes: removedGarnishes,
      extra_garnishes: selectedExtraGarnishes,
      included_drink: includedDrink,
      extra_drink: extraDrink,
      doneness: dishMeats.length > 0 ? doneness : "",
      quantity,
      unit_price: currentUnitPrice,
      subtotal: currentSubtotal,
      item_notes: finalItemNotes,
    };

    const items: CartItem[] = [mainItem];

    if (pedraSlotCount > 0 && kidsDish && kidsExtraQty > 0) {
      const kidsDefaultGarns = activeGarnishes.filter((g) =>
        kidsDish.garnish_ids.includes(g.id)
      );
      const kidsIncluded = kidsDefaultGarns
        .filter((g) => !kidsRemovedGarnishes.includes(g.name))
        .map((g) => ({ id: g.id, name: g.name, extra_price: 0 }));

      items.push({
        tempId: crypto.randomUUID(),
        dish: kidsDish,
        serving_mode: "unico",
        meats: [],
        included_garnishes: kidsIncluded,
        removed_garnishes: kidsRemovedGarnishes,
        extra_garnishes: [],
        included_drink: null,
        extra_drink: null,
        doneness: "",
        quantity: kidsExtraQty,
        unit_price: kidsDish.price,
        subtotal: kidsDish.price * kidsExtraQty,
        item_notes: "Extra da Carne na Pedra",
      });
    }

    return items;
  };

  const resetCurrentItem = () => {
    setSelectedDishId("");
    setSelectedMeatId("");
    setPedraChoices([]);
    setPedraRemovedGarnishes({});
    setKidsExtraQty(0);
    setKidsRemovedGarnishes([]);
    setSelectedGarnishIds([]);
    setExtraGarnishIds([]);
    setDoneness("Ao ponto");
    setExtraDrinkId("");
    setQuantity(1);
    setItemNotes("");
  };

  const toggleGarnish = (id: string) => {
    setSelectedGarnishIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleExtraGarnish = (id: string) => {
    setExtraGarnishIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const effectiveDailyStock: DailyStockItem[] = useMemo(() => {
    if (dailyStock.length === 0) return [];
    if (cart.length === 0) return dailyStock;
    const reserved = extractConsumptionFromCart(cart, activeDrinks);
    return dailyStock.map((item) => {
      const match = reserved.find(
        (c) =>
          (c.drink_id && item.drink_id === c.drink_id) ||
          (c.dish_id && item.dish_id === c.dish_id) ||
          c.item_name.trim().toLowerCase() === item.item_name.trim().toLowerCase()
      );
      if (!match) return item;
      const nextRemaining = Math.max(0, item.remaining_qty - match.quantity);
      return {
        ...item,
        sold_qty: item.sold_qty + match.quantity,
        remaining_qty: nextRemaining,
      };
    });
  }, [dailyStock, cart, activeDrinks]);

  const drinkStockSummary = useMemo(() => {
    const drinks = effectiveDailyStock.filter((s) => s.category === "bebida");
    const availableCount = drinks.filter((d) => d.remaining_qty > 0).length;
    const outCount = drinks.filter((d) => d.remaining_qty <= 0).length;
    const lowCount = drinks.filter(
      (d) => d.remaining_qty > 0 && d.remaining_qty <= d.min_alert_qty
    ).length;
    return { drinks, availableCount, outCount, lowCount };
  }, [effectiveDailyStock]);

  const handleAddToCart = () => {
    setErrorMsg(null);
    const items = buildCurrentCartItems();
    if (items.length === 0) return;
    if (effectiveDailyStock.length > 0) {
      try {
        const consumptions = extractConsumptionFromCart(items, activeDrinks);
        applyStockDelta(effectiveDailyStock, consumptions, "debit");
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Estoque insuficiente."
        );
        return;
      }
    }
    setCart((prev) => [...prev, ...items]);
    resetCurrentItem();
  };

  const handleRemoveFromCart = (tempId: string) => {
    setCart((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const cartTotal = cart.reduce((sum, i) => sum + i.subtotal, 0);
  const orderTotal =
    cart.length > 0 ? cartTotal : currentSubtotal + kidsExtraSubtotal;

  const cashReceived = Number(cashReceivedInput.replace(",", ".")) || 0;
  const changeAmount =
    paymentMethod === "dinheiro" && cashReceived > orderTotal
      ? cashReceived - orderTotal
      : 0;

  const handleRequestConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedCustomer = customerName.trim();
    if (!trimmedCustomer) {
      setErrorMsg("Digite o nome do cliente ou número da mesa.");
      return;
    }

    let itemsToConfirm = cart;
    if (itemsToConfirm.length === 0) {
      const currentItems = buildCurrentCartItems();
      if (currentItems.length === 0) {
        setErrorMsg("Selecione pelo menos 1 item do cardápio.");
        return;
      }
      if (effectiveDailyStock.length > 0) {
        try {
          const consumptions = extractConsumptionFromCart(
            currentItems,
            activeDrinks
          );
          applyStockDelta(effectiveDailyStock, consumptions, "debit");
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : "Estoque insuficiente."
          );
          return;
        }
      }
      itemsToConfirm = currentItems;
    }

    setConfirmItems(itemsToConfirm);
  };

  const handleConfirmCloseOrder = async () => {
    if (!confirmItems || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const trimmedNotes = generalNotes.trim();
      const finalNotes = isTakeout
        ? trimmedNotes
          ? `PARA VIAGEM • ${trimmedNotes}`
          : "PARA VIAGEM"
        : trimmedNotes;

      const created = await onCreateOrder({
        customer_name: customerName.trim(),
        payment_method: paymentMethod,
        cash_received:
          paymentMethod === "dinheiro" && cashReceived > 0
            ? cashReceived
            : null,
        change_amount:
          paymentMethod === "dinheiro" && cashReceived > 0
            ? changeAmount
            : null,
        notes: finalNotes,
        items: confirmItems,
      });

      setConfirmItems(null);
      setCustomerName("");
      setIsTakeout(false);
      setCart([]);
      resetCurrentItem();
      setCashReceivedInput("");
      setGeneralNotes("");
      onOrderCreated(created);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Não foi possível salvar o pedido."
      );
      setConfirmItems(null);
    } finally {
      setSubmitting(false);
    }
  };

  const formatModeLabel = (mode: ServingMode) =>
    mode === "simples"
      ? " (Simples)"
      : mode === "completo"
        ? " (Completo)"
        : "";

  return (
    <>
      <form
        onSubmit={handleRequestConfirmation}
        className="grid gap-5 pb-20 lg:grid-cols-12 lg:gap-6 lg:pb-0"
      >
        {/* Coluna Esquerda: Cardápio e Montagem */}
        <div className="space-y-5 lg:col-span-7">
          {unit && (
            <div className="flex items-center justify-between rounded-xl border border-[#ff7a00]/30 bg-amber-50/80 px-3.5 py-2 text-xs font-bold text-stone-800">
              <span>Lançando comanda na unidade:</span>
              <span className="text-[#ea580c]">{unit.name}</span>
            </div>
          )}

          {/* Cliente / Mesa + Para Viagem */}
          <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <label className="block text-sm font-bold text-stone-800">
              Cliente ou Mesa *
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ex: Mesa 04, João, Balcão..."
              className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-base text-stone-900 outline-none transition focus:border-[#ff7a00] focus:bg-white focus:ring-2 focus:ring-orange-100 sm:py-2.5 sm:text-sm"
            />
            <label
              className={`mt-3 flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                isTakeout
                  ? "border-[#ff7a00] bg-orange-50 text-[#0f146d]"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:border-[#ff7a00]/60"
              }`}
            >
              <span className="flex items-center gap-2.5 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={isTakeout}
                  onChange={(e) => setIsTakeout(e.target.checked)}
                  className="h-4 w-4 rounded border-stone-300 accent-[#ff7a00]"
                />
                Para viagem
              </span>
              {isTakeout && (
                <span className="rounded-full bg-[#ff7a00] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white">
                  PARA VIAGEM
                </span>
              )}
            </label>
          </section>

          {/* 1. Escolha do Item do Cardápio */}
          <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0f146d]">
                {selectedDish
                  ? "1. Item Selecionado"
                  : "1. Cardápio Mania do Sabor"}
              </h2>
              {selectedDish ? (
                <button
                  type="button"
                  onClick={handleDeselectDish}
                  className="inline-flex items-center gap-1 rounded-full border border-[#ff7a00]/60 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-800 hover:bg-orange-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Trocar item (ver todos)
                </button>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setCategoryFilter(tab.key)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        categoryFilter === tab.key
                          ? "bg-[#0f146d] text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!selectedDish && (
              <div className="mt-3 space-y-2.5">
                {/* Painel dinâmico de Estoque de Bebidas Hoje */}
                {drinkStockSummary.drinks.length > 0 ? (
                  <div className="rounded-xl border border-[#0f146d]/15 bg-[#0f146d]/[0.03] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5 text-[#0f146d]">
                        <CupSoda className="h-3.5 w-3.5 text-[#ff7a00]" />
                        Bebidas Disponíveis Hoje (
                        {drinkStockSummary.availableCount}/
                        {drinkStockSummary.drinks.length})
                      </span>
                      <div className="flex items-center gap-2">
                        {drinkStockSummary.lowCount > 0 && (
                          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-800">
                            {drinkStockSummary.lowCount} baixo
                          </span>
                        )}
                        {drinkStockSummary.outCount > 0 && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                            {drinkStockSummary.outCount} esgotada(s)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {drinkStockSummary.drinks.map((dr) => {
                        const isOut = dr.remaining_qty <= 0;
                        const isLow =
                          !isOut && dr.remaining_qty <= dr.min_alert_qty;
                        return (
                          <span
                            key={dr.id}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                              isOut
                                ? "border-red-200 bg-red-50 text-red-700 line-through"
                                : isLow
                                  ? "border-orange-200 bg-orange-50 text-orange-800"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {dr.item_name}:{" "}
                            <strong>
                              {isOut ? "ESGOTADO" : `${dr.remaining_qty} un.`}
                            </strong>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-3 py-2 text-[11px] font-medium text-stone-500">
                    Estoque de bebidas do dia ainda não foi aberto pelo
                    administrador.
                  </div>
                )}

                <div className="relative">
                  <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-stone-400" />
                  <input
                    type="text"
                    value={dishSearch}
                    onChange={(e) => setDishSearch(e.target.value)}
                    placeholder="Buscar pelo número (ex: 01, 12) ou nome (ex: parmegiana, coca)..."
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pr-3 pl-9 text-sm text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div
              className={`mt-3 grid gap-2.5 ${
                selectedDish ? "grid-cols-1" : "sm:grid-cols-2"
              }`}
            >
              {(selectedDish ? [selectedDish] : filteredDishes).map((dish) => {
                const isSelected = selectedDish?.id === dish.id;
                const comboDrink = dish.included_drink_id
                  ? activeDrinks.find((d) => d.id === dish.included_drink_id)
                  : null;
                const hasSimplesCompleto = dish.price_completo !== null;
                const matchedDrink =
                  dish.category === "bebida"
                    ? resolveDrinkForDish(dish, activeDrinks)
                    : null;
                const stockEntry =
                  effectiveDailyStock.length > 0
                    ? findMatchingStockItem(effectiveDailyStock, {
                        drink_id: matchedDrink?.id ?? comboDrink?.id ?? null,
                        dish_id: dish.id,
                        item_name: matchedDrink?.name ?? dish.name,
                      })
                    : undefined;
                const isOutOfStock = stockEntry
                  ? stockEntry.remaining_qty <= 0
                  : false;

                return (
                  <div
                    key={dish.id}
                    onClick={() => {
                      if (!isOutOfStock) handleSelectDish(dish);
                    }}
                    role="button"
                    tabIndex={isOutOfStock ? -1 : 0}
                    onKeyDown={(e) => {
                      if (
                        !isOutOfStock &&
                        (e.key === "Enter" || e.key === " ")
                      ) {
                        e.preventDefault();
                        handleSelectDish(dish);
                      }
                    }}
                    className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-left transition ${
                      isOutOfStock
                        ? "cursor-not-allowed border-red-200 bg-red-50/50 opacity-65"
                        : isSelected
                          ? "cursor-pointer border-[#ff7a00] bg-orange-50/70 ring-2 ring-orange-200"
                          : "cursor-pointer border-stone-200 bg-white hover:border-[#ff7a00]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {dish.image_url ? (
                        <ProductImage
                          src={dish.image_url}
                          alt={dish.name}
                          label={formatDishNumber(dish.dish_number)}
                          className="h-14 w-14 shrink-0"
                        />
                      ) : (
                        <div
                          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border font-black ${
                            dish.category === "promocao" ||
                            dish.category === "novidade"
                              ? "border-[#0f146d] bg-[#0f146d] text-white"
                              : "border-orange-200 bg-orange-100 text-orange-800"
                          }`}
                        >
                          <span className="text-sm leading-none">
                            {formatDishNumber(dish.dish_number)}
                          </span>
                          <span className="mt-0.5 text-[8px] font-bold uppercase">
                            {CATEGORY_BADGES[dish.category]}
                          </span>
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-extrabold text-stone-900">
                            {dish.name}
                          </span>
                          {isSelected && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff7a00] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>

                        {!hasSimplesCompleto && (
                          <div className="mt-0.5 text-sm font-black text-[#ff7a00]">
                            {formatBRL(dish.price)}
                          </div>
                        )}

                        {comboDrink && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <CupSoda className="h-3 w-3" />+ {comboDrink.name}
                          </div>
                        )}

                        {stockEntry && (
                          <div
                            className={`mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                              stockEntry.remaining_qty <= 0
                                ? "bg-red-100 text-red-700"
                                : stockEntry.remaining_qty <=
                                    stockEntry.min_alert_qty
                                  ? "bg-orange-100 text-orange-800"
                                  : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {stockEntry.remaining_qty <= 0
                              ? "ESGOTADO HOJE"
                              : `Estoque: ${stockEntry.remaining_qty} un.`}
                          </div>
                        )}
                      </div>
                    </div>

                    {hasSimplesCompleto && dish.price_completo !== null && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDishId(dish.id);
                            setServingMode("simples");
                            setSelectedGarnishIds(
                              getDefaultGarnishIdsForMode(dish, "simples")
                            );
                            setExtraGarnishIds([]);
                            setExtraDrinkId("");
                            setItemNotes("");
                          }}
                          className={`rounded-lg border px-2 py-1.5 text-center text-xs font-bold transition ${
                            isSelected && servingMode === "simples"
                              ? "border-[#ff7a00] bg-[#ff7a00] text-white shadow-xs"
                              : "border-stone-200 bg-stone-50 text-stone-800 hover:border-[#ff7a00]/60 hover:bg-orange-50"
                          }`}
                        >
                          Simples {formatBRL(dish.price)}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDishId(dish.id);
                            setServingMode("completo");
                            setSelectedGarnishIds(
                              getDefaultGarnishIdsForMode(dish, "completo")
                            );
                            setExtraGarnishIds([]);
                            setExtraDrinkId("");
                            setItemNotes("");
                          }}
                          className={`rounded-lg border px-2 py-1.5 text-center text-xs font-bold transition ${
                            isSelected && servingMode === "completo"
                              ? "border-[#0f146d] bg-[#0f146d] text-white shadow-xs"
                              : "border-stone-200 bg-stone-50 text-stone-800 hover:border-[#ff7a00]/60 hover:bg-orange-50"
                          }`}
                        >
                          Completo {formatBRL(dish.price_completo)}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Proteína & Ponto (quando o prato tem proteína/carne) */}
          {selectedDish && dishMeats.length > 0 && (
            <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
              {dishMeats.length > 1 && (
                <div className="mb-4 border-b border-stone-100 pb-3">
                  <h2 className="text-sm font-bold text-[#0f146d]">
                    Escolha a Proteína do seu Prato
                  </h2>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {dishMeats.map((meat) => {
                      const active = chosenMeats[0]?.id === meat.id;
                      return (
                        <button
                          key={meat.id}
                          type="button"
                          onClick={() => setSelectedMeatId(meat.id)}
                          className={`rounded-xl border px-4 py-2 text-xs font-extrabold transition ${
                            active
                              ? "border-[#ff7a00] bg-[#ff7a00] text-white shadow-xs"
                              : "border-stone-200 bg-stone-50 text-stone-800 hover:border-[#ff7a00]"
                          }`}
                        >
                          {meat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-stone-900">
                  Ponto / Preparo
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#ea580c]">
                  <Flame className="h-3.5 w-3.5 text-red-600" />
                  {chosenMeats.map((m) => m.name).join(" + ")}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {DONENESS_OPTIONS.map((opt) => {
                  const label = opt || "Sem preferência";
                  const active = doneness === opt;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setDoneness(opt)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? "border-[#0f146d] bg-[#0f146d] text-white"
                          : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Aba / Seção exclusiva de Prato Kids Extra dentro da Carne na Pedra */}
              {kidsDish && (
                <div className="mt-4 rounded-xl border-2 border-dashed border-[#ff7a00]/50 bg-orange-50/50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#0f146d] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          Extra Opcional
                        </span>
                        <h3 className="text-sm font-extrabold text-[#0f146d]">
                          {kidsDish.name} — {formatBRL(kidsDish.price)}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600">
                        Só Arroz e Farofa (exclusivo ao pedir Carne na Pedra).
                      </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white p-1">
                      <button
                        type="button"
                        onClick={() =>
                          setKidsExtraQty((q) => Math.max(0, q - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200"
                        aria-label="Diminuir Prato Kids"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-6 text-center text-sm font-extrabold text-[#0f146d]">
                        {kidsExtraQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setKidsExtraQty((q) => q + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ff7a00] text-white hover:bg-[#ea580c]"
                        aria-label="Adicionar Prato Kids"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {kidsExtraQty > 0 && (
                    <div className="mt-2.5 border-t border-orange-200/70 pt-2.5">
                      <div className="text-[11px] font-bold text-stone-600">
                        Guarnições do Prato Kids{" "}
                        <span className="font-normal text-stone-400">
                          (desmarque se não quiser):
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {["Arroz", "Farofa"].map((gName) => {
                          const isRemoved =
                            kidsRemovedGarnishes.includes(gName);
                          return (
                            <button
                              key={gName}
                              type="button"
                              onClick={() =>
                                setKidsRemovedGarnishes((prev) =>
                                  prev.includes(gName)
                                    ? prev.filter((x) => x !== gName)
                                    : [...prev, gName]
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                isRemoved
                                  ? "border-red-300 bg-red-50 text-red-700 line-through"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-800"
                              }`}
                            >
                              {!isRemoved ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <X className="h-3 w-3" />
                              )}
                              {isRemoved ? `SEM ${gName}` : gName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Seleção de Pratos da Carne na Pedra (2 ou 3 pratos: Mania 1-5 ou Prato Kids) */}
          {selectedDish && pedraSlotCount > 0 && (
            <section className="rounded-2xl border border-[#ff7a00]/40 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-[#0f146d]">
                  Escolha os {pedraSlotCount} Pratos da Carne na Pedra
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Escolha entre os pratos <strong>MANIA 1 a 5</strong> e, se
                  desejar, adicione <strong>Prato Kids</strong> na aba abaixo.
                </p>
              </div>

              <div className="mt-3 space-y-3">
                {Array.from({ length: pedraSlotCount }, (_, slotIdx) => {
                  const currentChoice = pedraChoices[slotIdx] ?? "MANIA 1";
                  const selectedOpt =
                    PEDRA_COMBO_OPTIONS.find(
                      (o) => o.label === currentChoice
                    ) ?? PEDRA_COMBO_OPTIONS[0];
                  const removedInSlot = pedraRemovedGarnishes[slotIdx] ?? [];

                  return (
                    <div
                      key={slotIdx}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-3"
                    >
                      <div className="text-xs font-extrabold uppercase text-[#0f146d]">
                        {slotIdx + 1}º Prato
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {PEDRA_COMBO_OPTIONS.map((opt) => {
                          const active = currentChoice === opt.label;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setPedraChoices((prev) => {
                                  const next = [...prev];
                                  next[slotIdx] = opt.label;
                                  return next;
                                });
                                setPedraRemovedGarnishes((prev) => ({
                                  ...prev,
                                  [slotIdx]: [],
                                }));
                              }}
                              className={`rounded-xl border px-2.5 py-2 text-left transition ${
                                active
                                  ? "border-[#ff7a00] bg-[#ff7a00] text-white shadow-xs"
                                  : "border-stone-200 bg-white text-stone-800 hover:border-[#ff7a00]/60"
                              }`}
                            >
                              <div className="text-xs font-extrabold">
                                {opt.label}
                              </div>
                              <div
                                className={`mt-0.5 text-[10px] leading-tight ${
                                  active ? "text-orange-50" : "text-stone-500"
                                }`}
                              >
                                {opt.detail}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Guarnições do prato selecionado neste slot (desmarcar o que não quer) */}
                      <div className="mt-2.5 border-t border-stone-200/80 pt-2.5">
                        <div className="text-[11px] font-bold text-stone-600">
                          Guarnições do {slotIdx + 1}º Prato{" "}
                          <span className="font-normal text-stone-400">
                            (desmarque o que não quiser):
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {selectedOpt.garnishes.map((garnName) => {
                            const isRemoved = removedInSlot.includes(garnName);
                            return (
                              <button
                                key={garnName}
                                type="button"
                                onClick={() =>
                                  setPedraRemovedGarnishes((prev) => {
                                    const cur = prev[slotIdx] ?? [];
                                    const next = cur.includes(garnName)
                                      ? cur.filter((g) => g !== garnName)
                                      : [...cur, garnName];
                                    return { ...prev, [slotIdx]: next };
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                  isRemoved
                                    ? "border-red-300 bg-red-50 text-red-700 line-through"
                                    : "border-emerald-300 bg-emerald-50 text-emerald-800"
                                }`}
                              >
                                {!isRemoved ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <X className="h-3 w-3" />
                                )}
                                {isRemoved ? `SEM ${garnName}` : garnName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Aba / Seção exclusiva de Prato Kids Extra dentro da Carne na Pedra */}
              {kidsDish && (
                <div className="mt-4 rounded-xl border-2 border-dashed border-[#ff7a00]/50 bg-orange-50/50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#0f146d] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          Extra Opcional
                        </span>
                        <h3 className="text-sm font-extrabold text-[#0f146d]">
                          {kidsDish.name} — {formatBRL(kidsDish.price)}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600">
                        Só Arroz e Farofa (exclusivo ao pedir Carne na Pedra).
                      </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white p-1">
                      <button
                        type="button"
                        onClick={() =>
                          setKidsExtraQty((q) => Math.max(0, q - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200"
                        aria-label="Diminuir Prato Kids"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-6 text-center text-sm font-extrabold text-[#0f146d]">
                        {kidsExtraQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setKidsExtraQty((q) => q + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ff7a00] text-white hover:bg-[#ea580c]"
                        aria-label="Adicionar Prato Kids"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {kidsExtraQty > 0 && (
                    <div className="mt-2.5 border-t border-orange-200/70 pt-2.5">
                      <div className="text-[11px] font-bold text-stone-600">
                        Guarnições do Prato Kids{" "}
                        <span className="font-normal text-stone-400">
                          (desmarque se não quiser):
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {["Arroz", "Farofa"].map((gName) => {
                          const isRemoved =
                            kidsRemovedGarnishes.includes(gName);
                          return (
                            <button
                              key={gName}
                              type="button"
                              onClick={() =>
                                setKidsRemovedGarnishes((prev) =>
                                  prev.includes(gName)
                                    ? prev.filter((x) => x !== gName)
                                    : [...prev, gName]
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                isRemoved
                                  ? "border-red-300 bg-red-50 text-red-700 line-through"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-800"
                              }`}
                            >
                              {!isRemoved ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <X className="h-3 w-3" />
                              )}
                              {isRemoved ? `SEM ${gName}` : gName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Acompanhamentos inclusos (já vêm marcados — desmarcar o que o cliente não quer) */}
          {selectedDish &&
            pedraSlotCount === 0 &&
            dishDefaultGarnishes.length > 0 && (
            <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0f146d]">
                    {selectedDish.category === "novidade" ||
                    selectedDish.name.toLowerCase().includes("burguer") ||
                    selectedDish.name.toLowerCase().includes("sandu")
                      ? "Ingredientes do Sanduíche / Hambúrguer"
                      : "Acompanhamentos Inclusos"}
                  </h2>
                  <p className="text-xs text-stone-500">
                    Já vêm marcados.{" "}
                    <strong className="text-red-700">Desmarque</strong> se o
                    cliente não quiser algum (ex:{" "}
                    {selectedDish.category === "novidade"
                      ? "sem alface, sem bacon"
                      : "sem salada, sem farofa"}
                    ).
                  </p>
                </div>

                {removedGarnishes.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedGarnishIds(activeDefaultGarnishIds)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Marcar todos
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {dishDefaultGarnishes.map((garnish) => {
                  const checked = selectedGarnishIds.includes(garnish.id);
                  return (
                    <button
                      key={garnish.id}
                      type="button"
                      onClick={() => toggleGarnish(garnish.id)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                        checked
                          ? "border-emerald-400 bg-emerald-50/70 text-stone-900"
                          : "border-red-200 bg-red-50/60 text-red-800"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-semibold">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            checked
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-red-300 bg-white"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className={checked ? "" : "line-through"}>
                          {garnish.name}
                        </span>
                      </span>
                      {!checked && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700 uppercase">
                          SEM
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {removedGarnishes.length > 0 && (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                  Retirar do prato: {removedGarnishes.join(", ")}
                </div>
              )}
            </section>
          )}

          {/* Quantidade, Bebida Extra e Observação (só aparece após selecionar um item) */}
          {selectedDish && (
            <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="block text-sm font-bold text-stone-800">
                  Quantidade
                </label>
                <div className="mt-2 flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-stone-700 shadow-xs hover:bg-stone-100"
                    aria-label="Diminuir quantidade"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="text-base font-bold text-stone-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-stone-700 shadow-xs hover:bg-stone-100"
                    aria-label="Aumentar quantidade"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {isFoodDish && (
                <div className="sm:col-span-8">
                  <label className="block text-sm font-bold text-stone-800">
                    Bebida extra junto (opcional)
                  </label>
                  <select
                    value={extraDrinkId}
                    onChange={(e) => setExtraDrinkId(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
                  >
                    <option value="">Nenhuma bebida extra</option>
                    {activeDrinks.map((drink) => {
                      const dStock =
                        effectiveDailyStock.length > 0
                          ? findMatchingStockItem(effectiveDailyStock, {
                              drink_id: drink.id,
                              dish_id: null,
                              item_name: drink.name,
                            })
                          : undefined;
                      const out = dStock ? dStock.remaining_qty <= 0 : false;
                      return (
                        <option key={drink.id} value={drink.id} disabled={out}>
                          {drink.name} (+ {formatBRL(drink.price)})
                          {dStock
                            ? out
                              ? " — ESGOTADO"
                              : ` — ${dStock.remaining_qty} un.`
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            <div className="mt-3">
              <label className="block text-sm font-bold text-stone-800">
                Observação deste item
              </label>
              <input
                type="text"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Ex: bem passada, para viagem, gelo e limão..."
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-base text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white sm:text-sm"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
              <div className="text-sm text-stone-600">
                Valor deste item:{" "}
                <span className="font-bold text-stone-900">
                  {formatBRL(currentSubtotal + kidsExtraSubtotal)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                className="inline-flex items-center gap-2 rounded-xl border border-[#ff7a00]/60 bg-orange-50 px-3.5 py-2 text-sm font-bold text-orange-800 hover:bg-orange-100"
              >
                <ShoppingBag className="h-4 w-4" />
                Adicionar na comanda
              </button>
            </div>
          </section>
          )}
        </div>

        {/* Coluna Direita: Resumo da Comanda */}
        <div className="space-y-5 lg:col-span-5">
          <div className="sticky top-4 space-y-5 rounded-2xl border border-[#ff7a00]/30 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-stone-900">
                Resumo da Comanda
              </h2>
              {isTakeout && (
                <span className="rounded-full bg-[#ff7a00] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white">
                  PARA VIAGEM
                </span>
              )}
            </div>

            {cart.length > 0 ? (
              <div className="space-y-2.5">
                {cart.map((item) => (
                  <div
                    key={item.tempId}
                    className="flex items-start justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-stone-900">
                        {item.quantity}x {item.dish.name}
                        {formatModeLabel(item.serving_mode)} —{" "}
                        {formatBRL(item.subtotal)}
                      </div>
                      {item.meats.length > 0 && (
                        <div className="text-xs text-stone-600">
                          Carne: {item.meats.map((m) => m.name).join(", ")}
                          {item.doneness ? ` (${item.doneness})` : ""}
                        </div>
                      )}
                      {item.included_drink && (
                        <div className="text-xs font-semibold text-amber-800">
                          Combo: {item.included_drink.name}
                        </div>
                      )}
                      {item.extra_drink && (
                        <div className="text-xs font-semibold text-[#ea580c]">
                          Extra: {item.extra_drink.name}
                        </div>
                      )}
                      {item.removed_garnishes.length > 0 && (
                        <div className="text-xs font-bold text-red-700">
                          SEM: {item.removed_garnishes.join(", ")}
                        </div>
                      )}
                      {item.extra_garnishes.length > 0 && (
                        <div className="text-xs font-semibold text-amber-800">
                          Adicionais:{" "}
                          {item.extra_garnishes
                            .map((g) => `+${g.name}`)
                            .join(", ")}
                        </div>
                      )}
                      {item.item_notes && (
                        <div className="text-xs italic text-stone-500">
                          Obs: {item.item_notes}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromCart(item.tempId)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="Remover item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : selectedDish ? (
              <div className="space-y-1 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3.5 text-sm">
                <div className="font-bold text-stone-900">
                  {quantity}x {selectedDish?.name ?? "-"}
                  {selectedDish?.price_completo !== null
                    ? formatModeLabel(servingMode)
                    : ""}
                </div>
                {dishMeats.length > 0 && (
                  <div className="text-xs text-stone-600">
                    Carne: {dishMeats.map((m) => m.name).join(", ")}
                    {doneness ? ` (${doneness})` : ""}
                  </div>
                )}
                {includedDrink && (
                  <div className="text-xs font-semibold text-amber-800">
                    Combo: {includedDrink.name}
                  </div>
                )}
                {extraDrink && (
                  <div className="text-xs font-semibold text-[#ea580c]">
                    Extra: {extraDrink.name}
                  </div>
                )}
                {removedGarnishes.length > 0 ? (
                  <div className="text-xs font-bold text-red-700">
                    SEM: {removedGarnishes.join(", ")}
                  </div>
                ) : (
                  dishDefaultGarnishes.length > 0 && (
                    <div className="text-xs text-emerald-700">
                      Acompanhamentos:{" "}
                      {dishDefaultGarnishes.map((g) => g.name).join(", ")}
                    </div>
                  )
                )}
                {selectedExtraGarnishes.length > 0 && (
                  <div className="text-xs font-semibold text-amber-800">
                    Adicionais:{" "}
                    {selectedExtraGarnishes.map((g) => `+${g.name}`).join(", ")}
                  </div>
                )}
                {itemNotes && (
                  <div className="text-xs italic text-stone-500">
                    Obs: {itemNotes}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50 p-3.5 text-center text-xs text-stone-500">
                Toque em um item do cardápio ao lado para montar a comanda.
              </div>
            )}

            {/* Forma de pagamento */}
            <div>
              <label className="block text-sm font-bold text-stone-800">
                Forma de pagamento
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map(
                  (method) => {
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          active
                            ? "border-[#ff7a00] bg-[#ff7a00] text-white"
                            : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                        }`}
                      >
                        {PAYMENT_LABELS[method]}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {paymentMethod === "dinheiro" && (
              <div className="rounded-xl border border-[#ff7a00]/30 bg-amber-50/70 p-3">
                <label className="block text-xs font-bold text-amber-900">
                  Valor recebido em dinheiro (opcional, para calcular troco)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  placeholder="Ex: 50,00"
                  className="mt-1.5 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-base text-stone-900 outline-none focus:border-amber-500 sm:text-sm"
                />
                {cashReceived > 0 && (
                  <div className="mt-2 flex justify-between text-xs font-bold text-amber-900">
                    <span>Troco:</span>
                    <span>{formatBRL(changeAmount)}</span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-700">
                Observação geral da comanda (opcional)
              </label>
              <input
                type="text"
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                placeholder="Ex: para viagem, entregar na mesa..."
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-base text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white sm:text-sm"
              />
            </div>

            {/* Total */}
            <div className="rounded-xl bg-stone-900 p-4 text-white">
              <div className="text-xs font-bold tracking-wide text-amber-400 uppercase">
                Total da Comanda
              </div>
              <div className="mt-1 text-3xl font-black text-white">
                {formatBRL(orderTotal)}
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="hidden w-full items-center justify-center gap-2 rounded-xl bg-[#ff7a00] px-4 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#ea580c] disabled:opacity-60 lg:flex"
            >
              <Printer className="h-5 w-5" />
              Revisar e Gerar Comanda
            </button>
          </div>
        </div>

        {/* Barra fixa no celular */}
        <div className="fixed right-0 bottom-[61px] left-0 z-30 border-t border-[#ff7a00]/30 bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold text-stone-500 uppercase">
                Total ({cart.length > 0 ? `${cart.length} itens` : `${quantity}x`})
              </div>
              <div className="text-xl font-black text-[#ff7a00]">
                {formatBRL(orderTotal)}
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff7a00] px-4 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              Revisar e Gerar Comanda
            </button>
          </div>
        </div>
      </form>

      {/* Modal de Confirmação */}
      {confirmItems && (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#ff7a00]/30 bg-[#0f146d] px-4 py-3.5 text-white">
              <div>
                <h3 className="text-base font-black text-amber-400">
                  Confirmar Comanda?
                </h3>
                <p className="text-xs text-stone-300">
                  Confira os itens e acompanhamentos antes de imprimir
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmItems(null)}
                className="rounded-lg p-1.5 text-stone-300 hover:bg-[#1a2296]"
                aria-label="Voltar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4 text-sm">
              <div className="rounded-xl bg-stone-50 p-3">
                <div className="text-xs text-stone-500">Cliente / Mesa</div>
                <div className="text-base font-extrabold text-stone-900">
                  {customerName.trim()}
                </div>
                {unit && (
                  <div className="mt-0.5 text-xs font-semibold text-[#ea580c]">
                    Unidade: {unit.name}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {confirmItems.map((item) => (
                  <div
                    key={item.tempId}
                    className="rounded-xl border border-stone-200 p-3"
                  >
                    <div className="flex justify-between font-bold text-stone-900">
                      <span>
                        {item.quantity}x {item.dish.name}
                        {formatModeLabel(item.serving_mode)}
                      </span>
                      <span>{formatBRL(item.subtotal)}</span>
                    </div>
                    {item.meats.length > 0 && (
                      <div className="text-xs text-stone-600">
                        Carne: {item.meats.map((m) => m.name).join(", ")}
                        {item.doneness ? ` (${item.doneness})` : ""}
                      </div>
                    )}
                    {item.included_drink && (
                      <div className="text-xs font-semibold text-amber-800">
                        Combo: {item.included_drink.name}
                      </div>
                    )}
                    {item.extra_drink && (
                      <div className="text-xs font-semibold text-[#ea580c]">
                        Extra: {item.extra_drink.name}
                      </div>
                    )}
                    {item.removed_garnishes.length > 0 && (
                      <div className="text-xs font-bold text-red-700">
                        SEM: {item.removed_garnishes.join(", ")}
                      </div>
                    )}
                    {item.extra_garnishes.length > 0 && (
                      <div className="text-xs font-semibold text-amber-800">
                        Adicionais:{" "}
                        {item.extra_garnishes
                          .map((g) => `+${g.name} (${formatBRL(g.extra_price)})`)
                          .join(", ")}
                      </div>
                    )}
                    {item.item_notes && (
                      <div className="text-xs italic text-stone-500">
                        Obs: {item.item_notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#ff7a00]/30 bg-amber-50/70 p-3">
                <div className="flex justify-between text-xs font-semibold text-stone-700">
                  <span>Pagamento:</span>
                  <span>{PAYMENT_LABELS[paymentMethod]}</span>
                </div>
                {paymentMethod === "dinheiro" && cashReceived > 0 && (
                  <div className="mt-1 flex justify-between text-xs text-stone-600">
                    <span>Recebido / Troco:</span>
                    <span>
                      {formatBRL(cashReceived)} / {formatBRL(changeAmount)}
                    </span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between border-t border-[#ff7a00]/30 pt-2">
                  <span className="text-sm font-extrabold text-stone-900">
                    TOTAL DA COMANDA
                  </span>
                  <span className="text-2xl font-black text-[#ff7a00]">
                    {formatBRL(orderTotal)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-stone-100 bg-white p-3.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmItems(null)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm font-bold text-stone-700 hover:bg-stone-50"
              >
                Voltar e Editar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmCloseOrder}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Gerando..." : "Confirmar e Imprimir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
