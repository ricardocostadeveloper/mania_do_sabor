import { NextResponse } from "next/server";
import { sanitizeText } from "@/lib/security";
import {
  forbiddenResponse,
  getServerSession,
  unauthorizedResponse,
} from "@/lib/serverAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type MenuEntity = "dishes" | "meats" | "garnishes" | "drinks";

function isMenuEntity(val: unknown): val is MenuEntity {
  return (
    val === "dishes" ||
    val === "meats" ||
    val === "garnishes" ||
    val === "drinks"
  );
}

const VALID_CATEGORIES = new Set([
  "espeto",
  "promocao",
  "novidade",
  "bebida",
  "sobremesa",
]);

export async function GET() {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const [dishRes, meatRes, garnRes, drinkRes] = await Promise.all([
    supabaseAdmin.from("dishes").select("*").order("dish_number"),
    supabaseAdmin.from("meats").select("*").order("sort_order"),
    supabaseAdmin.from("garnishes").select("*").order("sort_order"),
    supabaseAdmin.from("drinks").select("*").order("sort_order"),
  ]);

  if (dishRes.error || meatRes.error || garnRes.error || drinkRes.error) {
    return NextResponse.json(
      { error: "Erro ao carregar cardápio." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    dishes: dishRes.data ?? [],
    meats: meatRes.data ?? [],
    garnishes: garnRes.data ?? [],
    drinks: drinkRes.data ?? [],
  });
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const body = (await req.json()) as {
    entity?: unknown;
    payload?: Record<string, unknown>;
  };

  if (!isMenuEntity(body.entity) || !body.payload) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  if (body.entity === "dishes") {
    const name = sanitizeText(body.payload.name, 80);
    const price = Number(body.payload.price);
    const dishNumber = Number(body.payload.dish_number) || 99;
    const category =
      typeof body.payload.category === "string" &&
      VALID_CATEGORIES.has(body.payload.category)
        ? body.payload.category
        : "espeto";
    const priceCompletoRaw = body.payload.price_completo;
    const priceCompleto =
      priceCompletoRaw !== null &&
      priceCompletoRaw !== undefined &&
      priceCompletoRaw !== ""
        ? Number(priceCompletoRaw)
        : null;

    if (!name || !Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: "Item inválido." }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("dishes")
      .insert({
        dish_number: dishNumber,
        name,
        category,
        description: sanitizeText(body.payload.description, 160),
        price: Number(price.toFixed(2)),
        price_completo:
          priceCompleto !== null &&
          Number.isFinite(priceCompleto) &&
          priceCompleto >= 0
            ? Number(priceCompleto.toFixed(2))
            : null,
        meat_ids: Array.isArray(body.payload.meat_ids)
          ? body.payload.meat_ids
          : [],
        garnish_ids: Array.isArray(body.payload.garnish_ids)
          ? body.payload.garnish_ids
          : [],
        simples_garnish_ids: Array.isArray(body.payload.simples_garnish_ids)
          ? body.payload.simples_garnish_ids
          : [],
        included_drink_id:
          typeof body.payload.included_drink_id === "string" &&
          body.payload.included_drink_id
            ? body.payload.included_drink_id
            : null,
        image_url:
          typeof body.payload.image_url === "string"
            ? body.payload.image_url.trim()
            : "",
        sort_order: dishNumber,
        active: true,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ item: data }, { status: 201 });
  }

  if (body.entity === "meats") {
    const name = sanitizeText(body.payload.name, 60);
    if (!name) {
      return NextResponse.json({ error: "Nome inválido." }, { status: 400 });
    }
    const { data: existing } = await supabaseAdmin
      .from("meats")
      .select("id")
      .ilike("name", name)
      .maybeSingle();
    if (existing) {
      return NextResponse.json(
        { error: "Essa carne já está cadastrada." },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("meats")
      .insert({ name, sort_order: 99, active: true })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ item: data }, { status: 201 });
  }

  if (body.entity === "garnishes") {
    const name = sanitizeText(body.payload.name, 60);
    const extraPrice = Number(body.payload.extra_price ?? 0);
    if (!name || !Number.isFinite(extraPrice) || extraPrice < 0) {
      return NextResponse.json(
        { error: "Guarnição inválida." },
        { status: 400 }
      );
    }
    const { data: existing } = await supabaseAdmin
      .from("garnishes")
      .select("id")
      .ilike("name", name)
      .maybeSingle();
    if (existing) {
      return NextResponse.json(
        { error: "Essa guarnição já está cadastrada." },
        { status: 409 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("garnishes")
      .insert({
        name,
        extra_price: Number(extraPrice.toFixed(2)),
        sort_order: 99,
        active: true,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ item: data }, { status: 201 });
  }

  // drinks
  const name = sanitizeText(body.payload.name, 60);
  const price = Number(body.payload.price ?? 0);
  if (!name || !Number.isFinite(price) || price < 0) {
    return NextResponse.json({ error: "Bebida inválida." }, { status: 400 });
  }
  const { data: existing } = await supabaseAdmin
    .from("drinks")
    .select("id")
    .ilike("name", name)
    .maybeSingle();
  if (existing) {
    return NextResponse.json(
      { error: "Essa bebida já está cadastrada." },
      { status: 409 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("drinks")
    .insert({
      name,
      price: Number(price.toFixed(2)),
      sort_order: 99,
      active: true,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const body = (await req.json()) as {
    entity?: unknown;
    id?: string;
    patch?: Record<string, unknown>;
  };

  if (!isMenuEntity(body.entity) || !body.id || !body.patch) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const safePatch: Record<string, unknown> = {};
  if (typeof body.patch.name === "string") {
    safePatch.name = sanitizeText(body.patch.name, 80);
  }
  if (typeof body.patch.description === "string") {
    safePatch.description = sanitizeText(body.patch.description, 160);
  }
  if (typeof body.patch.image_url === "string") {
    safePatch.image_url = body.patch.image_url.trim();
  }
  if (typeof body.patch.active === "boolean") {
    safePatch.active = body.patch.active;
  }
  if (typeof body.patch.price === "number" && body.patch.price >= 0) {
    safePatch.price = Number(body.patch.price.toFixed(2));
  }
  if (body.patch.price_completo === null) {
    safePatch.price_completo = null;
  } else if (
    typeof body.patch.price_completo === "number" &&
    body.patch.price_completo >= 0
  ) {
    safePatch.price_completo = Number(body.patch.price_completo.toFixed(2));
  }
  if (typeof body.patch.extra_price === "number" && body.patch.extra_price >= 0) {
    safePatch.extra_price = Number(body.patch.extra_price.toFixed(2));
  }
  if (typeof body.patch.dish_number === "number" && body.patch.dish_number > 0) {
    safePatch.dish_number = Math.floor(body.patch.dish_number);
  }
  if (
    typeof body.patch.category === "string" &&
    VALID_CATEGORIES.has(body.patch.category)
  ) {
    safePatch.category = body.patch.category;
  }
  if (Array.isArray(body.patch.meat_ids)) {
    safePatch.meat_ids = body.patch.meat_ids;
  }
  if (Array.isArray(body.patch.garnish_ids)) {
    safePatch.garnish_ids = body.patch.garnish_ids;
  }
  if (Array.isArray(body.patch.simples_garnish_ids)) {
    safePatch.simples_garnish_ids = body.patch.simples_garnish_ids;
  }
  if (
    body.patch.included_drink_id === null ||
    typeof body.patch.included_drink_id === "string"
  ) {
    safePatch.included_drink_id = body.patch.included_drink_id || null;
  }

  const { error } = await supabaseAdmin
    .from(body.entity)
    .update(safePatch)
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const session = await getServerSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const entity = searchParams.get("entity");
  const id = searchParams.get("id");

  if (!isMenuEntity(entity) || !id) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from(entity).delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
