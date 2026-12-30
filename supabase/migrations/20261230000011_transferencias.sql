-- Etapa 8: transferência de dinheiro (ou VR/VA) entre pessoas da família e da Casa para uma pessoa.
-- Só cria coisas novas, sem DROP. Nenhum lançamento existente é alterado. Depende da 0010.
-- De uma pessoa para a Casa continua sendo casa_ajudas (informar ajuda), como já era.

create table public.transferencias (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  de uuid references public.perfis (id) on delete cascade, -- vazio = saiu do dinheiro da Casa
  para uuid not null references public.perfis (id) on delete cascade,
  criado_por uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  valor_centavos bigint not null check (valor_centavos > 0),
  meio text not null check (meio in ('dinheiro', 'beneficio')),
  descricao text check (descricao is null or length(trim(descricao)) between 1 and 60),
  status text not null default 'enviado' check (status in ('enviado', 'recebido')),
  -- O que a transferência criou nas finanças de cada um (a entrada só nasce quando a pessoa toca em "Recebi").
  saida_id uuid references public.lancamentos (id) on delete set null,
  entrada_id uuid references public.lancamentos (id) on delete set null,
  despesa_id uuid references public.casa_despesas (id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint transferencias_pessoas_diferentes check (de is distinct from para)
);
create index transferencias_para on public.transferencias (para, status);
create index transferencias_de on public.transferencias (de, data);

alter table public.transferencias enable row level security;
revoke all on public.transferencias from anon, authenticated;
-- Só leitura direta: criar, receber e cancelar passam pelas funções abaixo, que gravam os dois lados juntos.
grant select on public.transferencias to authenticated;

create policy "ver transferencias de que participo" on public.transferencias for select to authenticated
  using (
    public.eh_membro()
    and (de = (select auth.uid()) or para = (select auth.uid()) or criado_por = (select auth.uid())
      -- O que sai da Casa todos veem, como as despesas dela.
      or de is null)
  );

create function public.enviar_transferencia(
  p_para uuid, p_valor_centavos bigint, p_meio text, p_data date, p_descricao text, p_da_casa boolean
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_eu uuid := (select auth.uid());
  v_nome text;
  v_saida uuid;
  v_despesa uuid;
  v_id uuid;
begin
  if v_eu is null or not public.eh_membro() then
    raise exception 'Não permitido';
  end if;
  select nome into v_nome from public.perfis where id = p_para;
  if v_nome is null then
    raise exception 'Pessoa não encontrada';
  end if;
  if p_da_casa then
    if not public.eh_responsavel() then
      raise exception 'Só os pais transferem o dinheiro da Casa';
    end if;
    insert into public.casa_despesas (data, descricao, valor_centavos, meio, status, criado_por)
    values (p_data, left(coalesce(p_descricao, 'Transferência') || ' (para ' || v_nome || ')', 80), p_valor_centavos, p_meio, 'paga', v_eu)
    returning id into v_despesa;
  else
    if p_para = v_eu then
      raise exception 'Escolha outra pessoa';
    end if;
    insert into public.lancamentos (dono, data, descricao, categoria, valor_centavos, tipo, meio, pago)
    values (v_eu, p_data, left(coalesce(p_descricao, 'Transferência') || ' (para ' || v_nome || ')', 80), 'Transferência', p_valor_centavos, 'saida', p_meio, true)
    returning id into v_saida;
  end if;
  insert into public.transferencias (data, de, para, criado_por, valor_centavos, meio, descricao, saida_id, despesa_id)
  values (p_data, case when p_da_casa then null else v_eu end, p_para, v_eu, p_valor_centavos, p_meio, p_descricao, v_saida, v_despesa)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.enviar_transferencia(uuid, bigint, text, date, text, boolean) from public, anon;
grant execute on function public.enviar_transferencia(uuid, bigint, text, date, text, boolean) to authenticated;

-- "Recebi": só quem recebe, e só uma vez (a linha fica travada enquanto confirma).
create function public.receber_transferencia(p_id uuid, p_data date)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  t public.transferencias%rowtype;
  v_de text;
  v_entrada uuid;
begin
  select * into t from public.transferencias
    where id = p_id and para = (select auth.uid()) and status = 'enviado' for update;
  if not found or not public.eh_membro() then
    raise exception 'Transferência não encontrada ou já recebida';
  end if;
  select coalesce((select nome from public.perfis where id = t.de), 'Casa') into v_de;
  insert into public.lancamentos (dono, data, descricao, categoria, valor_centavos, tipo, meio)
  values (t.para, p_data, left(coalesce(t.descricao, 'Transferência') || ' (de ' || v_de || ')', 80), 'Transferência', t.valor_centavos, 'entrada', t.meio)
  returning id into v_entrada;
  update public.transferencias set status = 'recebido', entrada_id = v_entrada where id = p_id;
  return v_entrada;
end;
$$;
revoke all on function public.receber_transferencia(uuid, date) from public, anon;
grant execute on function public.receber_transferencia(uuid, date) to authenticated;

-- Quem mandou pode cancelar enquanto a outra pessoa não confirmou: desfaz a saída (ou a despesa da Casa).
create function public.cancelar_transferencia(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  t public.transferencias%rowtype;
begin
  select * into t from public.transferencias
    where id = p_id and criado_por = (select auth.uid()) and status = 'enviado' for update;
  if not found or not public.eh_membro() then
    raise exception 'Essa transferência não pode mais ser cancelada';
  end if;
  delete from public.transferencias where id = p_id;
  delete from public.lancamentos where id = t.saida_id and dono = t.de;
  delete from public.casa_despesas where id = t.despesa_id;
end;
$$;
revoke all on function public.cancelar_transferencia(uuid) from public, anon;
grant execute on function public.cancelar_transferencia(uuid) to authenticated;

notify pgrst, 'reload schema';
