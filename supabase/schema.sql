-- =============================================================================
-- Mania do Sabor — Schema Supabase (PostgreSQL)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. Unidades (Lojas / Pontos de Venda)
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Usuários do Sistema (Admin Geral e Operadores por Unidade)
create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text not null unique,
  pin_code text not null,
  role text not null default 'operador' check (role in ('admin', 'operador')),
  unit_id uuid references public.units(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Proteínas / Carnes Principais
create table if not exists public.meats (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. Acompanhamentos / Guarnições e Adicionais
create table if not exists public.garnishes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  extra_price numeric(10,2) not null default 0 check (extra_price >= 0),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Bebidas (para Combos, Avulsos e Controle de Estoque)
create table if not exists public.drinks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price numeric(10,2) not null default 0 check (price >= 0),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Pratos, Promoções, Novidades, Bebidas e Sobremesas
create table if not exists public.dishes (
  id uuid primary key default gen_random_uuid(),
  dish_number int not null,
  name text not null,
  category text not null default 'prato' check (category in ('prato', 'promocao', 'novidade', 'bebida', 'sobremesa')),
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  price_completo numeric(10,2) check (price_completo is null or price_completo >= 0),
  meat_ids uuid[] not null default '{}',
  garnish_ids uuid[] not null default '{}',
  simples_garnish_ids uuid[] not null default '{}',
  included_drink_id uuid references public.drinks(id) on delete set null,
  image_url text not null default '',
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 7. Pedidos / Comandas
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number int generated always as identity,
  unit_id uuid references public.units(id) on delete set null,
  created_by_name text not null default '',
  customer_name text not null,
  payment_method text not null check (payment_method in ('pix', 'dinheiro', 'cartao_credito', 'cartao_debito')),
  cash_received numeric(10,2),
  change_amount numeric(10,2),
  order_status text not null default 'em_preparo' check (order_status in ('em_preparo', 'pronto', 'entregue', 'cancelado')),
  total_amount numeric(10,2) not null check (total_amount >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Itens da Comanda
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  dish_id uuid references public.dishes(id) on delete set null,
  dish_number int,
  dish_name text not null,
  category text not null default 'prato' check (category in ('prato', 'promocao', 'novidade', 'bebida', 'sobremesa')),
  serving_mode text not null default 'unico' check (serving_mode in ('simples', 'completo', 'unico')),
  meat_names text not null default '',
  doneness text not null default '',
  included_drink_name text,
  extra_drink_name text,
  included_garnishes_json jsonb not null default '[]'::jsonb,
  removed_garnishes_json jsonb not null default '[]'::jsonb,
  extra_garnishes_json jsonb not null default '[]'::jsonb,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  subtotal numeric(10,2) not null check (subtotal >= 0),
  item_notes text not null default '',
  created_at timestamptz not null default now()
);

-- 9. Sessões de Caixa
create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid references public.units(id) on delete set null,
  opened_by_name text not null default '',
  status text not null default 'aberto' check (status in ('aberto', 'fechado')),
  opening_amount numeric(10,2) not null default 0 check (opening_amount >= 0),
  closing_amount numeric(10,2),
  notes text not null default '',
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

-- 10. Estoque Diário (Bebidas e Itens do Cardápio)
create table if not exists public.daily_stock (
  id uuid primary key default gen_random_uuid(),
  stock_date date not null default current_date,
  unit_id uuid references public.units(id) on delete set null,
  drink_id uuid references public.drinks(id) on delete cascade,
  dish_id uuid references public.dishes(id) on delete cascade,
  item_name text not null,
  category text not null default 'bebida' check (category in ('bebida', 'outro')),
  initial_qty int not null default 0 check (initial_qty >= 0),
  sold_qty int not null default 0 check (sold_qty >= 0),
  min_alert_qty int not null default 5 check (min_alert_qty >= 0),
  updated_at timestamptz not null default now()
);

-- Índices
create index if not exists dishes_number_idx on public.dishes (dish_number);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (order_status);
create index if not exists orders_unit_id_idx on public.orders (unit_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists cash_sessions_opened_at_idx on public.cash_sessions (opened_at desc);
create index if not exists cash_sessions_unit_id_idx on public.cash_sessions (unit_id);
create index if not exists daily_stock_date_idx on public.daily_stock (stock_date);
create index if not exists daily_stock_unit_idx on public.daily_stock (unit_id);

-- Atualiza updated_at automaticamente em orders
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

-- =============================================================================
-- Row Level Security (RLS) — Acesso exclusivo via API Routes do servidor
-- =============================================================================
alter table public.units enable row level security;
alter table public.app_users enable row level security;
alter table public.meats enable row level security;
alter table public.garnishes enable row level security;
alter table public.drinks enable row level security;
alter table public.dishes enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.daily_stock enable row level security;

drop policy if exists "Deny anon on units" on public.units;
create policy "Deny anon on units" on public.units for all to anon using (false) with check (false);

drop policy if exists "Deny anon on app_users" on public.app_users;
create policy "Deny anon on app_users" on public.app_users for all to anon using (false) with check (false);

drop policy if exists "Deny anon on meats" on public.meats;
create policy "Deny anon on meats" on public.meats for all to anon using (false) with check (false);

drop policy if exists "Deny anon on garnishes" on public.garnishes;
create policy "Deny anon on garnishes" on public.garnishes for all to anon using (false) with check (false);

drop policy if exists "Deny anon on drinks" on public.drinks;
create policy "Deny anon on drinks" on public.drinks for all to anon using (false) with check (false);

drop policy if exists "Deny anon on dishes" on public.dishes;
create policy "Deny anon on dishes" on public.dishes for all to anon using (false) with check (false);

drop policy if exists "Deny anon on orders" on public.orders;
create policy "Deny anon on orders" on public.orders for all to anon using (false) with check (false);

drop policy if exists "Deny anon on order_items" on public.order_items;
create policy "Deny anon on order_items" on public.order_items for all to anon using (false) with check (false);

drop policy if exists "Deny anon on cash_sessions" on public.cash_sessions;
create policy "Deny anon on cash_sessions" on public.cash_sessions for all to anon using (false) with check (false);

drop policy if exists "Deny anon on daily_stock" on public.daily_stock;
create policy "Deny anon on daily_stock" on public.daily_stock for all to anon using (false) with check (false);

-- Garante permissões completas para service_role (usado pelas API Routes do Next.js)
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- =============================================================================
-- Dados iniciais (Seed idempotente — Mania do Sabor)
-- =============================================================================
do $$
declare
  v_unit_id uuid;
  m_carne uuid; m_frango uuid; m_mista uuid;
  m_coxao_mole uuid; m_peito_frango uuid; m_carne_pedra uuid;
  g_arroz uuid; g_farofa uuid; g_salada uuid; g_batatonese uuid;
  g_vatapa uuid; g_creme_chef uuid; g_batata_frita uuid;
  g_pao uuid; g_alface uuid; g_tomate uuid; g_molho_casa uuid; g_queijo uuid; g_bacon uuid;
  v_prato_proteins uuid[];
  v_mania_1 uuid[]; v_mania_2 uuid[]; v_mania_3 uuid[]; v_mania_4 uuid[]; v_mania_5 uuid[];
  v_burger_ingredients uuid[];
  d_refri_lata uuid; d_coca_1l uuid; d_coca_2l uuid; d_guarana_1l uuid;
  d_suco_500 uuid; d_suco_1l uuid; d_agua uuid; d_agua_gas uuid;
begin
  if not exists (select 1 from public.units) then
    insert into public.units (name, address, active)
    values ('Mania do Sabor — Matriz', 'Pix: Fernanda de Lima Moreira (Banco Mercado Pago)', true)
    returning id into v_unit_id;
  else
    select id into v_unit_id from public.units limit 1;
  end if;

  if not exists (select 1 from public.app_users where username = 'admin') then
    insert into public.app_users (name, username, pin_code, role, unit_id, active)
    values ('Admin (Mania do Sabor)', 'admin', 'Mania2026@', 'admin', null, true);
  end if;

  if not exists (select 1 from public.app_users where username = 'atendente') then
    insert into public.app_users (name, username, pin_code, role, unit_id, active)
    values ('Atendente', 'atendente', '1234', 'operador', v_unit_id, true);
  end if;

  if not exists (select 1 from public.meats) then
    insert into public.meats (name, sort_order) values ('Carne', 1) returning id into m_carne;
    insert into public.meats (name, sort_order) values ('Frango', 2) returning id into m_frango;
    insert into public.meats (name, sort_order) values ('Mista', 3) returning id into m_mista;
    insert into public.meats (name, sort_order) values ('Carne Coxão Mole', 4) returning id into m_coxao_mole;
    insert into public.meats (name, sort_order) values ('Peito de Frango', 5) returning id into m_peito_frango;
    insert into public.meats (name, sort_order) values ('Carne na Pedra', 6) returning id into m_carne_pedra;
  end if;

  if not exists (select 1 from public.garnishes) then
    insert into public.garnishes (name, extra_price, sort_order) values ('Arroz', 5.00, 1) returning id into g_arroz;
    insert into public.garnishes (name, extra_price, sort_order) values ('Farofa', 4.00, 2) returning id into g_farofa;
    insert into public.garnishes (name, extra_price, sort_order) values ('Salada', 5.00, 3) returning id into g_salada;
    insert into public.garnishes (name, extra_price, sort_order) values ('Batatonese', 7.00, 4) returning id into g_batatonese;
    insert into public.garnishes (name, extra_price, sort_order) values ('Vatapá', 7.00, 5) returning id into g_vatapa;
    insert into public.garnishes (name, extra_price, sort_order) values ('Creme do Chef', 8.00, 6) returning id into g_creme_chef;
    insert into public.garnishes (name, extra_price, sort_order) values ('Batata Frita', 10.00, 7) returning id into g_batata_frita;
    insert into public.garnishes (name, extra_price, sort_order) values ('Pão', 3.00, 8) returning id into g_pao;
    insert into public.garnishes (name, extra_price, sort_order) values ('Alface', 2.00, 9) returning id into g_alface;
    insert into public.garnishes (name, extra_price, sort_order) values ('Tomate', 2.00, 10) returning id into g_tomate;
    insert into public.garnishes (name, extra_price, sort_order) values ('Molho da Casa', 3.00, 11) returning id into g_molho_casa;
    insert into public.garnishes (name, extra_price, sort_order) values ('Queijo', 4.00, 12) returning id into g_queijo;
    insert into public.garnishes (name, extra_price, sort_order) values ('Bacon', 5.00, 13) returning id into g_bacon;
  end if;

  if not exists (select 1 from public.drinks) then
    insert into public.drinks (name, price, sort_order) values ('Refrigerante Lata 350ml', 7.00, 1) returning id into d_refri_lata;
    insert into public.drinks (name, price, sort_order) values ('Coca-Cola 1 Litro', 14.00, 2) returning id into d_coca_1l;
    insert into public.drinks (name, price, sort_order) values ('Coca-Cola 2 Litros', 18.00, 3) returning id into d_coca_2l;
    insert into public.drinks (name, price, sort_order) values ('Guaraná 1 Litro', 12.00, 4) returning id into d_guarana_1l;
    insert into public.drinks (name, price, sort_order) values ('Suco Natural 500ml', 12.00, 5) returning id into d_suco_500;
    insert into public.drinks (name, price, sort_order) values ('Suco Jarra 1 Litro', 22.00, 6) returning id into d_suco_1l;
    insert into public.drinks (name, price, sort_order) values ('Água Mineral 500ml', 4.00, 7) returning id into d_agua;
    insert into public.drinks (name, price, sort_order) values ('Água com Gás 500ml', 5.00, 8) returning id into d_agua_gas;
  end if;

  if not exists (select 1 from public.dishes) then
    v_prato_proteins := array[m_carne, m_frango, m_mista];
    v_mania_1 := array[g_arroz, g_farofa, g_salada];
    v_mania_2 := array[g_arroz, g_farofa, g_salada, g_batatonese];
    v_mania_3 := array[g_arroz, g_farofa, g_salada, g_vatapa];
    v_mania_4 := array[g_arroz, g_farofa, g_salada, g_creme_chef];
    v_mania_5 := array[g_arroz, g_farofa, g_salada, g_batatonese, g_vatapa, g_creme_chef];
    v_burger_ingredients := array[g_pao, g_alface, g_tomate, g_molho_casa, g_queijo, g_bacon];

    insert into public.dishes (dish_number, name, category, description, price, price_completo, meat_ids, garnish_ids, simples_garnish_ids, included_drink_id, sort_order) values
    (1, 'MANIA 1', 'prato', 'Proteína (Carne, Frango ou Mista) com Arroz, Farofa e Salada.', 20.00, null, v_prato_proteins, v_mania_1, v_mania_1, null, 1),
    (2, 'MANIA 2', 'prato', 'Proteína (Carne, Frango ou Mista) com Arroz, Farofa, Salada e Batatonese.', 25.00, null, v_prato_proteins, v_mania_2, v_mania_2, null, 2),
    (3, 'MANIA 3', 'prato', 'Proteína (Carne, Frango ou Mista) com Arroz, Farofa, Salada e Vatapá.', 25.00, null, v_prato_proteins, v_mania_3, v_mania_3, null, 3),
    (4, 'MANIA 4', 'prato', 'Proteína (Carne, Frango ou Mista) com Arroz, Farofa, Salada e Creme do Chef.', 28.00, null, v_prato_proteins, v_mania_4, v_mania_4, null, 4),
    (5, 'MANIA 5', 'prato', 'Proteína (Carne, Frango ou Mista) com Arroz, Farofa, Salada, Batatonese, Vatapá e Creme do Chef.', 32.00, null, v_prato_proteins, v_mania_5, v_mania_5, null, 5),
    (6, 'MS Burguer / Carne', 'novidade', 'Pão, Alface, Tomate, Molho da Casa, Queijo, Carne Coxão Mole, Bacon.', 25.00, null, array[m_coxao_mole], v_burger_ingredients, v_burger_ingredients, null, 6),
    (7, 'MS Burguer / Frango', 'novidade', 'Pão, Alface, Tomate, Molho da Casa, Queijo, Peito de Frango, Bacon.', 22.00, null, array[m_peito_frango], v_burger_ingredients, v_burger_ingredients, null, 7),
    (8, 'Carne na Pedra (Para 2 pessoas)', 'promocao', 'Escolha 2 pratos entre MANIA 1 a 5 ou Prato Kids (só Arroz e Farofa).', 70.00, null, array[m_carne_pedra], v_mania_1, v_mania_1, null, 8),
    (9, 'Carne na Pedra (Para 3 pessoas)', 'promocao', 'Escolha 3 pratos entre MANIA 1 a 5 ou Prato Kids (só Arroz e Farofa).', 100.00, null, array[m_carne_pedra], v_mania_1, v_mania_1, null, 9),
    (10, 'Refrigerante Lata 350ml', 'bebida', 'Bebida — Lata gelada', 7.00, null, '{}', '{}', '{}', d_refri_lata, 10),
    (11, 'Coca-Cola 1 Litro', 'bebida', 'Bebida — Coca-Cola 1 Litro', 14.00, null, '{}', '{}', '{}', d_coca_1l, 11),
    (12, 'Coca-Cola 2 Litros', 'bebida', 'Bebida — Coca-Cola 2 Litros', 18.00, null, '{}', '{}', '{}', d_coca_2l, 12),
    (13, 'Guaraná 1 Litro', 'bebida', 'Bebida — Guaraná 1 Litro', 12.00, null, '{}', '{}', '{}', d_guarana_1l, 13),
    (14, 'Suco Natural 500ml', 'bebida', 'Bebida — Suco Natural 500ml', 12.00, null, '{}', '{}', '{}', d_suco_500, 14),
    (15, 'Suco Jarra 1 Litro', 'bebida', 'Bebida — Suco Jarra 1 Litro', 22.00, null, '{}', '{}', '{}', d_suco_1l, 15),
    (16, 'Água Mineral 500ml', 'bebida', 'Bebida — Água Mineral sem gás', 4.00, null, '{}', '{}', '{}', d_agua, 16),
    (17, 'Água com Gás 500ml', 'bebida', 'Bebida — Água Mineral com gás', 5.00, null, '{}', '{}', '{}', d_agua_gas, 17);
  end if;
end $$;

-- =============================================================================
-- Storage Bucket para fotos enviadas pelo botão de upload
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read menu-images" on storage.objects;
create policy "Public read menu-images"
on storage.objects for select to anon, authenticated
using (bucket_id = 'menu-images');

drop policy if exists "Public upload menu-images" on storage.objects;
create policy "Public upload menu-images"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'menu-images');
