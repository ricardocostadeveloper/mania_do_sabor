-- =============================================================================
-- Atualização incremental — Ingredientes dos Hambúrgueres (MS Burguer)
-- Use este script APENAS em bancos já existentes que foram criados antes
-- da inclusão dos ingredientes dos sanduíches/hambúrgueres.
-- =============================================================================

do $$
declare
  g_pao uuid;
  g_alface uuid;
  g_tomate uuid;
  g_molho_casa uuid;
  g_queijo uuid;
  g_bacon uuid;
  v_burger_ingredients uuid[];
begin
  -- Insere os ingredientes caso ainda não existam pelo nome
  select id into g_pao from public.garnishes where lower(name) = 'pão' limit 1;
  if g_pao is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Pão', 3.00, 8, true) returning id into g_pao;
  end if;

  select id into g_alface from public.garnishes where lower(name) = 'alface' limit 1;
  if g_alface is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Alface', 2.00, 9, true) returning id into g_alface;
  end if;

  select id into g_tomate from public.garnishes where lower(name) = 'tomate' limit 1;
  if g_tomate is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Tomate', 2.00, 10, true) returning id into g_tomate;
  end if;

  select id into g_molho_casa from public.garnishes where lower(name) = 'molho da casa' limit 1;
  if g_molho_casa is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Molho da Casa', 3.00, 11, true) returning id into g_molho_casa;
  end if;

  select id into g_queijo from public.garnishes where lower(name) = 'queijo' limit 1;
  if g_queijo is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Queijo', 4.00, 12, true) returning id into g_queijo;
  end if;

  select id into g_bacon from public.garnishes where lower(name) = 'bacon' limit 1;
  if g_bacon is null then
    insert into public.garnishes (name, extra_price, sort_order, active)
    values ('Bacon', 5.00, 13, true) returning id into g_bacon;
  end if;

  v_burger_ingredients := array[g_pao, g_alface, g_tomate, g_molho_casa, g_queijo, g_bacon];

  -- Vincula aos itens #06 MS Burguer / Carne e #07 MS Burguer / Frango
  update public.dishes
  set garnish_ids = v_burger_ingredients,
      simples_garnish_ids = v_burger_ingredients
  where dish_number in (6, 7);

  -- Atualiza descrições da Carne na Pedra (#08 e #09)
  update public.dishes
  set description = 'Escolha 2 pratos entre MANIA 1 a 5 ou Prato Kids (só Arroz e Farofa).'
  where dish_number = 8;

  update public.dishes
  set description = 'Escolha 3 pratos entre MANIA 1 a 5 ou Prato Kids (só Arroz e Farofa).'
  where dish_number = 9;
end $$;
