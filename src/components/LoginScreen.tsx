"use client";

import { useState } from "react";
import { Lock, LogIn } from "lucide-react";
import { loginUser } from "@/lib/data";
import type { AppUser } from "@/types/pos";

interface LoginScreenProps {
  onSuccess: (user: AppUser) => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || !pinCode.trim()) {
      setErrorMsg("Informe seu usuário e PIN/senha.");
      return;
    }

    setLoading(true);
    try {
      const user = await loginUser(username, pinCode);
      onSuccess(user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao entrar no sistema."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#090d4a] via-[#0f146d] to-[#ea580c] px-4 py-8">
      <div className="w-full max-w-sm rounded-3xl border-2 border-[#ff7a00]/40 bg-white p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <img
            src="/images/logo-mania-oficial.jpg"
            alt="Mania do Sabor"
            className="h-28 w-28 rounded-full border-4 border-[#ff7a00] bg-[#f77a00] object-cover shadow-lg"
          />
          <h1 className="font-display mt-4 text-2xl font-black tracking-tight text-[#0f146d]">
            Mania do Sabor
          </h1>
          <p className="mt-1 text-xs font-medium text-stone-500">
            Pedidos, Cardápio, Estoque de Bebidas &amp; Caixa
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#0f146d] uppercase">
              Usuário
            </label>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ex: admin ou atendente"
              className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-base text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0f146d] uppercase">
              PIN / Senha
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-stone-400" />
              <input
                type="password"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="Digite sua senha ou PIN"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 py-3 pr-3.5 pl-10 text-base text-stone-900 outline-none focus:border-[#ff7a00] focus:bg-white"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff7a00] px-4 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-[#ea580c] disabled:opacity-60"
          >
            <LogIn className="h-5 w-5" />
            {loading ? "Entrando..." : "Entrar no Sistema"}
          </button>
        </form>
      </div>
    </div>
  );
}
