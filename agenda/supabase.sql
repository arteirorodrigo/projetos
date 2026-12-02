-- Rode isto uma vez em: Supabase → SQL Editor → New query → Run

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

create policy "ler as próprias"     on public.tarefas for select using ((select auth.uid()) = user_id);
create policy "criar as próprias"   on public.tarefas for insert with check ((select auth.uid()) = user_id);
create policy "editar as próprias"  on public.tarefas for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "apagar as próprias"  on public.tarefas for delete using ((select auth.uid()) = user_id);

create index if not exists tarefas_user_idx on public.tarefas (user_id);
