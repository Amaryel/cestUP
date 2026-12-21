-- Controle de Cestas: histórico de versões da nuvem (proteção contra perda de dados).
-- Cole este arquivo inteiro no SQL Editor do projeto Supabase e execute. É seguro rodar mais de uma vez.
-- Antes de cada alteração relevante, o banco guarda a versão anterior do seu estado; o app lista essas versões
-- em Configurações › Conta e nuvem › "Versões na nuvem" e permite restaurar qualquer uma.

create table if not exists public.controle_cestas_history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  rev         bigint not null,
  state       jsonb not null,
  device      text,
  customers   int not null default 0,
  sales       int not null default 0,
  purchases   int not null default 0,
  saved_at    timestamptz not null default now(),
  source_at   timestamptz
);
create index if not exists controle_cestas_history_user_idx on public.controle_cestas_history (user_id, id desc);

alter table public.controle_cestas_history enable row level security;
alter table public.controle_cestas_history force row level security;
revoke all on table public.controle_cestas_history from public, anon, authenticated;
grant select on table public.controle_cestas_history to authenticated;

drop policy if exists controle_cestas_history_select on public.controle_cestas_history;
create policy controle_cestas_history_select on public.controle_cestas_history
  for select to authenticated using ((select auth.uid()) = user_id);

-- Guarda a versão que está sendo substituída: sempre que o estado encolhe (menos clientes/vendas/compras),
-- sempre que for apagado e, no uso normal, no máximo uma vez a cada 15 minutos. Mantém as 200 mais recentes.
create or replace function public.controle_cestas_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  oc int; os int; op int; nc int := 0; ns int := 0; np int := 0;
  last_at timestamptz; shrink boolean := false;
begin
  oc := coalesce(jsonb_array_length(old.state #> '{state,customers}'), 0);
  os := coalesce(jsonb_array_length(old.state #> '{state,sales}'), 0);
  op := coalesce(jsonb_array_length(old.state #> '{state,purchases}'), 0);
  if tg_op = 'UPDATE' then
    nc := coalesce(jsonb_array_length(new.state #> '{state,customers}'), 0);
    ns := coalesce(jsonb_array_length(new.state #> '{state,sales}'), 0);
    np := coalesce(jsonb_array_length(new.state #> '{state,purchases}'), 0);
    shrink := (nc < oc) or (ns < os) or (np < op);
  end if;
  select max(saved_at) into last_at from public.controle_cestas_history where user_id = old.user_id;
  if tg_op = 'DELETE' or shrink or last_at is null or last_at < now() - interval '15 minutes' then
    if oc + os + op > 0 then
      insert into public.controle_cestas_history (user_id, rev, state, device, customers, sales, purchases, source_at)
      values (old.user_id, old.rev, old.state, old.device, oc, os, op, old.updated_at);
      delete from public.controle_cestas_history
       where user_id = old.user_id
         and id <= coalesce((select id from public.controle_cestas_history where user_id = old.user_id order by id desc offset 200 limit 1), 0);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.controle_cestas_archive() from public, anon, authenticated;

drop trigger if exists controle_cestas_archive on public.controle_cestas_state;
create trigger controle_cestas_archive
  before update or delete on public.controle_cestas_state
  for each row execute function public.controle_cestas_archive();
