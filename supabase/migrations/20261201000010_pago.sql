-- Marcar saídas como pagas ou a pagar.
-- Só o que está pago desconta da sobra do mês e do saldo acumulado.
-- Só cria coisas novas, sem DROP. Depende da 0009.

alter table public.lancamentos
  add column pago boolean not null default true;

comment on column public.lancamentos.pago is 'Saída já paga? Só as pagas descontam. Entradas ficam sempre true.';

-- O que ainda não venceu começa a pagar: faturas de cartão que vencem de hoje em diante
-- e saídas com data futura. O resto (já lançado antes) continua pago, como era.
update public.lancamentos
  set pago = false
  where tipo = 'saida'
    and (data > current_date or (pagamento = 'credito' and data >= current_date));

-- A situação do mês que a família vê também só desconta o que foi pago.
create or replace function public.resumo_do_mes(pessoa uuid, mes date)
returns table (entrou bigint, saiu bigint, beneficio_recebido bigint, beneficio_gasto bigint)
language sql stable security definer set search_path = ''
as $$
  select
    coalesce(sum(valor_centavos) filter (where meio = 'dinheiro' and tipo = 'entrada'), 0)::bigint,
    coalesce(sum(valor_centavos) filter (where meio = 'dinheiro' and tipo = 'saida' and pago), 0)::bigint,
    coalesce(sum(valor_centavos) filter (where meio = 'beneficio' and tipo = 'entrada'), 0)::bigint,
    coalesce(sum(valor_centavos) filter (where meio = 'beneficio' and tipo = 'saida' and pago), 0)::bigint
  from public.lancamentos
  where dono = pessoa
    and data >= date_trunc('month', mes)::date
    and data < (date_trunc('month', mes) + interval '1 month')::date
    and public.eh_membro()
    and (pessoa = (select auth.uid()) or public.nivel_de(pessoa) in ('situacao', 'tudo'));
$$;
