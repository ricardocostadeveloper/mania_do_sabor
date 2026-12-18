# Mania do Sabor — Pedidos, Comandas, Estoque & Caixa

Sistema de PDV, lançamento de comandas, controle de estoque diário de bebidas e pratos, controle de caixa e impressão térmica (`58mm` / Bluetooth / RawBT) desenvolvido para a **Mania do Sabor**, pronto para rodar em **Modo Local** (`localStorage`) ou com **Supabase** + **Vercel**.

---

## 1. Funcionalidades Principais

- **Nova Comanda:** Cardápio numerado dividido em **Pratos (Mania 1-5)**, **MS Burguer**, **Carne na Pedra**, **Bebidas** e **Sobremesas**.
- **Personalização de Pratos:** Seleção de proteína (**Carne**, **Frango** ou **Mista**), opção **Simples / Completo** quando aplicável, remoção de acompanhamentos (`SEM: ...`) e inclusão de **Adicionais** (como Batata Frita).
- **Controle de Estoque Diário (Bebidas & Pratos):** Abertura rápida do estoque padrão de bebidas, ajustes em tempo real (`+1`, `+5`, `+10`), alertas de estoque baixo/esgotado, débito automático ao gerar comandas e estorno automático ao cancelar.
- **Fila de Comandas:** Acompanhamento em tempo real (`Em Preparo`, `Pronto`, `Entregue`, `Cancelado`) e reimpressão rápida.
- **Caixa & Dashboard:** Abertura/fechamento de caixa por unidade, resumo por forma de pagamento (Pix, Dinheiro com cálculo de troco, Cartão Crédito/Débito) e histórico de vendas.
- **Cardápio Interno:** Cadastro e edição de **Pratos**, **Proteínas**, **Acompanhamentos/Adicionais** e **Bebidas**, com upload de fotos.
- **Impressão Térmica:** Suporte a RawBT (Android), Web Bluetooth (`BT Direto`), Compartilhar (iOS) e impressão do sistema (`58mm`).

---

## 2. Rodando Localmente (Modo Local)

Sem `.env.local` configurado, o sistema opera em **Modo Local** via `localStorage`:

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000` e entre com o usuário cadastrado.

---

## 3. Configurar o Banco de Dados no Supabase (Opcional / Produção)

1. No painel do seu projeto Supabase, abra **SQL Editor** → **New query**.
2. Cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Crie `.env.local` (baseado em [`.env.example`](.env.example)) com:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUTH_SECRET`

---

## 4. Deploy na Vercel

1. Importe este repositório na **Vercel**.
2. Em **Settings → Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `AUTH_SECRET`
3. Clique em **Deploy**.

---

## 5. Testes e Build Local

```bash
npm test
npm run build
```
