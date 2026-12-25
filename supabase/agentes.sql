-- =====================================================================
-- CRM da LN — o que os três agentes prontos usam. Rodar DEPOIS do operacao.sql.
--  • Atendimento: lê o histórico da conversa.
--  • Financeiro: anota no caixa. Quem soma é o banco; a IA só entende a frase.
--  • Pesquisa: entrega os achados, sempre com a fonte.
--  • Todos: o serviço roda os testes da versão com a IA de verdade.
-- O serviço que usa isto está em agentes/. Como o resto do contrato de integração,
-- tudo entra com a chave do agente, e a empresa sai da chave.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Histórico da conversa, sem as notas internas
-- ---------------------------------------------------------------------
create or replace function agente_historico(_chave text, _conversa text, _quantas int default 20) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('de', x.de, 'texto', x.texto, 'quando', x.quando) order by x.id), '[]') from (
    select f.id, f.de, f.texto, f.quando from falas f join conversas c on c.id = f.conversa_id
     where c.agente_id = _a.id and c.conversa_externa = _conversa and f.de in ('cliente', 'agente', 'pessoa')
     order by f.id desc limit least(greatest(_quantas, 1), 50)) x);
end $$;

-- ---------------------------------------------------------------------
-- 2. Testes: o serviço lê o rascunho, roda com a IA e grava a nota. Sem isso, não publica.
-- ---------------------------------------------------------------------
create or replace function agente_para_testar(_chave text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _v versoes_agente; _c contas;
begin
  select * into _v from versoes_agente where agente_id = _a.id and situacao in ('rascunho', 'publicada') order by situacao = 'rascunho' desc limit 1;
  if _v.id is null then raise exception 'Este agente não tem versão para testar'; end if;
  select * into _c from contas where id = _a.conta_id;
  return jsonb_build_object('versao_id', _v.id, 'versao', _v.numero, 'situacao', _v.situacao, 'empresa', _c.nome, 'segmento', _c.segmento,
    'config', jsonb_build_object('instrucoes', _v.instrucoes, 'tom', _v.tom, 'modelo', _v.modelo, 'horario', _v.horario, 'transferir', _v.transferir, 'ferramentas', _v.ferramentas, 'base', _v.base),
    'testes', (select coalesce(jsonb_agg(jsonb_build_object('pergunta', t.pergunta, 'espera', t.espera, 'deve', t.deve) order by t.id), '[]') from testes_agente t where t.agente_id = _a.id));
end $$;

create or replace function registrar_rodada(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _v uuid; _n int; _total int := numero_ate(_aviso, 'total', 500); _certos int := numero_ate(_aviso, 'certos', 500);
begin
  select id into _v from versoes_agente where id = (_aviso ->> 'versao_id')::uuid and agente_id = _a.id;
  if _v is null then raise exception 'Essa versão não é deste agente'; end if;
  select count(*) into _n from testes_agente where agente_id = _a.id;
  if _total <> _n then raise exception 'Rode os % testes cadastrados. Vieram %', _n, _total; end if;
  insert into rodadas_teste (conta_id, versao_id, certos, total, detalhes) values (_a.conta_id, _v, _certos, _total, coalesce(_aviso -> 'detalhes', '[]'));
  return jsonb_build_object('pode_publicar', porque_nao_publica(_v) is null, 'motivo', porque_nao_publica(_v));
end $$;

-- ---------------------------------------------------------------------
-- 3. Caixa do Agente Financeiro
-- Só anota e mostra para quem a empresa liberou. Nada some: apagar esconde e registra.
-- ---------------------------------------------------------------------
-- O WhatsApp às vezes manda o número sem o nono dígito: compara DDD + os oito últimos
create or replace function fone_igual(_t text) returns text language sql immutable as $$
  select case when d ~ '^55[1-9][0-9]9?[0-9]{8}$' then substr(d, 3, 2) || right(d, 8)
              when d ~ '^[1-9][0-9]9[0-9]{8}$' then left(d, 2) || right(d, 8)
              else d end
    from (select regexp_replace(coalesce(_t, ''), '\D', '', 'g') as d) x
$$;

create table caixa_pessoas (                       -- quem pode falar com o Agente Financeiro
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  nome text not null, telefone text not null check (length(fone_igual(telefone)) between 10 and 15),
  ve_extrato boolean not null default true         -- falso = só anota
);
create unique index caixa_pessoas_fone on caixa_pessoas (conta_id, fone_igual(telefone));

create table lancamentos_caixa (
  id bigint generated always as identity primary key,
  conta_id uuid not null references contas(id), agente_id uuid,
  tipo text not null check (tipo in ('entrada', 'gasto')), valor numeric(12,2) not null check (valor > 0),
  categoria text not null, descricao text not null default '',
  forma text not null check (forma in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'outra')),
  dia date not null, por text not null,            -- quem informou
  chave_unica text not null, criado_em timestamptz not null default now(), mudado_em timestamptz, apagado_em timestamptz,
  unique (conta_id, chave_unica), unique (id, conta_id),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create index caixa_mes on lancamentos_caixa (conta_id, dia) where apagado_em is null;

create or replace function hoje_da_conta(_conta uuid) returns date
language sql stable security definer set search_path = public as $$ select (now() at time zone coalesce((select fuso from agendas where conta_id = _conta), 'America/Sao_Paulo'))::date $$;

-- Chave certa, ferramenta ligada e número liberado
create or replace function pessoa_do_caixa(_chave text, _aviso jsonb) returns caixa_pessoas
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'lancar_financeiro'); _p caixa_pessoas;
begin
  select * into _p from caixa_pessoas where conta_id = _a.conta_id and fone_igual(telefone) = fone_igual(_aviso ->> 'telefone');
  if _p.id is null then raise exception 'Este número não está liberado para o caixa' using errcode = 'PT403'; end if;
  return _p;
end $$;

create or replace function lancamento_json(_l lancamentos_caixa) returns jsonb language sql immutable as $$
  select jsonb_build_object('id', _l.id, 'tipo', _l.tipo, 'valor', _l.valor, 'categoria', _l.categoria, 'descricao', _l.descricao, 'forma', _l.forma, 'dia', _l.dia)
$$;
create or replace function resumo_do_caixa(_conta uuid, _de date, _ate date, _categoria text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with l as (select * from lancamentos_caixa where conta_id = _conta and apagado_em is null and dia between _de and _ate and (_categoria is null or lower(categoria) = lower(_categoria)))
  select jsonb_build_object('de', _de, 'ate', _ate, 'quantos', (select count(*) from l),
    'entradas', (select coalesce(sum(valor), 0) from l where tipo = 'entrada'), 'gastos', (select coalesce(sum(valor), 0) from l where tipo = 'gasto'),
    'saldo', (select coalesce(sum(case tipo when 'entrada' then valor else -valor end), 0) from l),
    'categorias', (select coalesce(jsonb_agg(jsonb_build_object('categoria', categoria, 'gastos', v) order by v desc), '[]') from (select categoria, sum(valor) v from l where tipo = 'gasto' group by categoria) x))
$$;

create or replace function categoria_do_caixa(_x jsonb) returns text language sql immutable set search_path = public as $$ select upper(left(c, 1)) || substr(c, 2) from (select texto_curto(_x, 'categoria', 60) as c) x $$;
create or replace function valor_do_caixa(_x jsonb) returns numeric language plpgsql immutable as $$
declare _v numeric;
begin
  _v := (_x ->> 'valor')::numeric;
  if _v is null or _v <= 0 or _v > 9999999 or _v <> round(_v, 2) then raise exception 'Valor fora do esperado'; end if;
  return _v;
exception when invalid_text_representation then raise exception 'Valor fora do esperado';
end $$;
create or replace function dia_do_caixa(_x jsonb, _hoje date) returns date language plpgsql immutable as $$
declare _d date;
begin
  _d := (_x ->> 'dia')::date;
  if _d is null then raise exception 'Falta o dia. Pergunte para a pessoa'; end if;
  if _d > _hoje or _d < _hoje - 366 then raise exception 'O dia precisa estar entre um ano atrás e hoje'; end if;
  return _d;
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Dia fora do esperado';
end $$;

-- Um aviso pode trazer vários itens. Ou entram todos, ou nenhum.
create or replace function caixa_lancar(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _p caixa_pessoas := pessoa_do_caixa(_chave, _aviso); _a agentes := agente_da_chave(_chave); _hoje date := hoje_da_conta(_p.conta_id);
  _unica text := texto_curto(_aviso, 'chave_unica'); _itens jsonb := _aviso -> 'itens'; _x jsonb; _i int := 0; _l lancamentos_caixa; _parecido lancamentos_caixa; _feitos jsonb := '[]'; _novo boolean := false;
begin
  if _unica is null then raise exception 'Falta a chave_unica'; end if;
  if jsonb_typeof(_itens) is distinct from 'array' or jsonb_array_length(_itens) not between 1 and 20 then raise exception 'Mande de 1 a 20 lançamentos por vez'; end if;
  perform pg_advisory_xact_lock(hashtext('caixa:' || _p.conta_id));      -- dois avisos juntos não passam os dois pela conferência
  for _x in select * from jsonb_array_elements(_itens) loop
    _i := _i + 1;
    if categoria_do_caixa(_x) is null then raise exception 'Falta a categoria'; end if;
    if coalesce(_x ->> 'forma', '') not in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'outra') then raise exception 'Falta a forma de pagamento. Pergunte para a pessoa'; end if;
    if coalesce(_x ->> 'tipo', '') not in ('entrada', 'gasto') then raise exception 'O lançamento é entrada ou gasto'; end if;
    select * into _l from lancamentos_caixa where conta_id = _p.conta_id and chave_unica = _unica || ':' || _i;
    if _l.id is null then
      if not coalesce((_aviso ->> 'confirmado')::boolean, false) then
        select * into _parecido from lancamentos_caixa where conta_id = _p.conta_id and apagado_em is null and tipo = _x ->> 'tipo' and valor = valor_do_caixa(_x) and dia = dia_do_caixa(_x, _hoje)
           and lower(categoria) = lower(categoria_do_caixa(_x)) and chave_unica not like _unica || ':%' order by id desc limit 1;
        if _parecido.id is not null then
          if _novo then raise exception 'Um dos itens já parece anotado. Mande um por vez'; end if;
          return jsonb_build_object('gravado', false, 'parecido', lancamento_json(_parecido));
        end if;
      end if;
      insert into lancamentos_caixa (conta_id, agente_id, tipo, valor, categoria, descricao, forma, dia, por, chave_unica)
      values (_p.conta_id, _a.id, _x ->> 'tipo', valor_do_caixa(_x), categoria_do_caixa(_x), coalesce(texto_curto(_x, 'descricao'), ''), _x ->> 'forma', dia_do_caixa(_x, _hoje), _p.nome, _unica || ':' || _i) returning * into _l;
      _novo := true;
    end if;
    _feitos := _feitos || lancamento_json(_l);
  end loop;
  return jsonb_build_object('gravado', true, 'repetido', not _novo, 'itens', _feitos)
      || case when _p.ve_extrato then jsonb_build_object('mes', resumo_do_caixa(_p.conta_id, date_trunc('month', _l.dia)::date, (date_trunc('month', _l.dia) + interval '1 month - 1 day')::date)) else '{}' end;
end $$;

create or replace function caixa_extrato(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _p caixa_pessoas := pessoa_do_caixa(_chave, _aviso); _hoje date := hoje_da_conta(_p.conta_id); _de date := coalesce((_aviso ->> 'de')::date, date_trunc('month', _hoje)::date); _ate date := coalesce((_aviso ->> 'ate')::date, _hoje); _cat text := texto_curto(_aviso, 'categoria', 60);
begin
  if not _p.ve_extrato then raise exception 'Esta pessoa anota, mas não vê o extrato' using errcode = 'PT403'; end if;
  if _ate < _de or _ate - _de > 400 then raise exception 'Escolha um período de até um ano'; end if;
  return resumo_do_caixa(_p.conta_id, _de, _ate, _cat) || jsonb_build_object('ultimos', (select coalesce(jsonb_agg(lancamento_json(l) order by l.dia desc, l.id desc), '[]') from (
    select * from lancamentos_caixa where conta_id = _p.conta_id and apagado_em is null and dia between _de and _ate and (_cat is null or lower(categoria) = lower(_cat)) order by dia desc, id desc limit 20) l));
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Período fora do esperado';
end $$;

create or replace function caixa_corrigir(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _p caixa_pessoas := pessoa_do_caixa(_chave, _aviso); _antes lancamentos_caixa; _l lancamentos_caixa; _hoje date := hoje_da_conta(_p.conta_id);
begin
  select * into _antes from lancamentos_caixa where id = numero_ate(_aviso, 'id', 9007199254740991) and conta_id = _p.conta_id and apagado_em is null for update;
  if _antes.id is null then raise exception 'Esse lançamento não existe'; end if;
  if coalesce(_aviso ->> 'forma', 'pix') not in ('pix', 'debito', 'credito', 'dinheiro', 'boleto', 'outra') or coalesce(_aviso ->> 'tipo', 'gasto') not in ('entrada', 'gasto') then raise exception 'Correção fora do esperado'; end if;
  update lancamentos_caixa set tipo = coalesce(_aviso ->> 'tipo', tipo), valor = case when _aviso ? 'valor' then valor_do_caixa(_aviso) else valor end, categoria = coalesce(categoria_do_caixa(_aviso), categoria),
         descricao = coalesce(texto_curto(_aviso, 'descricao'), descricao), forma = coalesce(_aviso ->> 'forma', forma), dia = case when _aviso ? 'dia' then dia_do_caixa(_aviso, _hoje) else dia end, mudado_em = now()
   where id = _antes.id returning * into _l;
  insert into auditoria (conta_id, acao, detalhe) values (_p.conta_id, 'Caixa: lançamento corrigido', format('nº %s, por %s', _l.id, _p.nome));
  return jsonb_build_object('antes', lancamento_json(_antes), 'depois', lancamento_json(_l)) || case when _p.ve_extrato then jsonb_build_object('mes', resumo_do_caixa(_p.conta_id, date_trunc('month', _l.dia)::date, (date_trunc('month', _l.dia) + interval '1 month - 1 day')::date)) else '{}' end;
end $$;

create or replace function caixa_apagar(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _p caixa_pessoas := pessoa_do_caixa(_chave, _aviso); _l lancamentos_caixa;
begin
  select * into _l from lancamentos_caixa where id = numero_ate(_aviso, 'id', 9007199254740991) and conta_id = _p.conta_id for update;
  if _l.id is null then raise exception 'Esse lançamento não existe'; end if;
  if _l.apagado_em is null then
    update lancamentos_caixa set apagado_em = now() where id = _l.id;
    insert into auditoria (conta_id, acao, detalhe) values (_p.conta_id, 'Caixa: lançamento apagado', format('nº %s, por %s', _l.id, _p.nome));
  end if;
  return jsonb_build_object('apagado', lancamento_json(_l), 'ja_estava', _l.apagado_em is not null);
end $$;

-- ---------------------------------------------------------------------
-- 4. Achados do Agente de Pesquisa
-- ---------------------------------------------------------------------
create table achados (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid not null,
  chave_unica text not null, titulo text not null, leitura text not null,        -- por que importa
  temas text[] not null default '{}',
  fontes jsonb not null check (jsonb_typeof(fontes) = 'array' and jsonb_array_length(fontes) > 0), -- [{"nome":"...","endereco":"https://..."}]: sem fonte não entra
  confianca text not null default 'media' check (confianca in ('alta', 'media', 'baixa')),
  quando timestamptz not null default now(), unique (agente_id, chave_unica),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create index achados_conta on achados (conta_id, quando);

create or replace function publicar_achado(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'pesquisar_fontes'); _unica text := texto_curto(_aviso, 'chave_unica');
begin
  if _unica is null or texto_curto(_aviso, 'titulo') is null or texto_curto(_aviso, 'leitura') is null then raise exception 'Faltam título, leitura ou chave_unica'; end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(_aviso -> 'fontes') = 'array' then _aviso -> 'fontes' else '[]' end) f where coalesce(f ->> 'endereco', '') !~ '^https://') then raise exception 'Toda fonte precisa de um endereço https'; end if;
  insert into achados (conta_id, agente_id, chave_unica, titulo, leitura, temas, fontes, confianca)
  values (_a.conta_id, _a.id, _unica, texto_curto(_aviso, 'titulo', 200), texto_curto(_aviso, 'leitura', 1500), array(select left(x, 60) from jsonb_array_elements_text(coalesce(_aviso -> 'temas', '[]')) x limit 20), _aviso -> 'fontes', coalesce(_aviso ->> 'confianca', 'media'))
  on conflict (agente_id, chave_unica) do nothing;
  return jsonb_build_object('repetido', not found);
end $$;

create or replace function agente_achados(_chave text, _dias int default 7, _sobre text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'pesquisar_fontes', false);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'leitura', leitura, 'temas', temas, 'fontes', fontes, 'confianca', confianca, 'quando', quando) order by quando desc), '[]') from (
    select * from achados where agente_id = _a.id and quando > now() - least(greatest(_dias, 1), 90) * interval '1 day'
       and (nullif(trim(_sobre), '') is null or titulo || ' ' || leitura || ' ' || array_to_string(temas, ' ') ilike '%' || replace(replace(trim(_sobre), '%', ''), '_', ' ') || '%')
     order by quando desc limit 10) x);
