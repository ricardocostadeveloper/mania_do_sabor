import { describe, expect, it } from "vitest";
import {
  calculateOrderItemTotals,
  canAccessUnit,
  checkRateLimit,
  hashPin,
  isValidPaymentMethod,
  resetRateLimit,
  sanitizeText,
  signSessionToken,
  verifyPin,
  verifySessionToken,
} from "@/lib/security";

describe("Security: PIN Hashing & Verification", () => {
  it("hashes a PIN with scrypt and unique per-call salt", () => {
    const h1 = hashPin("1234");
    const h2 = hashPin("1234");
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(h1).not.toBe(h2);
    expect(verifyPin("1234", h1)).toBe(true);
    expect(verifyPin("9999", h1)).toBe(false);
  });

  it("rejects empty or malformed hashes", () => {
    expect(verifyPin("", "scrypt$abc$def")).toBe(false);
    expect(verifyPin("1234", "")).toBe(false);
    expect(verifyPin("1234", "scrypt$invalid")).toBe(false);
  });

  it("supports legacy plaintext seed verification without timing leaks", () => {
    expect(verifyPin("1234", "1234")).toBe(true);
    expect(verifyPin("1235", "1234")).toBe(false);
  });
});

describe("Security: Signed HMAC Session Tokens", () => {
  it("signs and verifies a valid session token", () => {
    const token = signSessionToken({
      userId: "u-1",
      name: "Admin",
      username: "admin",
      role: "admin",
      unitId: null,
    });
    const decoded = verifySessionToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe("u-1");
    expect(decoded?.role).toBe("admin");
  });

  it("rejects tampered tokens or expired tokens", () => {
    const token = signSessionToken({
      userId: "u-1",
      name: "Operador",
      username: "op1",
      role: "operador",
      unitId: "unit-1",
    });
    const [payload, sig] = token.split(".");
    const tampered = `${payload}.${sig.slice(0, -1)}${sig.endsWith("a") ? "b" : "a"}`;
    expect(verifySessionToken(tampered)).toBeNull();
    expect(verifySessionToken("invalid")).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();

    const expired = signSessionToken(
      {
        userId: "u-1",
        name: "Operador",
        username: "op1",
        role: "operador",
        unitId: "unit-1",
      },
      -10
    );
    expect(verifySessionToken(expired)).toBeNull();
  });
});

describe("Security: Login Brute-Force Rate Limiter", () => {
  it("blocks after max attempts and resets cleanly", () => {
    const key = `test-ip-${Date.now()}`;
    resetRateLimit(key);

    for (let i = 0; i < 5; i++) {
      const res = checkRateLimit(key, 5, 60_000, 1000);
      expect(res.allowed).toBe(true);
    }

    const blocked = checkRateLimit(key, 5, 60_000, 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // After window expires, allows again
    const afterWindow = checkRateLimit(key, 5, 60_000, 62_000);
    expect(afterWindow.allowed).toBe(true);
    resetRateLimit(key);
  });
});

describe("Security: Input Sanitization & Authorization", () => {
  it("strips control characters and angle brackets (XSS)", () => {
    expect(sanitizeText("  <script>alert(1)</script> Maria \n ", 50)).toBe(
      "scriptalert(1)/script Maria"
    );
    expect(sanitizeText(12345, 50)).toBe("");
  });

  it("validates payment methods strictly", () => {
    expect(isValidPaymentMethod("pix")).toBe(true);
    expect(isValidPaymentMethod("dinheiro")).toBe(true);
    expect(isValidPaymentMethod("cartao_credito")).toBe(true);
    expect(isValidPaymentMethod("cartao_debito")).toBe(true);
    expect(isValidPaymentMethod("fiado")).toBe(false);
    expect(isValidPaymentMethod(null)).toBe(false);
  });

  it("enforces unit isolation between operators and admin", () => {
    expect(canAccessUnit({ role: "admin", unitId: null }, "unit-2")).toBe(true);
    expect(canAccessUnit({ role: "operador", unitId: "unit-1" }, "unit-1")).toBe(
      true
    );
    expect(canAccessUnit({ role: "operador", unitId: "unit-1" }, "unit-2")).toBe(
      false
    );
    expect(canAccessUnit({ role: "operador", unitId: null }, "unit-1")).toBe(
      false
    );
  });

  it("rejects negative prices or invalid quantities in order calculation", () => {
    expect(() => calculateOrderItemTotals(-5, [], 1)).toThrow();
    expect(() => calculateOrderItemTotals(16, [-2], 1)).toThrow();
    expect(() => calculateOrderItemTotals(16, [], 0)).toThrow();
    expect(() => calculateOrderItemTotals(16, [], 101)).toThrow();
  });
});
