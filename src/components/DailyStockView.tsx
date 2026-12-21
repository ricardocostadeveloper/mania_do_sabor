"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CupSoda,
  Minus,
  PackageCheck,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { getTodayDateISO } from "@/lib/stock";
import type { DailyStockItem, MenuData, Unit } from "@/types/pos";

interface DailyStockViewProps {
  stockItems: DailyStockItem[];
  menu: MenuData;
  unit: Unit | null;
  isAdmin?: boolean;
  onUpsertStock: (input: {
    id?: string;
    unit_id: string | null;
    drink_id: string | null;
    dish_id: string | null;
    item_name: string;
    category: "bebida" | "outro";
    initial_qty: number;
    min_alert_qty?: number;
  }) => Promise<void>;
  onOpenDefaultStock: () => Promise<void>;
  onDeleteStock: (stockId: string) => Promise<void>;
}

export function DailyStockView({
  stockItems,
  menu,
  unit,
  isAdmin = true,
  onUpsertStock,
  onOpenDefaultStock,
  onDeleteStock,
}: DailyStockViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openingDefaults, setOpeningDefaults] = useState(false);
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});
  const [selectedSource, setSelectedSource] = useState<string>("");
  const [newInitialQty, setNewInitialQty] = useState<string>("20");
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const todayFormatted = useMemo(() => {
    const [y, m, d] = getTodayDateISO().split("-");
    return `${d}/${m}/${y}`;
  }, []);

  const stats = useMemo(() => {
    const totalRemaining = stockItems.reduce(
      (s, i) => s + i.remaining_qty,
      0
    );
    const totalSold = stockItems.reduce((s, i) => s + i.sold_qty, 0);
    const lowOrEmpty = stockItems.filter(
      (i) => i.remaining_qty <= i.min_alert_qty
    ).length;
    return {
      totalItems: stockItems.length,
      totalRemaining,
      totalSold,
      lowOrEmpty,
    };
  }, [stockItems]);

  // Opções disponíveis para adicionar manualmente ao estoque de hoje
  const addableOptions = useMemo(() => {
    const existingDrinkIds = new Set(
      stockItems.map((s) => s.drink_id).filter(Boolean)
    );
    const existingDishIds = new Set(
      stockItems.map((s) => s.dish_id).filter(Boolean)
    );

    const drinkOpts = menu.drinks
      .filter((d) => d.active && !existingDrinkIds.has(d.id))
      .map((d) => ({
        value: `drink:${d.id}`,
        label: `Bebida: ${d.name}`,
      }));

    const dishOpts = menu.dishes
      .filter(
        (d) =>
          d.active &&
          d.category !== "bebida" &&
          !existingDishIds.has(d.id)
      )
      .map((d) => ({
        value: `dish:${d.id}`,
        label: `Cardápio: #${String(d.dish_number).padStart(2, "0")} ${d.name}`,
      }));

    return [...drinkOpts, ...dishOpts];
  }, [menu, stockItems]);

  const handleQuickAdjust = async (item: DailyStockItem, delta: number) => {
    const nextInitial = Math.max(item.sold_qty, item.initial_qty + delta);
    setBusyId(item.id);
    setFeedback(null);
    try {
      await onUpsertStock({
        id: item.id,
        unit_id: item.unit_id,
        drink_id: item.drink_id,
        dish_id: item.dish_id,
        item_name: item.item_name,
        category: item.category,
        initial_qty: nextInitial,
        min_alert_qty: item.min_alert_qty,
      });
      setDraftQty((prev) => ({ ...prev, [item.id]: String(nextInitial) }));
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDraft = async (item: DailyStockItem) => {
    const raw = draftQty[item.id];
    const parsed = Math.max(item.sold_qty, Math.floor(Number(raw) || 0));
    setBusyId(item.id);
    setFeedback(null);
    try {
      await onUpsertStock({
        id: item.id,
        unit_id: item.unit_id,
        drink_id: item.drink_id,
        dish_id: item.dish_id,
        item_name: item.item_name,
        category: item.category,
        initial_qty: parsed,
        min_alert_qty: item.min_alert_qty,
      });
      setFeedback(`Estoque de "${item.item_name}" atualizado para ${parsed} un.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDefaults = async () => {
    setOpeningDefaults(true);
    setFeedback(null);
    try {
      await onOpenDefaultStock();
      setFeedback(
        "Estoque padrão de bebidas aberto para hoje! Ajuste as quantidades abaixo conforme sua geladeira."
      );
    } finally {
      setOpeningDefaults(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource) return;
    const qty = Math.max(0, Math.floor(Number(newInitialQty) || 0));
    const [kind, id] = selectedSource.split(":");
    setAdding(true);
    setFeedback(null);
    try {
      if (kind === "drink") {
        const drink = menu.drinks.find((d) => d.id === id);
        if (!drink) return;
        await onUpsertStock({
          unit_id: unit?.id ?? null,
          drink_id: drink.id,
          dish_id: null,
          item_name: drink.name,
          category: "bebida",
          initial_qty: qty,
        });
      } else if (kind === "dish") {
        const dish = menu.dishes.find((d) => d.id === id);
        if (!dish) return;
        await onUpsertStock({
          unit_id: unit?.id ?? null,
          drink_id: null,
          dish_id: dish.id,
          item_name: dish.name,
          category: "outro",
          initial_qty: qty,
        });
      }
      setSelectedSource("");
      setNewInitialQty("20");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Estoque Diário — Identidade Mania do Sabor */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[#0f146d] bg-gradient-to-r from-[#0f146d] to-[#1a2296] p-5 text-white shadow-md">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#ff7a00] px-3 py-0.5 text-xs font-extrabold uppercase text-white">
            <CupSoda className="h-3.5 w-3.5" />
            Controle Diário • {todayFormatted}
          </div>
          <h2 className="font-display mt-2 text-2xl sm:text-3xl font-black tracking-wide text-white">
            Estoque Diário de Bebidas &amp; Pratos
          </h2>
          <p className="mt-1 text-xs text-blue-100">
            Defina a quantidade do dia e cada comanda gerada debita
            automaticamente do saldo. Se uma comanda for cancelada, o item volta
            para o estoque.
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={handleOpenDefaults}
            disabled={openingDefaults}
            className="inline-flex items-center gap-2 rounded-xl bg-[#ff7a00] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#ea580c] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {openingDefaults
              ? "Abrindo estoque..."
              : "Abrir Estoque Padrão de Bebidas"}
          </button>
        ) : (
          <div className="rounded-xl border border-blue-300/40 bg-white/10 px-4 py-2.5 text-xs font-bold text-blue-100">
            Visualização do Estoque • Somente Administradores podem alterar
          </div>
        )}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {/* Cards de Resumo */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-stone-500">
            Itens Controlados Hoje
          </div>
          <div className="font-display mt-1 text-3xl font-black text-[#0f146d]">
            {stats.totalItems}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-stone-500">
            Saldo Disponível Total
          </div>
          <div className="font-display mt-1 text-3xl font-black text-emerald-600">
            {stats.totalRemaining}{" "}
            <span className="text-sm font-bold text-stone-500">un.</span>
          </div>
        </div>
        <div className="rounded-2xl border border-orange-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-stone-500">
            Saídas Hoje (Vendido)
          </div>
          <div className="font-display mt-1 text-3xl font-black text-[#ff7a00]">
            {stats.totalSold}{" "}
            <span className="text-sm font-bold text-stone-500">un.</span>
          </div>
        </div>
        <div className="rounded-2xl border border-red-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-bold uppercase text-stone-500">
            Estoque Baixo / Esgotado
          </div>
          <div className="font-display mt-1 text-3xl font-black text-red-600">
            {stats.lowOrEmpty}
          </div>
        </div>
      </div>

      {/* Adicionar item manual ao estoque de hoje (somente Admin) */}
      {isAdmin && (
        <form
          onSubmit={handleAddCustom}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
        >
        <div className="min-w-[220px] flex-1">
          <label className="block text-xs font-bold uppercase text-[#0f146d]">
            Adicionar Bebida ou Prato ao Estoque de Hoje
          </label>
          <select
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-semibold text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
          >
            <option value="">Selecione um item...</option>
            {addableOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="w-32">
          <label className="block text-xs font-bold uppercase text-[#0f146d]">
            Qtd Inicial
          </label>
          <input
            type="number"
            min={0}
            value={newInitialQty}
            onChange={(e) => setNewInitialQty(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-bold text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
          />
        </div>

        <button
          type="submit"
          disabled={!selectedSource || adding}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f146d] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1a2296] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {adding ? "Adicionando..." : "Adicionar ao Estoque"}
        </button>
      </form>
      )}

      {/* Lista de itens controlados */}
      {stockItems.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-stone-300 bg-white p-10 text-center">
          <PackageCheck className="mx-auto h-10 w-10 text-[#ff7a00]" />
          <h3 className="mt-3 text-base font-extrabold text-[#0f146d]">
            Nenhum item no estoque de hoje ainda
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
            {isAdmin
              ? (
                <>
                  Clique em <strong>Abrir Estoque Padrão de Bebidas</strong>{" "}
                  acima para carregar todas as bebidas ativas com 20 unidades
                  iniciais, ou adicione manualmente um item específico.
                </>
              )
              : "Aguarde um administrador abrir o estoque de bebidas do dia."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {stockItems.map((item) => {
            const isEmpty = item.remaining_qty <= 0;
            const isLow =
              !isEmpty && item.remaining_qty <= item.min_alert_qty;
            const pct =
              item.initial_qty > 0
                ? Math.min(
                    100,
                    Math.round((item.remaining_qty / item.initial_qty) * 100)
                  )
                : 0;
            const currentDraft =
              draftQty[item.id] ?? String(item.initial_qty);

            return (
              <div
                key={item.id}
                className={`rounded-2xl border-2 bg-white p-4 shadow-xs transition ${
                  isEmpty
                    ? "border-red-500 bg-red-50/40"
                    : isLow
                      ? "border-[#ff7a00] bg-orange-50/30"
                      : "border-stone-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          item.category === "bebida"
                            ? "bg-[#0f146d]/10 text-[#0f146d]"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {item.category === "bebida" ? "Bebida" : "Prato / Item"}
                      </span>
                      {isEmpty && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          <AlertTriangle className="h-3 w-3" />
                          Esgotado
                        </span>
                      )}
                      {isLow && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ff7a00] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          <AlertTriangle className="h-3 w-3" />
                          Baixo
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-base font-extrabold text-stone-900">
                      {item.item_name}
                    </h4>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteStock(item.id)}
                      title="Remover controle deste item hoje"
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Barra de progresso visual */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-stone-500">
                      Inicial: {item.initial_qty} • Vendido: {item.sold_qty}
                    </span>
                    <span
                      className={
                        isEmpty
                          ? "text-red-600"
                          : isLow
                            ? "text-[#ea580c]"
                            : "text-emerald-700"
                      }
                    >
                      Restam {item.remaining_qty} un.
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                    <div
                      className={`h-full transition-all ${
                        isEmpty
                          ? "bg-red-500"
                          : isLow
                            ? "bg-[#ff7a00]"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Controles rápidos de reposição / ajuste (somente Admin) */}
                {isAdmin && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={
                        busyId === item.id ||
                        item.initial_qty <= item.sold_qty
                      }
                      onClick={() => handleQuickAdjust(item, -1)}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                      title="Diminuir 1"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleQuickAdjust(item, 1)}
                      className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-extrabold text-stone-800 hover:bg-stone-100 disabled:opacity-40"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleQuickAdjust(item, 5)}
                      className="rounded-lg border border-[#0f146d]/20 bg-[#0f146d]/5 px-2.5 py-1.5 text-xs font-extrabold text-[#0f146d] hover:bg-[#0f146d]/10 disabled:opacity-40"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleQuickAdjust(item, 10)}
                      className="rounded-lg border border-[#ff7a00]/30 bg-orange-50 px-2.5 py-1.5 text-xs font-extrabold text-[#ea580c] hover:bg-orange-100 disabled:opacity-40"
                    >
                      +10
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={item.sold_qty}
                      value={currentDraft}
                      onChange={(e) =>
                        setDraftQty((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="w-20 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-center text-xs font-bold text-stone-900 outline-none focus:border-[#ff7a00]"
                    />
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleSaveDraft(item)}
                      className="rounded-lg bg-[#0f146d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1a2296] disabled:opacity-50"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