end $$;

-- ---------------------------------------------------------------------
-- 5. O que o agente precisa saber da agenda: serviços, profissionais e os horários desta pessoa
-- ---------------------------------------------------------------------
create or replace function agente_agenda(_chave text, _telefone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'consultar_agenda', false); _g agendas;
begin
  select * into _g from agendas where conta_id = _a.conta_id;
  if _g.conta_id is null then return '{"fora_do_ar":true,"fuso":"America/Sao_Paulo","servicos":[],"profissionais":[],"meus":[]}'; end if;
  return jsonb_build_object('fuso', _g.fuso, 'politica', _g.politica, 'cancelar_horas', _g.cancelar_horas, 'fora_do_ar', _g.fora_do_ar,
    'servicos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'duracao_min', duracao_min, 'preco', preco) order by nome), '[]') from servicos_agenda where conta_id = _a.conta_id and ativo),
    'profissionais', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome) order by nome), '[]') from profissionais_agenda where conta_id = _a.conta_id and ativo),
    'meus', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'status', h.status, 'inicio', h.inicio, 'servico', s.nome, 'com', p.nome) order by h.status = 'reservado' desc, h.criado_em desc), '[]')
               from agendamentos h join servicos_agenda s on s.id = h.servico_id join profissionais_agenda p on p.id = h.profissional_id
              where h.conta_id = _a.conta_id and fone_igual(_telefone) <> '' and fone_igual(h.telefone) = fone_igual(_telefone) and h.inicio > now()
                and (h.status in ('marcado', 'confirmado') or (h.status = 'reservado' and h.segura_ate > now()))));
