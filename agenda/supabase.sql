-- Rode em: Supabase → SQL Editor → New query → Run. Pode rodar o arquivo inteiro de novo sem problema.

create table if not exists public.tarefas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  projeto       text,
  tarefa        text not null default '',
  status        text not null default 'A fazer',
  prazo         date,
  repetir       text not null default 'Não',
  prioridade    text not null default 'Média',
  obs           text not null default '',
  concluida_em  date,
  created_at    timestamptz not null default now()
);

-- Só quem está logado acessa a tabela (projetos novos do Supabase não dão essa permissão sozinhos)
grant select, insert, update, delete on public.tarefas to authenticated;

-- Cada pessoa só enxerga e altera as próprias tarefas
alter table public.tarefas enable row level security;

drop policy if exists "ler as próprias"    on public.tarefas;
drop policy if exists "criar as próprias"  on public.tarefas;
drop policy if exists "editar as próprias" on public.tarefas;
drop policy if exists "apagar as próprias" on public.tarefas;

create policy "ler as próprias"     on public.tarefas for select using ((select auth.uid()) = user_id);
create policy "criar as próprias"   on public.tarefas for insert with check ((select auth.uid()) = user_id);
create policy "editar as próprias"  on public.tarefas for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar as próprias"  on public.tarefas for delete using ((select auth.uid()) = user_id);

create index if not exists tarefas_user_idx on public.tarefas (user_id);

-- =====================================================================
-- Anotações (adicionado em dez/2026). Pode rodar de novo sem problema.
-- =====================================================================

create table if not exists public.anotacoes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  texto       text not null default '',
  projeto     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

grant select, insert, update, delete on public.anotacoes to authenticated;

alter table public.anotacoes enable row level security;

drop policy if exists "ler as próprias anotações"    on public.anotacoes;
drop policy if exists "criar as próprias anotações"  on public.anotacoes;
drop policy if exists "editar as próprias anotações" on public.anotacoes;
drop policy if exists "apagar as próprias anotações" on public.anotacoes;

create policy "ler as próprias anotações"    on public.anotacoes for select using ((select auth.uid()) = user_id);
create policy "criar as próprias anotações"  on public.anotacoes for insert with check ((select auth.uid()) = user_id);
create policy "editar as próprias anotações" on public.anotacoes for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar as próprias anotações" on public.anotacoes for delete using ((select auth.uid()) = user_id);

create index if not exists anotacoes_user_idx on public.anotacoes (user_id);

-- =====================================================================
-- Clientes do MFL (adicionado em dez/2026). Pode rodar de novo sem problema.
-- A tarefa guarda o nome do cliente; no calendário ela continua como MFL.
-- =====================================================================

alter table public.tarefas add column if not exists cliente text;

create table if not exists public.clientes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  nome        text not null,
  created_at  timestamptz not null default now()
);

grant select, insert, update, delete on public.clientes to authenticated;

alter table public.clientes enable row level security;

drop policy if exists "ler os próprios clientes"    on public.clientes;
drop policy if exists "criar os próprios clientes"  on public.clientes;
drop policy if exists "editar os próprios clientes" on public.clientes;
drop policy if exists "apagar os próprios clientes" on public.clientes;

create policy "ler os próprios clientes"    on public.clientes for select using ((select auth.uid()) = user_id);
create policy "criar os próprios clientes"  on public.clientes for insert with check ((select auth.uid()) = user_id);
create policy "editar os próprios clientes" on public.clientes for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar os próprios clientes" on public.clientes for delete using ((select auth.uid()) = user_id);

create index if not exists clientes_user_idx on public.clientes (user_id);
