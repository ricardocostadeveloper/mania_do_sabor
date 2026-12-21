"use client";

import { useState } from "react";
import {
  Check,
  CupSoda,
  Flame,
  Plus,
  Trash2,
  Upload,
  UtensilsCrossed,
} from "lucide-react";
import { ProductImage } from "@/components/ProductImage";
import { formatDishNumber } from "@/lib/format";
import { uploadMenuImage } from "@/lib/imageUpload";
import type {
  Dish,
  DishCategory,
  Drink,
  Garnish,
  Meat,
  MenuData,
} from "@/types/pos";

interface MenuViewProps {
  menu: MenuData;
  onCreateDish: (input: {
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
  }) => Promise<void>;
  onUpdateDish: (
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
  ) => Promise<void>;
  onDeleteDish: (dishId: string) => Promise<void>;
  onCreateMeat: (name: string) => Promise<void>;
  onUpdateMeat: (
    meatId: string,
    patch: Partial<Pick<Meat, "name" | "active">>
  ) => Promise<void>;
  onDeleteMeat: (meatId: string) => Promise<void>;
  onCreateGarnish: (name: string, extraPrice: number) => Promise<void>;
  onUpdateGarnish: (
    garnishId: string,
    patch: Partial<Pick<Garnish, "name" | "extra_price" | "active">>
  ) => Promise<void>;
  onDeleteGarnish: (garnishId: string) => Promise<void>;
  onCreateDrink: (name: string, price: number) => Promise<void>;
  onUpdateDrink: (
    drinkId: string,
    patch: Partial<Pick<Drink, "name" | "price" | "active">>
  ) => Promise<void>;
  onDeleteDrink: (drinkId: string) => Promise<void>;
}

interface DishDraft {
  dish_number: string;
  name: string;
  category: DishCategory;
  description: string;
  price: string;
  price_completo: string;
  meat_ids: string[];
  garnish_ids: string[];
  included_drink_id: string;
  image_url: string;
}

