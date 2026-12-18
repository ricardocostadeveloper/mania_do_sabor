import crypto from "node:crypto";
import type { PaymentMethod, UserRole } from "@/types/pos";

const SESSION_COOKIE_NAME = "gsf_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  // Fallback determinístico apenas para desenvolvimento local sem .env
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 32) ??
    "dev-local-secret-change-in-vercel-env"
  );
}

// ============================================================================
// Hashing de PIN / Senha com scrypt + salt aleatório
// ============================================================================
export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  if (!pin || !stored) return false;

  // Suporte a hash scrypt$salt$hash
  if (stored.startsWith("scrypt$")) {
    const parts = stored.split("$");
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    const expected = Buffer.from(hexHash, "hex");
    const actual = crypto.scryptSync(pin, salt, 32);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  }

  // Retrocompatibilidade segura com PIN inicial em texto plano (ex: '1234' do seed)
  const a = Buffer.from(pin, "utf8");
  const b = Buffer.from(stored, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ============================================================================
// Token de Sessão Assinado (HMAC-SHA256) para Cookie HttpOnly
// ============================================================================
export interface SessionPayload {
  userId: string;
  name: string;
  username: string;
  role: UserRole;
  unitId: string | null;
  exp: number;
}

export function signSessionToken(
  payload: Omit<SessionPayload, "exp">,
  ttlSeconds = SESSION_TTL_SECONDS
): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export { SESSION_COOKIE_NAME, SESSION_TTL_SECONDS };

// ============================================================================
// Rate Limiter em memória (proteção contra força bruta no Login)
// ============================================================================
interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

export function checkRateLimit(
  key: string,
  maxAttempts = 10,
  windowMs = 5 * 60 * 1000,
  now = Date.now()
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: maxAttempts - 1,
      retryAfterSec: 0,
    };
  }

  if (existing.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: maxAttempts - existing.count,
    retryAfterSec: 0,
  };
}

export function resetRateLimit(key: string): void {
  rateBuckets.delete(key);
}

// ============================================================================
// Validação e Sanitização de Entradas
// ============================================================================
const VALID_PAYMENTS: PaymentMethod[] = [
  "pix",
  "dinheiro",
  "cartao_credito",
  "cartao_debito",
];

export function sanitizeText(input: unknown, maxLen = 120): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function isValidPaymentMethod(val: unknown): val is PaymentMethod {
  return typeof val === "string" && VALID_PAYMENTS.includes(val as PaymentMethod);
}

export function calculateOrderItemTotals(
  productPrice: number,
  toppingsExtraPrices: number[],
  quantity: number
): { unitPrice: number; subtotal: number } {
  if (productPrice < 0 || !Number.isFinite(productPrice)) {
    throw new Error("Preço de produto inválido.");
  }
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100) {
    throw new Error("Quantidade inválida.");
  }
  const extras = toppingsExtraPrices.reduce((sum, p) => {
    if (p < 0 || !Number.isFinite(p)) {
      throw new Error("Preço adicional inválido.");
    }
    return sum + p;
  }, 0);

  const unitPrice = Number((productPrice + extras).toFixed(2));
  const subtotal = Number((unitPrice * quantity).toFixed(2));
  return { unitPrice, subtotal };
}

export function canAccessUnit(
  session: Pick<SessionPayload, "role" | "unitId">,
  targetUnitId: string | null | undefined
): boolean {
  if (session.role === "admin") return true;
  if (!session.unitId) return false;
  return session.unitId === targetUnitId;
}
