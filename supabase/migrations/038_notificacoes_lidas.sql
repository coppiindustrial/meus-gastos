-- Meus Gastos — 038: as NOTIFICAÇÕES LIDAS E ARQUIVADAS (07/12/2026, o mockup "Renda fixa · notificações, conferir e a
-- contagem", a opção A no jeito do Gestor).
-- Como aplicar: Supabase → SQL Editor → cole este arquivo inteiro → Run.
--
-- O sino da barra lateral não guarda os avisos: eles saem do que o app já sabe (o reaplicado marcado "conferir", o
-- vencimento que voltou para a conta, os fixos a lançar, o que falta importar e revisar, o que vence em breve). Esta tabela
-- guarda só O QUE A PESSOA JÁ VIU, pela CHAVE do aviso ("conferir:<id do aporte>", "fixos", "vence:<id>"…), para o lido
-- e o arquivado valerem no computador e no celular:
--   · `nivel`: nos avisos de contagem (fixos, importar, revisar), quantos havia quando foi lido — se o número sobe, o aviso
--     volta a ser novo;
--   · `arquivada`: a pessoa tirou o aviso da lista "A fazer" (ele vai para "Arquivadas").
-- Nada aqui é dinheiro nem dado pessoal. Sem esta migration, o lido fica só neste navegador.

create table if not exists public.notificacoes_lidas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave text not null check (length(trim(chave)) > 0),
  nivel integer,
  arquivada boolean not null default false,
  lida_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, chave)
);

do $$
declare t text;
begin
  foreach t in array array['notificacoes_lidas']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t || '_dono', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.tocar_atualizado_em()', t || '_atualizado_em', t);
  end loop;
end $$;