end $$;

-- ---------------------------------------------------------------------
-- 6. Agente para a própria LN: copia um modelo pronto, sem contrato nem plano
-- ---------------------------------------------------------------------
create or replace function criar_agente_proprio(_modelo text, _nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare _m modelos_agente; _conta uuid := (select id from contas where tipo = 'principal'); _agente uuid;
begin
  if not ln_pode('agentes', 'editar', _conta) then raise exception 'Você não cria agentes'; end if;
  select * into _m from modelos_agente where id = _modelo and situacao = 'pronto';
  if _m.id is null then raise exception 'Esse agente ainda não está pronto'; end if;
  if coalesce(trim(_nome), '') = '' then raise exception 'Dê um nome para o agente'; end if;
  insert into agentes (conta_id, uso_proprio, modelo_id, nome, canal, limite_gasto, chave_hash)
  values (_conta, true, _m.id, _nome, 'crm', coalesce((select (agentes ->> 'limite_padrao')::numeric from configuracoes where id = 1), 150), resumir_chave(gen_random_uuid()::text || gen_random_uuid()::text)) returning id into _agente;
  insert into versoes_agente (conta_id, agente_id, numero, instrucoes, ferramentas, motivo, autor_id) values (_conta, _agente, 1, _m.instrucoes, _m.ferramentas, 'Primeira versão', eu_id());
  insert into testes_agente (conta_id, agente_id, pergunta, espera, deve)
  select _conta, _agente, t ->> 'pergunta', t ->> 'espera', array(select jsonb_array_elements_text(coalesce(t -> 'deve', '[]'))) from jsonb_array_elements(_m.testes) t;
  return _agente;
end $$;

-- ---------------------------------------------------------------------
-- 7. Quem vê e quem mexe
-- O caixa é da empresa: a equipe da LN não lê o de nenhum cliente, só o dela mesma.
-- ---------------------------------------------------------------------
alter table caixa_pessoas enable row level security;
alter table lancamentos_caixa enable row level security;
alter table achados enable row level security;
create or replace function ve_o_caixa(_conta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select cliente_pode(_conta, 'admin_cliente', 'gestor') or (sou_interno() and meu_nivel('custos', 'ler') > 0 and (select tipo = 'principal' from contas where id = _conta))
$$;
create or replace function cuida_do_caixa(_conta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select cliente_pode(_conta, 'admin_cliente') or (sou_interno() and meu_nivel('custos', 'criar') > 0 and (select tipo = 'principal' from contas where id = _conta))
$$;
create policy ler on lancamentos_caixa for select using (ve_o_caixa(conta_id));
create policy ler on caixa_pessoas for select using (ve_o_caixa(conta_id));
create policy mexer on caixa_pessoas for all using (cuida_do_caixa(conta_id)) with check (cuida_do_caixa(conta_id));
create policy cli_ler on achados for select using (conta_id = minha_conta());
create policy ln_ler on achados for select using (ln_pode('agentes', 'ler', conta_id));

revoke all on caixa_pessoas, lancamentos_caixa, achados from anon, authenticated;
grant select on lancamentos_caixa, achados to authenticated;
grant select, insert, update, delete on caixa_pessoas to authenticated;
create trigger auditar after insert or update or delete on caixa_pessoas for each row execute function auditar_mudanca();

-- Funções: ninguém, por padrão. O agente (sem login) usa as do contrato; as telas, as delas.
revoke execute on all functions in schema public from public;
revoke execute on function agente_historico(text, text, int), agente_para_testar(text), registrar_rodada(text, jsonb), caixa_lancar(text, jsonb), caixa_extrato(text, jsonb), caixa_corrigir(text, jsonb), caixa_apagar(text, jsonb),
  publicar_achado(text, jsonb), agente_achados(text, int, text), agente_agenda(text, text), hoje_da_conta(uuid), pessoa_do_caixa(text, jsonb), resumo_do_caixa(uuid, date, date, text), lancamento_json(lancamentos_caixa), categoria_do_caixa(jsonb), valor_do_caixa(jsonb), dia_do_caixa(jsonb, date) from anon, authenticated;
grant execute on function agente_historico(text, text, int), agente_para_testar(text), registrar_rodada(text, jsonb), caixa_lancar(text, jsonb), caixa_extrato(text, jsonb), caixa_corrigir(text, jsonb), caixa_apagar(text, jsonb),
  publicar_achado(text, jsonb), agente_achados(text, int, text), agente_agenda(text, text) to anon;
grant execute on function fone_igual(text), criar_agente_proprio(text, text), ve_o_caixa(uuid), cuida_do_caixa(uuid) to authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  execute 'grant all on caixa_pessoas, lancamentos_caixa, achados to service_role'; execute 'grant usage, select on all sequences in schema public to service_role'; execute 'grant execute on all functions in schema public to service_role';
end if; end $$;
