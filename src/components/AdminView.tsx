"use client";

import { useState } from "react";
import { Building2, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import type { AppUser, Unit, UserRole } from "@/types/pos";

interface AdminViewProps {
  currentUser: AppUser;
  units: Unit[];
  users: AppUser[];
  onCreateUnit: (name: string, address: string) => Promise<void>;
  onUpdateUnit: (
    unitId: string,
    patch: Partial<Pick<Unit, "name" | "address" | "active">>
  ) => Promise<void>;
  onDeleteUnit: (unitId: string) => Promise<void>;
  onCreateUser: (input: {
    name: string;
    username: string;
    pin_code: string;
    role: UserRole;
    unit_id: string | null;
  }) => Promise<void>;
  onUpdateUser: (
    userId: string,
    patch: Partial<
      Pick<AppUser, "name" | "username" | "pin_code" | "role" | "unit_id" | "active">
    >
  ) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
}

export function AdminView({
  currentUser,
  units,
  users,
  onCreateUnit,
  onUpdateUnit,
  onDeleteUnit,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: AdminViewProps) {
  // Unidades
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitAddress, setNewUnitAddress] = useState("");
  const [unitBusy, setUnitBusy] = useState(false);

  // Usuários
  const [newUserName, setNewUserName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("operador");
  const [newUserUnitId, setNewUserUnitId] = useState<string>(
    units[0]?.id ?? ""
  );
  const [userBusy, setUserBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim() || unitBusy) return;
    setErrorMsg(null);
    setUnitBusy(true);
    try {
      await onCreateUnit(newUnitName, newUnitAddress);
      setNewUnitName("");
      setNewUnitAddress("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao criar unidade."
      );
    } finally {
      setUnitBusy(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (userBusy) return;
    setErrorMsg(null);

    if (!newUserName.trim() || !newUsername.trim() || !newPin.trim()) {
      setErrorMsg("Preencha nome, login e PIN/senha do usuário.");
      return;
    }

    if (newRole === "operador" && !newUserUnitId && units.length > 0) {
      setErrorMsg("Selecione a unidade do operador.");
      return;
    }

    setUserBusy(true);
    try {
      await onCreateUser({
        name: newUserName,
        username: newUsername,
        pin_code: newPin,
        role: newRole,
        unit_id:
          newRole === "admin" ? null : newUserUnitId || units[0]?.id || null,
      });
      setNewUserName("");
      setNewUsername("");
      setNewPin("");
      setNewRole("operador");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao criar usuário."
      );
    } finally {
      setUserBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-2xl border border-[#ff7a00]/30 bg-amber-50/70 p-4 text-sm text-stone-900">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#ff7a00]" />
        <div>
          <div className="font-bold">Administração Geral — Unidades &amp; Equipe</div>
          <p className="mt-0.5 text-xs text-amber-900">
            Cadastre as unidades (bancas/lojas) e vincule cada operador à sua
            unidade para acompanhar o fluxo de caixa e vendas separadamente.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
          {errorMsg}
        </div>
      )}

      {/* 1. Unidades */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
          <Building2 className="h-5 w-5 text-[#ff7a00]" />
          Unidades ({units.length})
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => (
            <div
              key={unit.id}
              className="flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-stone-900">{unit.name}</div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateUnit(unit.id, { active: !unit.active })
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      unit.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {unit.active ? "Ativa" : "Inativa"}
                  </button>
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  {unit.address || "Sem endereço informado"}
                </div>
              </div>

              {units.length > 1 && (
                <div className="mt-3 flex justify-end border-t border-stone-200 pt-2">
                  <button
                    type="button"
                    onClick={() => onDeleteUnit(unit.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#ff7a00] hover:bg-amber-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddUnit}
          className="mt-4 grid gap-3 rounded-xl border border-dashed border-[#ff7a00]/30 bg-amber-50/30 p-3.5 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-stone-600">
              Nome da nova unidade *
            </label>
            <input
              type="text"
              value={newUnitName}
              onChange={(e) => setNewUnitName(e.target.value)}
              placeholder="Ex: Unidade Shopping, Praça..."
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-bold text-stone-600">
              Endereço / Ponto (opcional)
            </label>
            <input
              type="text"
              value={newUnitAddress}
              onChange={(e) => setNewUnitAddress(e.target.value)}
              placeholder="Ex: Av. Brasil, 500"
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            />
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={unitBusy}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0f146d] px-3 py-2.5 text-sm font-bold text-white hover:bg-[#1a2296] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {unitBusy ? "Salvando..." : "Criar Unidade"}
            </button>
          </div>
        </form>
      </section>

      {/* 2. Usuários */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-stone-900">
          <Users className="h-5 w-5 text-[#ff7a00]" />
          Usuários ({users.length})
        </h2>

        <div className="mt-4 space-y-3">
          {users.map((user) => {
            const isSelf = user.id === currentUser.id;
            return (
              <div
                key={user.id}
                className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-900">
                      {user.name}
                    </span>
                    <span className="rounded bg-stone-200 px-1.5 py-0.5 font-mono text-[11px] text-stone-700">
                      @{user.username}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        user.role === "admin"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {user.role === "admin" ? "Admin Geral" : "Operador"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    PIN: <span className="font-mono">{user.pin_code}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user.role === "operador" && (
                    <select
                      value={user.unit_id ?? ""}
                      onChange={(e) =>
                        onUpdateUser(user.id, {
                          unit_id: e.target.value || null,
                        })
                      }
                      className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700"
                    >
                      <option value="">Sem unidade</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    disabled={isSelf}
                    onClick={() =>
                      onUpdateUser(user.id, { active: !user.active })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-bold disabled:opacity-50 ${
                      user.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {user.active ? "Ativo" : "Bloqueado"}
                  </button>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => onDeleteUser(user.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-amber-50 hover:text-[#ff7a00]"
                      title="Excluir usuário"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddUser}
          className="mt-4 grid gap-3 rounded-xl border border-dashed border-[#ff7a00]/30 bg-amber-50/30 p-3.5 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-stone-600">
              Nome completo *
            </label>
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Ex: Carlos Silva"
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-stone-600">
              Login *
            </label>
            <input
              type="text"
              autoCapitalize="none"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="carlos"
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-stone-600">
              PIN / Senha *
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="1234"
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-stone-600">
              Perfil
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-base outline-none focus:border-[#ff7a00] sm:text-sm"
            >
              <option value="operador">Operador</option>
              <option value="admin">Admin Geral</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-stone-600">
              Unidade
            </label>
            <select
              disabled={newRole === "admin"}
              value={newRole === "admin" ? "" : newUserUnitId}
              onChange={(e) => setNewUserUnitId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-base outline-none focus:border-[#ff7a00] disabled:bg-stone-100 sm:text-sm"
            >
              {newRole === "admin" ? (
                <option value="">Todas as unidades</option>
              ) : (
                units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-12 flex justify-end">
            <button
              type="submit"
              disabled={userBusy}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#ff7a00] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#ea580c] disabled:opacity-60 sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              {userBusy ? "Criando..." : "Criar Usuário"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
