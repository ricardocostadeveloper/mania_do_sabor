# Churrasco do Negão — Atendimento, Comandas, Caixa & Cardápio

Sistema de PDV, lançamento de comandas, controle de caixa e impressão térmica (`58mm` / Bluetooth / RawBT) desenvolvido para o **Churrasco do Negão**, pronto para **Supabase** + **Vercel**.

---

## 1. Funcionalidades Principais

- **Nova Comanda:** Cardápio numerado (`#01` a `#34`) dividido em **Espetos**, **Promoções do Negão**, **Novidades (Mixtão)**, **Bebidas** e **Sobremesas**.
- **Simples vs Completo:** Seleção direta nos espetos entre **Simples** (só Farofa) e **Completo** (Arroz, Vatapá, Maionese, Vinagrete e Farofa), com opção de **desmarcar** acompanhamentos (`SEM: ...`) e incluir **Adicionais** pagos.
- **Fila de Comandas:** Acompanhamento em tempo real (`Na Brasa`, `Pronto`, `Entregue`, `Cancelado`) e reimpressão rápida.
- **Caixa & Dashboard:** Abertura/fechamento de caixa por unidade, resumo por forma de pagamento (Pix, Dinheiro com troco, Cartão Crédito/Débito) e histórico de vendas.
- **Cardápio Interno:** Cadastro de **Carnes**, **Guarnições/Adicionais**, **Bebidas** e montagem de **Pratos/Espetos/Combos**.
- **Impressão Térmica:** Suporte a RawBT (Android), Web Bluetooth (`BT Direto`), Compartilhar (iOS) e impressão do sistema (`58mm`).

---

## 2. Configurar o Banco de Dados no Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** → **New query**.
2. Cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Para rodar localmente, preencha `.env.local` (baseado em `.env.example`) com:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUTH_SECRET`

> Sem `.env.local` configurado, o sistema opera em **Modo Local** via `localStorage`.

---

## 3. Deploy na Vercel

1. Importe este repositório na **Vercel**.
2. Em **Settings → Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUTH_SECRET`
3. Clique em **Deploy**.

---

## 4. Testes e Build Local

```bash
npm install
npm test
npm run build
```
