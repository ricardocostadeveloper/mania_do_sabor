import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  checkRateLimit,
  hashPin,
  resetRateLimit,
  sanitizeText,
  signSessionToken,
  verifyPin,
} from "@/lib/security";
import {
  isServerSupabaseConfigured,
  supabaseAdmin,
} from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      username?: string;
      pin_code?: string;
    };
    const username = sanitizeText(body.username, 50).toLowerCase();
    const pinCode = sanitizeText(body.pin_code, 50);

    if (!username || !pinCode) {
      return NextResponse.json(
        { error: "Informe usuário e PIN/senha." },
        { status: 400 }
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const rateKey = `login:${ip}:${username}`;
    const limit = checkRateLimit(rateKey, 10, 5 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Muitas tentativas. Aguarde ${limit.retryAfterSec}s e tente novamente.`,
        },
        { status: 429 }
      );
    }

    if (!isServerSupabaseConfigured || !supabaseAdmin) {
      return NextResponse.json(
        { error: "Supabase não configurado no servidor." },
        { status: 503 }
      );
    }

    const { data: user, error } = await supabaseAdmin
      .from("app_users")
      .select("*")
      .ilike("username", username)
      .eq("active", true)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: `Erro ao consultar usuário no banco: ${error.message}` },
        { status: 500 }
      );
    }

    if (!user || !verifyPin(pinCode, String(user.pin_code))) {
      return NextResponse.json(
        { error: "Usuário ou PIN inválido." },
        { status: 401 }
      );
    }

    // Se o PIN ainda estava em texto plano (seed inicial), atualiza para scrypt hash
    if (!String(user.pin_code).startsWith("scrypt$")) {
      await supabaseAdmin
        .from("app_users")
        .update({ pin_code: hashPin(pinCode) })
        .eq("id", user.id);
    }

    resetRateLimit(rateKey);

    const token = signSessionToken({
      userId: String(user.id),
      name: String(user.name),
      username: String(user.username),
      role: user.role === "admin" ? "admin" : "operador",
      unitId: user.unit_id ? String(user.unit_id) : null,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        pin_code: "••••",
        role: user.role,
        unit_id: user.unit_id,
        active: user.active,
        created_at: user.created_at,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Requisição inválida." },
      { status: 400 }
    );
  }
}