export function MenuView({
  menu,
  onCreateDish,
  onUpdateDish,
  onDeleteDish,
  onCreateMeat,
  onUpdateMeat,
  onDeleteMeat,
  onCreateGarnish,
  onUpdateGarnish,
  onDeleteGarnish,
  onCreateDrink,
  onUpdateDrink,
  onDeleteDrink,
}: MenuViewProps) {
  const [dishDrafts, setDishDrafts] = useState<Record<string, DishDraft>>({});
  const [savedDishId, setSavedDishId] = useState<string | null>(null);
  const [uploadingDishId, setUploadingDishId] = useState<string | null>(null);
  const [addingDish, setAddingDish] = useState(false);

  // Novo Prato / Combo
  const nextNumber =
    menu.dishes.reduce((max, d) => Math.max(max, d.dish_number), 0) + 1;
  const [newDishNumber, setNewDishNumber] = useState(String(nextNumber));
  const [newDishName, setNewDishName] = useState("");
  const [newDishCategory, setNewDishCategory] =
    useState<DishCategory>("prato");
  const [newDishDesc, setNewDishDesc] = useState("");
  const [newDishPrice, setNewDishPrice] = useState("");
  const [newDishPriceCompleto, setNewDishPriceCompleto] = useState("");
  const [newDishMeatIds, setNewDishMeatIds] = useState<string[]>([]);
  const [newDishGarnishIds, setNewDishGarnishIds] = useState<string[]>(() =>
    menu.garnishes.filter((g) => g.active).map((g) => g.id)
  );
  const [newDishDrinkId, setNewDishDrinkId] = useState("");
  const [newDishImage, setNewDishImage] = useState("");
  const [uploadingNew, setUploadingNew] = useState(false);

  // Carnes
  const [meatDrafts, setMeatDrafts] = useState<Record<string, string>>({});
  const [newMeatName, setNewMeatName] = useState("");
  const [addingMeat, setAddingMeat] = useState(false);

  // Guarnições
  const [garnishDrafts, setGarnishDrafts] = useState<
    Record<string, { name: string; extra_price: string }>
  >({});
  const [newGarnishName, setNewGarnishName] = useState("");
  const [newGarnishExtra, setNewGarnishExtra] = useState("0,00");
  const [addingGarnish, setAddingGarnish] = useState(false);

  // Bebidas
  const [drinkDrafts, setDrinkDrafts] = useState<
    Record<string, { name: string; price: string }>
  >({});
  const [newDrinkName, setNewDrinkName] = useState("");
  const [newDrinkPrice, setNewDrinkPrice] = useState("");
  const [addingDrink, setAddingDrink] = useState(false);

  const [menuError, setMenuError] = useState<string | null>(null);

  const getDishDraft = (d: Dish): DishDraft =>
    dishDrafts[d.id] ?? {
      dish_number: String(d.dish_number),
      name: d.name,
      category: d.category,
      description: d.description,
      price: d.price.toFixed(2).replace(".", ","),
      price_completo:
        d.price_completo !== null
          ? d.price_completo.toFixed(2).replace(".", ",")
          : "",
      meat_ids: d.meat_ids,
      garnish_ids: d.garnish_ids,
      included_drink_id: d.included_drink_id ?? "",
      image_url: d.image_url,
    };

  const toggleIdInList = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleSaveDish = async (dish: Dish) => {
    const draft = getDishDraft(dish);
    const price = Number(draft.price.replace(",", "."));
    const priceCompletoRaw = draft.price_completo.trim();
    const priceCompleto =
      priceCompletoRaw !== ""
        ? Number(priceCompletoRaw.replace(",", "."))
        : null;
    const dishNumber = Number(draft.dish_number) || dish.dish_number;
    if (!draft.name.trim() || Number.isNaN(price) || price < 0) return;

    await onUpdateDish(dish.id, {
      dish_number: dishNumber,
      name: draft.name.trim(),
      category: draft.category,
      description: draft.description.trim(),
      price,
      price_completo:
        priceCompleto !== null && !Number.isNaN(priceCompleto)
          ? priceCompleto
          : null,
      meat_ids: draft.meat_ids,
      garnish_ids: draft.garnish_ids,
      included_drink_id: draft.included_drink_id || null,
      image_url: draft.image_url.trim(),
    });
    setSavedDishId(dish.id);
    setTimeout(() => setSavedDishId(null), 1800);
  };

  const handleUploadDishPhoto = async (
    dish: Dish,
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingDishId(dish.id);
    try {
      const imageUrl = await uploadMenuImage(file);
      const draft = getDishDraft(dish);
      setDishDrafts((prev) => ({
        ...prev,
        [dish.id]: { ...draft, image_url: imageUrl },
      }));
      await onUpdateDish(dish.id, { image_url: imageUrl });
      setSavedDishId(dish.id);
      setTimeout(() => setSavedDishId(null), 1800);
    } finally {
      setUploadingDishId(null);
    }
  };

  const handleUploadNewPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploadingNew(true);
    try {
      const imageUrl = await uploadMenuImage(file);
      setNewDishImage(imageUrl);
    } finally {
      setUploadingNew(false);
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingDish) return;
    setMenuError(null);
    const price = Number(newDishPrice.replace(",", "."));
    const priceCompletoRaw = newDishPriceCompleto.trim();
    const priceCompleto =
      priceCompletoRaw !== ""
        ? Number(priceCompletoRaw.replace(",", "."))
        : null;
    const num = Number(newDishNumber) || nextNumber;
    if (!newDishName.trim() || Number.isNaN(price) || price < 0) {
      setMenuError("Informe o nome e o preço válido do item.");
      return;
    }

    setAddingDish(true);
    try {
      const farofa = menu.garnishes.find((g) =>
        g.name.toLowerCase().includes("farofa")
      );
      await onCreateDish({
        dish_number: num,
        name: newDishName.trim(),
        category: newDishCategory,
        description: newDishDesc.trim() || "Cardápio Mania do Sabor",
        price,
        price_completo:
          priceCompleto !== null && !Number.isNaN(priceCompleto)
            ? priceCompleto
            : null,
        meat_ids: newDishMeatIds,
        garnish_ids: newDishGarnishIds,
        simples_garnish_ids: farofa ? [farofa.id] : [],
        included_drink_id: newDishDrinkId || null,
        image_url: newDishImage,
      });
      setNewDishNumber(String(num + 1));
      setNewDishName("");
      setNewDishDesc("");
      setNewDishPrice("");
      setNewDishPriceCompleto("");
      setNewDishMeatIds([]);
      setNewDishDrinkId("");
      setNewDishImage("");
    } catch (err) {
      setMenuError(
        err instanceof Error ? err.message : "Erro ao adicionar prato."
      );
    } finally {
      setAddingDish(false);
    }
  };

  const handleAddMeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingMeat) return;
    setMenuError(null);
    const clean = newMeatName.trim();
    if (!clean) return;

    setAddingMeat(true);
    try {
      await onCreateMeat(clean);
      setNewMeatName("");
    } catch (err) {
      setMenuError(
        err instanceof Error ? err.message : "Erro ao adicionar carne."
      );
    } finally {
      setAddingMeat(false);
    }
  };

  const handleAddGarnish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingGarnish) return;
    setMenuError(null);
    const clean = newGarnishName.trim();
    if (!clean) return;
    const extra = Number(newGarnishExtra.replace(",", ".")) || 0;

    setAddingGarnish(true);
    try {
      await onCreateGarnish(clean, Math.max(0, extra));
      setNewGarnishName("");
      setNewGarnishExtra("0,00");
    } catch (err) {
      setMenuError(
        err instanceof Error ? err.message : "Erro ao adicionar guarnição."
      );
    } finally {
      setAddingGarnish(false);
    }
  };

  const handleAddDrink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingDrink) return;
    setMenuError(null);
    const clean = newDrinkName.trim();
    const price = Number(newDrinkPrice.replace(",", ".")) || 0;
    if (!clean) return;

    setAddingDrink(true);
    try {
      await onCreateDrink(clean, Math.max(0, price));
      setNewDrinkName("");
      setNewDrinkPrice("");
    } catch (err) {
      setMenuError(
        err instanceof Error ? err.message : "Erro ao adicionar bebida."
      );
    } finally {
      setAddingDrink(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-3 rounded-2xl border border-[#ff7a00]/30 bg-stone-900 p-4 text-sm text-white">
        <Flame className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
        <div>
          <div className="font-bold text-amber-400">
            Controle Interno do Cardápio — Carnes, Guarnições, Bebidas e Pratos
          </div>
          <p className="mt-0.5 text-xs text-stone-300">
            Cadastre primeiro suas <strong>Carnes</strong>,{" "}
            <strong>Guarnições</strong> e <strong>Bebidas</strong>. Depois,
            combine tudo para montar os <strong>Pratos Fixos e Combos</strong>{" "}
            numerados do atendimento.
          </p>
        </div>
      </div>

      {menuError && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-800">
          {menuError}
        </div>
      )}

      {/* 1. Cadastros Base: Carnes, Guarnições e Bebidas */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Carnes */}
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-red-600" />
            <h3 className="text-sm font-extrabold text-stone-900">
              1. Carnes Cadastradas
            </h3>
          </div>

          <div className="mt-3 space-y-2">
            {menu.meats.map((meat) => {
              const nameVal = meatDrafts[meat.id] ?? meat.name;
              return (
                <div
                  key={meat.id}
                  className="flex items-center gap-1.5 rounded-xl bg-stone-50 p-2"
                >
                  <input
                    type="text"
                    value={nameVal}
                    onChange={(e) =>
                      setMeatDrafts((prev) => ({
                        ...prev,
                        [meat.id]: e.target.value,
                      }))
                    }
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#ff7a00]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMeat(meat.id, { name: nameVal.trim() })
                    }
                    className="rounded-lg bg-[#ff7a00] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMeat(meat.id, { active: !meat.active })
                    }
                    className={`rounded-lg px-2 py-1.5 text-xs font-bold ${
                      meat.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {meat.active ? "Ativo" : "Off"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMeat(meat.id)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir carne"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddMeat} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newMeatName}
              onChange={(e) => setNewMeatName(e.target.value)}
              placeholder="Nova carne (ex: Cupim)..."
              className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
            />
            <button
              type="submit"
              disabled={addingMeat}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0f146d] px-3 py-2 text-xs font-bold text-white hover:bg-[#1a2296] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>
        </section>

        {/* Guarnições */}
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="h-4 w-4 text-[#ff7a00]" />
            <h3 className="text-sm font-extrabold text-stone-900">
              2. Guarnições Cadastradas
            </h3>
          </div>

          <div className="mt-3 space-y-2">
            {menu.garnishes.map((garnish) => {
              const draft = garnishDrafts[garnish.id] ?? {
                name: garnish.name,
                extra_price: garnish.extra_price.toFixed(2).replace(".", ","),
              };
              return (
                <div
                  key={garnish.id}
                  className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-50 p-2"
                >
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setGarnishDrafts((prev) => ({
                        ...prev,
                        [garnish.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    className="min-w-[100px] flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#ff7a00]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGarnish(garnish.id, {
                        name: draft.name.trim(),
                        extra_price:
                          Number(draft.extra_price.replace(",", ".")) || 0,
                      })
                    }
                    className="rounded-lg bg-[#ff7a00] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateGarnish(garnish.id, { active: !garnish.active })
                    }
                    className={`rounded-lg px-2 py-1.5 text-xs font-bold ${
                      garnish.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {garnish.active ? "Ativo" : "Off"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGarnish(garnish.id)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir guarnição"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddGarnish} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newGarnishName}
              onChange={(e) => setNewGarnishName(e.target.value)}
              placeholder="Nova guarnição (ex: Batata frita)..."
              className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
            />
            <button
              type="submit"
              disabled={addingGarnish}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0f146d] px-3 py-2 text-xs font-bold text-white hover:bg-[#1a2296] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>
        </section>

        {/* Bebidas (Combos e Extras) */}
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <CupSoda className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-extrabold text-stone-900">
              3. Bebidas (Combos & Extras)
            </h3>
          </div>

          <div className="mt-3 space-y-2">
            {menu.drinks.map((drink) => {
              const draft = drinkDrafts[drink.id] ?? {
                name: drink.name,
                price: drink.price.toFixed(2).replace(".", ","),
              };
              return (
                <div
                  key={drink.id}
                  className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-50 p-2"
                >
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setDrinkDrafts((prev) => ({
                        ...prev,
                        [drink.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    className="min-w-[100px] flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#ff7a00]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draft.price}
                    onChange={(e) =>
                      setDrinkDrafts((prev) => ({
                        ...prev,
                        [drink.id]: { ...draft, price: e.target.value },
                      }))
                    }
                    title="Preço avulso (R$)"
                    className="w-16 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs font-bold outline-none focus:border-[#ff7a00]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDrink(drink.id, {
                        name: draft.name.trim(),
                        price: Number(draft.price.replace(",", ".")) || 0,
                      })
                    }
                    className="rounded-lg bg-[#ff7a00] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDrink(drink.id)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir bebida"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddDrink} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newDrinkName}
              onChange={(e) => setNewDrinkName(e.target.value)}
              placeholder="Ex: Suco 500ml..."
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
            />
            <input
              type="text"
              inputMode="decimal"
              value={newDrinkPrice}
              onChange={(e) => setNewDrinkPrice(e.target.value)}
              placeholder="R$"
              className="w-16 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
            />
            <button
              type="submit"
              disabled={addingDrink}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0f146d] px-3 py-2 text-xs font-bold text-white hover:bg-[#1a2296] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>
        </section>
      </div>

      {/* 2. Pratos Fixos & Combos */}
      <section className="space-y-4">
        <h2 className="text-base font-extrabold text-stone-900">
          4. Pratos Fixos & Combos (Combar Carnes + Guarnições + Bebida)
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          {menu.dishes.map((dish) => {
            const draft = getDishDraft(dish);
            const isUploading = uploadingDishId === dish.id;

            return (
              <div
                key={dish.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    {draft.image_url ? (
                      <ProductImage
                        src={draft.image_url}
                        alt={draft.name}
                        label={formatDishNumber(Number(draft.dish_number))}
                        className="h-20 w-20 shrink-0"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border border-amber-300 bg-stone-900 font-black text-amber-400">
                        <span className="text-lg leading-none">
                          {formatDishNumber(Number(draft.dish_number))}
                        </span>
                        <span className="mt-1 text-[9px] uppercase">
                          {draft.category}
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-3">
                          <label className="block text-[10px] font-bold text-stone-400 uppercase">
                            Nº Prato
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={draft.dish_number}
                            onChange={(e) =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: {
                                  ...draft,
                                  dish_number: e.target.value,
                                },
                              }))
                            }
                            className="mt-0.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-sm font-bold text-stone-900 outline-none focus:border-[#ff7a00]"
                          />
                        </div>
                        <div className="col-span-5">
                          <label className="block text-[10px] font-bold text-stone-400 uppercase">
                            Tipo
                          </label>
                          <select
                            value={draft.category}
                            onChange={(e) =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: {
                                  ...draft,
                                  category: e.target.value as DishCategory,
                                },
                              }))
                            }
                            className="mt-0.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-sm font-bold text-stone-900 outline-none focus:border-[#ff7a00]"
                          >
                            <option value="prato">Prato</option>
                            <option value="promocao">Carne na Pedra / Promoção</option>
                            <option value="novidade">MS Burguer / Sanduíche</option>
                            <option value="bebida">Bebida</option>
                            <option value="sobremesa">Sobremesa</option>
                          </select>
                        </div>
                        <div className="col-span-4">
                          <label className="block text-[10px] font-bold text-stone-400 uppercase">
                            Simples / Único
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draft.price}
                            onChange={(e) =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: { ...draft, price: e.target.value },
                              }))
                            }
                            className="mt-0.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-sm font-bold text-[#ea580c] outline-none focus:border-[#ff7a00]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-8">
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: { ...draft, name: e.target.value },
                              }))
                            }
                            placeholder="Nome do item"
                            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-sm font-bold text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
                          />
                        </div>
                        <div className="col-span-4">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draft.price_completo}
                            onChange={(e) =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: {
                                  ...draft,
                                  price_completo: e.target.value,
                                },
                              }))
                            }
                            placeholder="Completo R$"
                            title="Preço Completo (deixe vazio se for preço único)"
                            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-sm font-bold text-stone-700 outline-none focus:border-[#ff7a00]"
                          />
                        </div>
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ff7a00]/30 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100">
                        <Upload className="h-3.5 w-3.5" />
                        {isUploading ? "Enviando..." : "Foto do prato"}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            void handleUploadDishPhoto(dish, file);
                            e.target.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Carnes do prato */}
                  <div>
                    <div className="text-[10px] font-bold text-stone-500 uppercase">
                      Carnes do Prato
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {menu.meats.map((meat) => {
                        const selected = draft.meat_ids.includes(meat.id);
                        return (
                          <button
                            key={meat.id}
                            type="button"
                            onClick={() =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: {
                                  ...draft,
                                  meat_ids: toggleIdInList(
                                    draft.meat_ids,
                                    meat.id
                                  ),
                                },
                              }))
                            }
                            className={`rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                              selected
                                ? "border-red-600 bg-red-600 text-white"
                                : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                            }`}
                          >
                            {meat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Guarnições padrão do prato */}
                  <div>
                    <div className="text-[10px] font-bold text-stone-500 uppercase">
                      Guarnições Inclusas (já vêm marcadas no pedido)
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {menu.garnishes.map((garnish) => {
                        const selected = draft.garnish_ids.includes(garnish.id);
                        return (
                          <button
                            key={garnish.id}
                            type="button"
                            onClick={() =>
                              setDishDrafts((prev) => ({
                                ...prev,
                                [dish.id]: {
                                  ...draft,
                                  garnish_ids: toggleIdInList(
                                    draft.garnish_ids,
                                    garnish.id
                                  ),
                                },
                              }))
                            }
                            className={`rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                              selected
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                            }`}
                          >
                            {garnish.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bebida inclusa (para combos) */}
                  <div>
                    <label className="block text-[10px] font-bold text-stone-500 uppercase">
                      Bebida Inclusa (Combo)
                    </label>
                    <select
                      value={draft.included_drink_id}
                      onChange={(e) =>
                        setDishDrafts((prev) => ({
                          ...prev,
                          [dish.id]: {
                            ...draft,
                            included_drink_id: e.target.value,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:border-[#ff7a00]"
                    >
                      <option value="">Sem bebida inclusa</option>
                      {menu.drinks.map((dr) => (
                        <option key={dr.id} value={dr.id}>
                          {dr.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDish(dish.id, { active: !dish.active })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      dish.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {dish.active ? "Ativo" : "Pausado"}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDeleteDish(dish.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      title="Remover prato"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveDish(dish)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#ff7a00] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                    >
                      {savedDishId === dish.id ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Salvo
                        </>
                      ) : (
                        "Salvar"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Formulário: Criar Novo Prato ou Combo */}
        <form
          onSubmit={handleAddDish}
          className="space-y-4 rounded-2xl border border-dashed border-amber-300 bg-white p-4"
        >
          <div className="text-sm font-extrabold text-stone-900">
            + Montar Novo Prato Fixo ou Combo
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-stone-600">
                Nº Prato
              </label>
              <input
                type="number"
                min={1}
                value={newDishNumber}
                onChange={(e) => setNewDishNumber(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-stone-600">
                Categoria
              </label>
              <select
                value={newDishCategory}
                onChange={(e) =>
                  setNewDishCategory(e.target.value as DishCategory)
                }
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              >
                <option value="prato">Prato</option>
                <option value="promocao">Carne na Pedra / Promoção</option>
                <option value="novidade">MS Burguer / Sanduíche</option>
                <option value="bebida">Bebida</option>
                <option value="sobremesa">Sobremesa</option>
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-stone-600">
                Nome do Item *
              </label>
              <input
                type="text"
                value={newDishName}
                onChange={(e) => setNewDishName(e.target.value)}
                placeholder="Ex: Filé à Parmegiana"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-stone-600">
                Simples / Único *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={newDishPrice}
                onChange={(e) => setNewDishPrice(e.target.value)}
                placeholder="15,00"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-stone-600">
                Completo (opc.)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={newDishPriceCompleto}
                onChange={(e) => setNewDishPriceCompleto(e.target.value)}
                placeholder="25,00"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-stone-600">
                Bebida Inclusa (Promo/Combo)
              </label>
              <select
                value={newDishDrinkId}
                onChange={(e) => setNewDishDrinkId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              >
                <option value="">Nenhuma</option>
                {menu.drinks.map((dr) => (
                  <option key={dr.id} value={dr.id}>
                    {dr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="text-[11px] font-bold text-stone-600">
                Selecione as Carnes deste Prato:
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {menu.meats.map((meat) => {
                  const selected = newDishMeatIds.includes(meat.id);
                  return (
                    <button
                      key={meat.id}
                      type="button"
                      onClick={() =>
                        setNewDishMeatIds((prev) =>
                          toggleIdInList(prev, meat.id)
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        selected
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-stone-200 bg-stone-50 text-stone-700"
                      }`}
                    >
                      {meat.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-stone-600">
                Selecione as Guarnições Inclusas:
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {menu.garnishes.map((garnish) => {
                  const selected = newDishGarnishIds.includes(garnish.id);
                  return (
                    <button
                      key={garnish.id}
                      type="button"
                      onClick={() =>
                        setNewDishGarnishIds((prev) =>
                          toggleIdInList(prev, garnish.id)
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        selected
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-stone-200 bg-stone-50 text-stone-700"
                      }`}
                    >
                      {garnish.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <input
                type="text"
                value={newDishDesc}
                onChange={(e) => setNewDishDesc(e.target.value)}
                placeholder="Descrição opcional (ex: Serve bem 2 pessoas)"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#ff7a00]/30 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
                <Upload className="h-4 w-4" />
                {uploadingNew
                  ? "Enviando..."
                  : newDishImage
                    ? "Foto OK"
                    : "Foto"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingNew}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    void handleUploadNewPhoto(file);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
              </label>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={addingDish}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0f146d] px-3 py-2 text-sm font-bold text-amber-400 hover:bg-[#1a2296] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {addingDish ? "Salvando..." : "Criar Prato / Combo"}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
