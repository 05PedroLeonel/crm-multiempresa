-- =====================================================================
-- CRM da LN — operação dos agentes. Rodar DEPOIS do schema.sql.
-- Modelos, versões, testes, execuções, fila de erros, conversas, agenda,
-- auditor, fornecedores, cobrança e as funções que os agentes chamam.
--
-- O que nenhuma tela, colaborador ou agente consegue passar por cima:
--  • Toda linha tem a empresa (conta_id) e regra de acesso. As ligações entre
--    tabelas levam a empresa junto: não dá para misturar duas nem por engano.
--  • O mesmo aviso duas vezes gera um efeito só (chave_unica).
--  • O que falha tenta de novo; depois de 5 vezes para numa lista visível.
--  • Todo agente tem limite de gasto, pausa e saída para uma pessoa.
--  • Versão que foi ao ar não muda. Dois clientes não ficam no mesmo horário.
-- As mesmas regras, no navegador, estão em app/src/lib/regras.ts.
-- =====================================================================
create extension if not exists btree_gist with schema extensions;

-- Alguém da LN alcança esta empresa nesta tabela?
create or replace function ln_pode(_tabela text, _privilegio text, _conta uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_interno() and alcanca(meu_nivel(_tabela, _privilegio), dono_da_conta(_conta))
$$;
-- A pessoa é desta empresa e tem um destes perfis?
create or replace function cliente_pode(_conta uuid, variadic _papeis papel_cliente[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(_conta = minha_conta() and meu_papel() = any (_papeis), false)
$$;
-- Quem chega pelo navegador. Função do servidor já fez a conferência dela.
create or replace function pelo_navegador() returns boolean language sql stable as $$ select current_user in ('authenticated', 'anon') $$;

-- =====================================================================
-- 1. Modelos: vender um agente é copiar um modelo
-- =====================================================================
create table modelos_agente (
  id text primary key, nome text not null, resumo text not null, para_quem text not null default '',
  interno boolean not null default false,          -- trabalha para a LN, não é vendido
  dificuldade text not null default 'simples' check (dificuldade in ('simples', 'media', 'alta')),
  situacao text not null default 'planejado' check (situacao in ('pronto', 'construindo', 'planejado')),
  ordem int not null default 99, plano_id text references planos(id),
  implantacao numeric(10,2) not null default 0 check (implantacao >= 0), prazo_dias int not null default 15 check (prazo_dias > 0),
  instrucoes text not null, ferramentas text[] not null default '{chamar_pessoa}',
  checklist text[] not null default '{"Contrato e anexo assinados"}', testes jsonb not null default '[]', medidas text[] not null default '{}'
);
alter table oportunidades add foreign key (modelo_id) references modelos_agente(id);
alter table agentes add foreign key (modelo_id) references modelos_agente(id);

-- Só começa a construir quando três empresas confirmaram que pagariam
create or replace function regra_modelo() returns trigger
language plpgsql security definer set search_path = public as $$
declare _n int;
begin
  if tg_op = 'DELETE' then raise exception 'Modelo não é apagado: já pode ter sido vendido'; end if;
  if old.situacao = 'planejado' and new.situacao <> 'planejado' and not new.interno then
    select count(distinct empresa) into _n from oportunidades where modelo_id = new.id and etapa not in ('lead', 'perdida');
    if _n < 3 then raise exception 'Antes de construir, confirme com 3 empresas que pagariam. Hoje são %', _n; end if;
  end if;
  return new;
end $$;
create trigger regra before update or delete on modelos_agente for each row execute function regra_modelo();

-- =====================================================================
-- 2. Versões e testes: mexer cria rascunho; o que está no ar não muda
-- =====================================================================
create table versoes_agente (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid not null,
  numero int not null check (numero > 0),
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'publicada', 'anterior')),
  instrucoes text not null, tom text not null default '', modelo text not null default 'haiku', horario text not null default '', transferir text not null default '',
  ferramentas text[] not null default '{chamar_pessoa}',
  base jsonb not null default '[]',                -- [{"titulo":"Horário","texto":"..."}]: só o que está aqui pode ser respondido
  autor_id uuid references membros(id), motivo text not null default '',
  criada_em timestamptz not null default now(), mudada_em timestamptz not null default now(), publicada_em timestamptz,
  unique (agente_id, numero), unique (id, conta_id),
  foreign key (agente_id, conta_id) references agentes(id, conta_id),
  check ('chamar_pessoa' = any (ferramentas))      -- saída para uma pessoa nunca é desligada
);
create unique index um_rascunho on versoes_agente (agente_id) where situacao = 'rascunho';
create unique index uma_no_ar on versoes_agente (agente_id) where situacao = 'publicada';

create table testes_agente (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid not null,
  pergunta text not null, espera text not null check (espera in ('responder', 'transferir', 'recusar', 'agendar')),
  deve text[] not null default '{}',               -- palavras que precisam aparecer na resposta
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
-- Quem roda os testes é o servidor, com o modelo de IA de verdade
create table rodadas_teste (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), versao_id uuid not null,
  certos int not null, total int not null check (total > 0 and certos between 0 and total),
  detalhes jsonb not null default '[]', quando timestamptz not null default now(),
  foreign key (versao_id, conta_id) references versoes_agente(id, conta_id)
);

create or replace function regra_versao() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.situacao <> 'rascunho' then raise exception 'Versão que já foi ao ar não é apagada'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if (select externo from agentes where id = new.agente_id) then raise exception 'Este agente roda em outro sistema. Aqui ele só é acompanhado'; end if;
    if pelo_navegador() and new.situacao <> 'rascunho' then raise exception 'Versão nova começa como rascunho'; end if;
    new.numero := coalesce((select max(numero) from versoes_agente where agente_id = new.agente_id), 0) + 1;
    if pelo_navegador() then new.autor_id := eu_id(); end if;
    return new;
  end if;
  if (new.instrucoes, new.tom, new.modelo, new.horario, new.transferir, new.ferramentas, new.base) is distinct from (old.instrucoes, old.tom, old.modelo, old.horario, old.transferir, old.ferramentas, old.base) then
    if old.situacao <> 'rascunho' then raise exception 'Versão que já foi ao ar não muda. Crie outra'; end if;
    new.mudada_em := now();
  end if;
  if pelo_navegador() and (new.situacao, new.numero, new.agente_id, new.conta_id, new.publicada_em) is distinct from (old.situacao, old.numero, old.agente_id, old.conta_id, old.publicada_em) then
    raise exception 'Para colocar no ar, use publicar ou voltar';
  end if;
  return new;
end $$;
create trigger regra before insert or update or delete on versoes_agente for each row execute function regra_versao();

-- Vazio = pode publicar. Senão, o motivo.
create or replace function porque_nao_publica(_versao uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare _v versoes_agente; _r rodadas_teste; _antes int; _n int;
begin
  select * into _v from versoes_agente where id = _versao;
  if _v.id is null or (eu_id() is not null and not ln_pode('agentes', 'ler', _v.conta_id)) then return 'Essa versão não existe'; end if;
  if _v.situacao = 'publicada' then return 'Esta versão já está no ar'; end if;
  if _v.situacao = 'anterior' then return null; end if;   -- já esteve no ar: voltar é imediato
  select count(*) into _n from testes_agente where agente_id = _v.agente_id;
  if _n < 3 then return 'Cadastre pelo menos 3 testes antes de publicar'; end if;
  select * into _r from rodadas_teste where versao_id = _v.id and quando >= _v.mudada_em order by quando desc limit 1;
  if _r.id is null or _r.total < _n then return 'Rode os testes desta versão antes de publicar'; end if;
  select r.certos into _antes from rodadas_teste r join versoes_agente v on v.id = r.versao_id
   where v.agente_id = _v.agente_id and v.situacao = 'publicada' order by r.quando desc limit 1;
  if _r.certos < coalesce(_antes, _r.total) then return format('Acertou %s de %s. Se piora, não publica', _r.certos, _r.total); end if;
  return null;
end $$;

create or replace function trocar_versao(_versao uuid, _motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare _v versoes_agente;
begin
  select * into _v from versoes_agente where id = _versao for update;
  update versoes_agente set situacao = 'anterior' where agente_id = _v.agente_id and situacao = 'publicada';
  update versoes_agente set situacao = 'publicada', publicada_em = now(), motivo = _motivo where id = _versao;
  update agentes set versao = _v.numero, modelo = _v.modelo where id = _v.agente_id;
end $$;

create or replace function publicar_versao(_versao uuid, _motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare _v versoes_agente; _nao text;
begin
  select * into _v from versoes_agente where id = _versao;
  if not ln_pode('agentes', 'editar', _v.conta_id) then raise exception 'Você não publica este agente'; end if;
  if coalesce(trim(_motivo), '') = '' then raise exception 'Escreva o motivo da mudança'; end if;
  if (select status in ('rascunho', 'teste') and not uso_proprio from agentes where id = _v.agente_id) then raise exception 'A primeira versão entra no ar com a implantação, depois que o cliente aprovar'; end if;
  if _v.situacao = 'anterior' then raise exception 'Para voltar uma versão, use voltar'; end if;
  _nao := porque_nao_publica(_versao);
  if _nao is not null then raise exception '%', _nao; end if;
  perform trocar_versao(_versao, _motivo);
  update agentes set status = 'ativo' where id = _v.agente_id and uso_proprio and status in ('rascunho', 'teste');
end $$;

-- Voltar cria uma versão nova igual à antiga, na hora. A história nunca some.
create or replace function voltar_versao(_versao uuid, _motivo text) returns int
language plpgsql security definer set search_path = public as $$
declare _v versoes_agente; _nova uuid; _n int;
begin
  select * into _v from versoes_agente where id = _versao;
  if not ln_pode('agentes', 'editar', _v.conta_id) then raise exception 'Você não publica este agente'; end if;
  if coalesce(trim(_motivo), '') = '' then raise exception 'Escreva o motivo para voltar'; end if;
  if _v.situacao <> 'anterior' then raise exception 'Só dá para voltar para uma versão que já esteve no ar'; end if;
  insert into versoes_agente (conta_id, agente_id, numero, situacao, instrucoes, tom, modelo, horario, transferir, ferramentas, base, autor_id)
  values (_v.conta_id, _v.agente_id, 1, 'anterior', _v.instrucoes, _v.tom, _v.modelo, _v.horario, _v.transferir, _v.ferramentas, _v.base, eu_id()) returning id, numero into _nova, _n;
  perform trocar_versao(_nova, format('Volta para a v%s: %s', _v.numero, _motivo));
  return _n;
end $$;

-- =====================================================================
-- 3. O agente: entra no ar pela implantação, para no limite, o cliente pausa
-- =====================================================================
create or replace function regra_agente() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Agente não é apagado, só pausado'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'rascunho' then raise exception 'Agente novo começa como rascunho'; end if;
    if new.uso_proprio and (select tipo from contas where id = new.conta_id) <> 'principal' then raise exception 'Agente de cliente precisa de contrato'; end if;
    return new;
  end if;
  if new.uso_proprio <> old.uso_proprio then raise exception 'Agente da LN não vira agente de cliente. Venda uma cópia do modelo'; end if;
  if new.status = 'ativo' and old.status in ('rascunho', 'teste') and not new.uso_proprio and not exists (select 1 from implantacoes i where i.agente_id = new.id and i.etapa = 'publicado') then
    raise exception 'O agente só entra no ar quando a implantação termina';
  end if;
  if new.versao <> old.versao and not new.externo and not exists (select 1 from versoes_agente v where v.agente_id = new.id and v.numero = new.versao and v.situacao = 'publicada') then
    raise exception 'A versão no ar só muda publicando';
  end if;
  -- Pelo portal o cliente só pausa, e só religa o que ele mesmo pausou
  if pelo_navegador() and not sou_interno() then
    if not colunas_mudadas(to_jsonb(old), to_jsonb(new)) <@ array['status', 'pausado_por'] then raise exception 'Isso é mudado pela LN'; end if;
    if not ((old.status = 'ativo' and new.status = 'pausado' and new.pausado_por = 'cliente') or (old.status = 'pausado' and old.pausado_por = 'cliente' and new.status = 'ativo')) then
      raise exception 'Quem pausou foi a LN. Abra um chamado';
    end if;
  end if;
  return new;
end $$;
create trigger regra before insert or update or delete on agentes for each row execute function regra_agente();

-- O que falta para entrar no ar (vazio = pode)
create or replace function porque_nao_vai_ao_ar(_implantacao uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare _i implantacoes; _a agentes; _v uuid; _falta int;
begin
  select * into _i from implantacoes where id = _implantacao;
  if _i.id is null or (eu_id() is not null and not sou_interno()) then return 'Essa implantação não existe'; end if;
  select count(*) into _falta from jsonb_array_elements(_i.checklist) c where not (c ->> 'feito')::boolean;
  if _falta > 0 then return format('Falta %s do checklist', _falta); end if;
  if coalesce(_i.homologacao ->> 'situacao', '') <> 'aprovada' then return 'Falta o cliente aprovar no portal'; end if;
  select * into _a from agentes where id = _i.agente_id;
  if _a.id is not null and not _a.externo and _a.versao = 0 then
    select id into _v from versoes_agente where agente_id = _a.id and situacao = 'rascunho';
    if _v is null then return 'O agente ainda não tem uma versão'; end if;
    return porque_nao_publica(_v);
  end if;
  return null;
end $$;

create or replace function regra_implantacao() returns trigger
language plpgsql set search_path = public as $$
declare _nao text;
begin
  if tg_op = 'DELETE' then raise exception 'Implantação não é apagada'; end if;
  if new.homologacao is distinct from old.homologacao and coalesce(new.homologacao ->> 'situacao', '') in ('aprovada', 'ajustes') then
    if not cliente_pode(new.conta_id, 'admin_cliente') or old.etapa <> 'homologar' then raise exception 'Só o cliente aprova o agente, pelo portal dele'; end if;
    new.homologacao := new.homologacao || jsonb_build_object('por', (select nome from membros where id = eu_id()), 'quando', now()); -- quem e quando não vêm da tela
  end if;
  if pelo_navegador() then
    if not sou_interno() and not colunas_mudadas(to_jsonb(old), to_jsonb(new)) <@ array['homologacao'] then raise exception 'Quem cuida da implantação é a LN'; end if;
    if new.etapa = 'publicado' and old.etapa <> 'publicado' then raise exception 'Para entrar no ar, use colocar no ar'; end if;
  elsif new.etapa = 'publicado' and old.etapa <> 'publicado' then
    _nao := porque_nao_vai_ao_ar(old.id);
    if _nao is not null then raise exception '%', _nao; end if;
  end if;
  return new;
end $$;
create trigger regra before update or delete on implantacoes for each row execute function regra_implantacao();

create or replace function colocar_no_ar(_implantacao uuid) returns void
language plpgsql security definer set search_path = public as $$
declare _i implantacoes; _v uuid;
begin
  select * into _i from implantacoes where id = _implantacao for update;
  if not (sou_interno() and alcanca(meu_nivel('implantacoes', 'editar'), coalesce(_i.responsavel_id, dono_da_conta(_i.conta_id)))) then raise exception 'Você não cuida desta implantação'; end if;
  update implantacoes set etapa = 'publicado', publicada_em = current_date,
    piloto = case when piloto is null then null else piloto || jsonb_build_object('inicio', current_date, 'fim', current_date + coalesce((piloto ->> 'dias')::int, 30)) end
   where id = _implantacao;
  select id into _v from versoes_agente where agente_id = _i.agente_id and situacao = 'rascunho';
  if _v is not null and (select versao from agentes where id = _i.agente_id) = 0 then perform trocar_versao(_v, 'Primeira versão'); end if;
  update agentes set status = 'ativo', pausado_por = null where id = _i.agente_id and status in ('rascunho', 'teste'); -- melhoria em agente pausado não religa
end $$;

-- Chave nova: aparece uma vez só. A antiga para de valer na hora.
create or replace function resumir_chave(_chave text) returns text language sql immutable as $$ select encode(sha256(convert_to(_chave, 'UTF8')), 'hex') $$;
create or replace function trocar_chave(_agente uuid) returns text
language plpgsql security definer set search_path = public as $$
declare _a agentes; _nova text := 'agt_live_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select * into _a from agentes where id = _agente;
  if not ln_pode('agentes', 'editar', _a.conta_id) or meu_campo('agentes.chave') < 3 then raise exception 'Você não troca a chave deste agente'; end if;
  update agentes set chave_hash = resumir_chave(_nova), chave_trocada_em = now() where id = _agente;
  return _nova;
end $$;

-- =====================================================================
-- 4. Conversas: uma pessoa assume, o agente cala
-- =====================================================================
create table modelos_mensagem (                    -- mensagens aprovadas pela Meta, para fora das 24 horas
  id uuid primary key default gen_random_uuid(), conta_id uuid not null references contas(id),
  nome text not null, categoria text not null check (categoria in ('utilidade', 'marketing')), texto text not null,
  situacao text not null default 'em_analise' check (situacao in ('em_analise', 'aprovado', 'reprovado')), unique (id, conta_id)
);
create table respostas_prontas (
  id uuid primary key default gen_random_uuid(), conta_id uuid not null references contas(id), titulo text not null, texto text not null
);
create table conversas (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid not null,
  conversa_externa text,                           -- o número dela no sistema do agente
  pessoa text not null default 'Sem nome', telefone text, -- telefone: campo sensível
  canal text not null check (canal in ('whatsapp', 'site', 'crm')),
  situacao text not null default 'agente' check (situacao in ('agente', 'esperando', 'pessoa', 'encerrada')),
  motivo text check (motivo in ('pediu_pessoa', 'nao_soube', 'assunto_sensivel', 'reclamacao', 'limite', 'erro')),
  assumida_por uuid references membros(id), contato_id uuid,
  iniciada_em timestamptz not null default now(), ultima_em timestamptz not null default now(),
  ultima_do_cliente_em timestamptz,                -- abre a janela de 24 horas
  transferida_em timestamptz, autorizou timestamptz, pediu_parar timestamptz,
  nota int check (nota between 1 and 5),
  unique (id, conta_id), unique (agente_id, conversa_externa),
  check ((situacao = 'pessoa') = (assumida_por is not null)),
  foreign key (agente_id, conta_id) references agentes(id, conta_id),
  foreign key (contato_id, conta_id) references contatos(id, conta_id)
);
create index conversas_conta on conversas (conta_id, situacao, ultima_em);
create table falas (
  id bigint generated always as identity primary key,
  conta_id uuid not null references contas(id), conversa_id uuid not null,
  de text not null check (de in ('cliente', 'agente', 'pessoa', 'nota', 'sistema')),
  autor_id uuid references membros(id), autor text not null default '',
  texto text not null, tipo text not null default 'texto' check (tipo in ('texto', 'audio', 'imagem')),
  modelo_msg_id uuid, chave_unica text, quando timestamptz not null default now(),
  unique (conversa_id, chave_unica),
  foreign key (conversa_id, conta_id) references conversas(id, conta_id) on delete cascade,
  foreign key (modelo_msg_id, conta_id) references modelos_mensagem(id, conta_id)
);
create index falas_conversa on falas (conversa_id, quando);

-- Vazio = pode mandar. Senão, o motivo.
create or replace function porque_nao_envia(_conversa uuid, _modelo uuid default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare _c conversas; _aberta boolean;
begin
  select * into _c from conversas where id = _conversa;
  if _c.id is null or (eu_id() is not null and not (ln_pode('conversas', 'ler', _c.conta_id) or coalesce(_c.conta_id = minha_conta(), false))) then return 'Essa conversa não existe'; end if;
  _aberta := _c.canal <> 'whatsapp' or coalesce(_c.ultima_do_cliente_em > now() - interval '24 hours', false);
  if _c.pediu_parar is not null then return 'A pessoa pediu para não receber mais mensagem'; end if;
  if _modelo is null then return case when _aberta then null else 'Passaram 24 horas da última mensagem da pessoa. O WhatsApp só aceita mensagem com modelo aprovado' end; end if;
  if (select situacao from modelos_mensagem where id = _modelo) is distinct from 'aprovado' then return 'A Meta ainda não aprovou esta mensagem'; end if;
  return case when _aberta or _c.autorizou is not null then null else 'Esta pessoa ainda não autorizou receber mensagem nossa' end;
end $$;

-- Só o prazo de guarda apaga conversa. A tarefa diária liga este aviso só para ela.
create or replace function na_guarda() returns boolean language sql stable as $$ select coalesce(current_setting('ln.guarda', true), '') = 'sim' and not pelo_navegador() $$;

create or replace function regra_conversa() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if na_guarda() then return old; end if;
    raise exception 'Conversa não é apagada na mão. Ela sai sozinha no prazo de guarda';
  end if;
  if old.pediu_parar is not null and new.pediu_parar is null then raise exception 'Só a própria pessoa volta a aceitar mensagem'; end if;
  if pelo_navegador() then
    if not colunas_mudadas(to_jsonb(old), to_jsonb(new)) <@ array['situacao', 'assumida_por'] then raise exception 'Isso é escrito pelo sistema'; end if;
    if new.situacao = 'pessoa' and new.assumida_por is distinct from eu_id() and new.assumida_por is distinct from old.assumida_por then raise exception 'Cada um assume a conversa para si'; end if;
    if new.situacao = 'esperando' and old.situacao <> 'esperando' then raise exception 'Quem passa para a espera é o agente'; end if;
  end if;
  return new;
end $$;
create trigger regra before update or delete on conversas for each row execute function regra_conversa();

create or replace function regra_fala() returns trigger
language plpgsql set search_path = public as $$
declare _c record; _nao text;
begin
  if tg_op <> 'INSERT' then
    if tg_op = 'DELETE' and na_guarda() then return old; end if;
    raise exception 'Mensagem enviada não muda nem some';
  end if;
  select id, conta_id, assumida_por into _c from conversas where id = new.conversa_id;
  if _c.id is null then raise exception 'Essa conversa não existe'; end if;
  new.conta_id := _c.conta_id;
  if pelo_navegador() then
    if new.de not in ('pessoa', 'nota') then raise exception 'Ninguém escreve em nome de outra pessoa'; end if;
    new.autor_id := eu_id(); new.quando := now(); new.chave_unica := null;
    new.autor := (select nome from membros where id = eu_id());
    if new.de = 'pessoa' then
      if _c.assumida_por is distinct from eu_id() then raise exception 'Assuma a conversa antes de responder'; end if;
      _nao := porque_nao_envia(_c.id, new.modelo_msg_id);
      if _nao is not null then raise exception '%', _nao; end if;
    end if;
  end if;
  return new;
end $$;
create trigger regra before insert or update or delete on falas for each row execute function regra_fala();
create or replace function depois_da_fala() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update conversas set ultima_em = greatest(ultima_em, new.quando), ultima_do_cliente_em = case when new.de = 'cliente' then greatest(coalesce(ultima_do_cliente_em, new.quando), new.quando) else ultima_do_cliente_em end where id = new.conversa_id;
  return null;
end $$;
create trigger depois after insert on falas for each row execute function depois_da_fala();
create or replace function e_cliente(_membro uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from membros where id = _membro and tipo = 'cliente') $$;

-- =====================================================================
-- 5. Execuções e fila de erros: nada se perde nem se repete
-- =====================================================================
create table execucoes (
  id bigint generated always as identity primary key,
  conta_id uuid not null references contas(id), agente_id uuid not null,
  chave_unica text not null, conversa text, quando timestamptz not null default now(),
  versao int not null, modelo text not null,
  tokens_entrada int not null default 0, tokens_cache int not null default 0, tokens_saida int not null default 0, mensagens_whatsapp int not null default 0,
  custo numeric(12,6) not null default 0,          -- campo sensível, calculado aqui
  duracao_ms int not null default 0,
  resultado text not null check (resultado in ('respondida', 'transferida', 'recusada', 'erro')), ferramentas text[] not null default '{}',
  unique (agente_id, chave_unica),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create index execucoes_conta on execucoes (conta_id, quando);
create index execucoes_conversa on execucoes (agente_id, conversa);

create table eventos_fila (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid,
  tipo text not null check (tipo in ('mensagem_recebida', 'enviar_mensagem', 'consultar_agenda', 'lembrete', 'cobranca')),
  chave_unica text not null, detalhe text not null default '', carga jsonb not null default '{}',
  situacao text not null default 'novo' check (situacao in ('novo', 'tentando', 'resolvido', 'parado', 'descartado')),
  tentativas int not null default 0, repetidos int not null default 0,
  proxima_em timestamptz not null default now(), pego_ate timestamptz, erro text,
  criado_em timestamptz not null default now(), resolvido_por uuid references membros(id),
  unique (tipo, chave_unica),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create index eventos_pegar on eventos_fila (proxima_em) where situacao in ('novo', 'tentando');

-- Chegou um aviso. Devolve true só na primeira vez.
create or replace function receber_evento(_tipo text, _chave text, _conta uuid, _agente uuid, _carga jsonb, _detalhe text default '') returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into eventos_fila (tipo, chave_unica, conta_id, agente_id, carga, detalhe) values (_tipo, _chave, _conta, _agente, _carga, _detalhe) on conflict (tipo, chave_unica) do nothing;
  if found then return true; end if;
  update eventos_fila set repetidos = repetidos + 1 where tipo = _tipo and chave_unica = _chave;
  return false;
end $$;
-- Dois trabalhadores nunca pegam o mesmo. Se um morrer no meio, em 2 minutos outro pega.
create or replace function pegar_eventos(_quantos int default 10) returns setof eventos_fila
language sql security definer set search_path = public as $$
  update eventos_fila set situacao = 'tentando', tentativas = tentativas + 1, pego_ate = now() + interval '2 minutes'
   where id in (select id from eventos_fila where situacao in ('novo', 'tentando') and proxima_em <= now() and coalesce(pego_ate, '-infinity') < now()
                 order by proxima_em limit _quantos for update skip locked)
  returning *
$$;
create or replace function evento_feito(_id uuid) returns void
language sql security definer set search_path = public as $$ update eventos_fila set situacao = 'resolvido', erro = null, pego_ate = null where id = _id $$;
-- Espera cada vez maior: 1, 5, 15 e 60 minutos. Na quinta falha, para e espera alguém olhar.
create or replace function evento_falhou(_id uuid, _erro text) returns text
language plpgsql security definer set search_path = public as $$
declare _e eventos_fila;
begin
  update eventos_fila set erro = left(_erro, 500), pego_ate = null, situacao = case when tentativas >= 5 then 'parado' else 'tentando' end,
         proxima_em = now() + (array[1, 5, 15, 60, 60])[least(greatest(tentativas, 1), 5)] * interval '1 minute'
   where id = _id returning * into _e;
  if _e.situacao = 'parado' and _e.agente_id is not null then perform abrir_incidente(_e.conta_id, _e.agente_id, 'erro', left(_erro, 300), 'evento:' || _e.id); end if;
  return _e.situacao;
end $$;

-- Falha grave vira incidente. O mesmo tipo de falha, ainda aberto e do mesmo dia, soma no que já existe.
create or replace function abrir_incidente(_conta uuid, _agente uuid, _tipo text, _descricao text, _chave text) returns uuid
language plpgsql security definer set search_path = public as $$
declare _i incidentes;
begin
  perform 1 from agentes where id = _agente for update;     -- dois avisos juntos não abrem dois
  select * into _i from incidentes where agente_id = _agente and _chave = any(chaves) limit 1;
  if _i.id is not null then return _i.id; end if;
  select * into _i from incidentes where agente_id = _agente and tipo = _tipo and not resolvido and quando > now() - interval '1 day' order by quando desc limit 1;
  if _i.id is null then insert into incidentes (conta_id, agente_id, tipo, descricao, chaves) values (_conta, _agente, _tipo, _descricao, array[_chave]) returning * into _i;
  else update incidentes set vezes = vezes + 1, chaves = (chaves || _chave)[greatest(cardinality(chaves) - 98, 1):] where id = _i.id; end if;
  return _i.id;
end $$;

create or replace function regra_incidente() returns trigger language plpgsql set search_path = public as $$
begin
  if old.resolvido then raise exception 'Incidente resolvido não muda. Se voltou, registre outro'; end if;
  if old.aviso is not null and new.aviso is distinct from old.aviso then raise exception 'O aviso que o cliente já leu não muda'; end if;
  new.avisado_em := case when new.aviso is null then null else coalesce(old.avisado_em, now()) end;
  new.resolvido_em := case when new.resolvido then now() end;
  if new.resolvido and btrim(coalesce(new.correcao, '')) = '' then raise exception 'Escreva o que foi corrigido antes de resolver'; end if;
  return new;
end $$;
create trigger regra before update on incidentes for each row execute function regra_incidente();
-- Da falha, o cliente lê só o aviso escrito para ele
create view v_avisos as select id, conta_id, agente_id, aviso, avisado_em, resolvido, resolvido_em from incidentes where aviso is not null and (conta_id = minha_conta() or ln_pode('incidentes', 'ler', conta_id));
create or replace function resolver_evento(_id uuid, _acao text) returns void
language plpgsql security definer set search_path = public as $$
declare _e eventos_fila;
begin
  select * into _e from eventos_fila where id = _id for update;
  if not ln_pode('execucoes', 'editar', _e.conta_id) then raise exception 'Você não mexe na fila de erros'; end if;
  if _e.situacao not in ('parado', 'tentando') then raise exception 'Este já foi resolvido'; end if;
  if _acao = 'tentar' then update eventos_fila set situacao = 'tentando', tentativas = 0, proxima_em = now(), pego_ate = null, resolvido_por = eu_id() where id = _id;
  elsif _acao = 'descartar' then update eventos_fila set situacao = 'descartado', resolvido_por = eu_id() where id = _id;
  else raise exception 'Ação desconhecida'; end if;
end $$;

-- =====================================================================
-- 6. Agenda: quem calcula horário é o banco, nunca a IA
-- =====================================================================
create table agendas (
  conta_id uuid primary key references contas(id), agente_id uuid,
  fuso text not null default 'America/Sao_Paulo',
  passo_min int not null default 30 check (passo_min between 5 and 240), folga_min int not null default 0 check (folga_min between 0 and 240),
  antecedencia_horas int not null default 2 check (antecedencia_horas >= 0), ate_dias int not null default 60 check (ate_dias between 1 and 365),
  segura_min int not null default 10 check (segura_min between 1 and 60), cancelar_horas int not null default 24 check (cancelar_horas >= 0), lembrete_horas int not null default 24,
  politica text not null default '', fora_do_ar boolean not null default false,
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create table servicos_agenda (
  id uuid primary key default gen_random_uuid(), conta_id uuid not null references agendas(conta_id),
  nome text not null, duracao_min int not null check (duracao_min between 5 and 720), preco numeric(10,2), ativo boolean not null default true, unique (id, conta_id)
);
create table profissionais_agenda (
  id uuid primary key default gen_random_uuid(), conta_id uuid not null references agendas(conta_id),
  nome text not null, unidade text not null default '', ativo boolean not null default true, unique (id, conta_id)
);
create table profissional_servicos (
  conta_id uuid not null, profissional_id uuid not null, servico_id uuid not null, primary key (profissional_id, servico_id),
  foreign key (profissional_id, conta_id) references profissionais_agenda(id, conta_id) on delete cascade, foreign key (servico_id, conta_id) references servicos_agenda(id, conta_id) on delete cascade
);
create table horarios_profissional (
  id uuid primary key default gen_random_uuid(), conta_id uuid not null, profissional_id uuid not null,
  dia int not null check (dia between 0 and 6),    -- 0 = domingo
  de time not null, ate time not null check (ate > de),
  foreign key (profissional_id, conta_id) references profissionais_agenda(id, conta_id) on delete cascade
);
create table feriados_agenda (conta_id uuid not null references agendas(conta_id), data date not null, nome text not null, primary key (conta_id, data));
create table agendamentos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references agendas(conta_id), servico_id uuid not null, profissional_id uuid not null,
  pessoa text not null, telefone text, contato_id uuid, conversa_id uuid, -- telefone: campo sensível
  inicio timestamptz not null, fim timestamptz not null check (fim > inicio),
  status text not null default 'marcado' check (status in ('reservado', 'marcado', 'confirmado', 'atendido', 'faltou', 'cancelado')),
  segura_ate timestamptz, origem text not null default 'pessoa' check (origem in ('agente', 'pessoa')),
  remarcacoes int not null default 0, da_espera boolean not null default false, lembrete_em timestamptz,
  criado_em timestamptz not null default now(), unique (id, conta_id),
  check ((status = 'reservado') = (segura_ate is not null)),
  foreign key (servico_id, conta_id) references servicos_agenda(id, conta_id), foreign key (profissional_id, conta_id) references profissionais_agenda(id, conta_id),
  foreign key (contato_id, conta_id) references contatos(id, conta_id),
  -- A trava de verdade: o banco recusa dois no mesmo horário mesmo se os pedidos chegarem no mesmo instante
  constraint sem_dois_no_mesmo_horario exclude using gist (profissional_id with =, tstzrange(inicio, fim) with &&) where (status <> 'cancelado')
);
create index agendamentos_dia on agendamentos (conta_id, inicio);
create table esperas_agenda (
  id uuid primary key default gen_random_uuid(), conta_id uuid not null references agendas(conta_id), servico_id uuid not null, profissional_id uuid,
  pessoa text not null, telefone text, periodo text not null default 'qualquer' check (periodo in ('manha', 'tarde', 'qualquer')),
  situacao text not null default 'esperando' check (situacao in ('esperando', 'encaixado', 'desistiu')), criado_em timestamptz not null default now(),
  foreign key (servico_id, conta_id) references servicos_agenda(id, conta_id), foreign key (profissional_id, conta_id) references profissionais_agenda(id, conta_id)
);

-- Reserva que venceu solta o horário
create or replace function soltar_reservas(_conta uuid, _menos uuid default null) returns void
language sql security definer set search_path = public as $$
  update agendamentos set status = 'cancelado', segura_ate = null where conta_id = _conta and status = 'reservado' and segura_ate < now() and id is distinct from _menos
$$;

create or replace function regra_agendamento() returns trigger
language plpgsql set search_path = public as $$
declare _g agendas; _local timestamp; _dur int; _folga interval;
begin
  if tg_op = 'DELETE' then
    if na_guarda() then return old; end if;
    raise exception 'Horário não é apagado, só cancelado';
  end if;
  if new.status <> 'reservado' then new.segura_ate := null; end if;
  if tg_op = 'UPDATE' then
    if pelo_navegador() and (new.conta_id, new.origem, new.criado_em) is distinct from (old.conta_id, old.origem, old.criado_em) then raise exception 'Isso é escrito pelo sistema'; end if;
    if (new.inicio, new.profissional_id, new.servico_id) is not distinct from (old.inicio, old.profissional_id, old.servico_id) and (new.status = 'cancelado' or old.status <> 'cancelado') then new.fim := old.fim; return new; end if;
    if new.inicio <> old.inicio and new.status <> 'cancelado' then new.remarcacoes := old.remarcacoes + 1; new.lembrete_em := null; end if;
  elsif pelo_navegador() then new.origem := 'pessoa'; new.criado_em := now(); new.remarcacoes := 0;
  end if;
  if new.status = 'cancelado' then return new; end if;
  select * into _g from agendas where conta_id = new.conta_id;
  select duracao_min into _dur from servicos_agenda where id = new.servico_id and conta_id = new.conta_id and ativo;
  if _dur is null or not exists (select 1 from profissional_servicos where profissional_id = new.profissional_id and servico_id = new.servico_id) then raise exception 'Esse profissional não faz esse serviço'; end if;
  new.fim := new.inicio + _dur * interval '1 minute';          -- a duração vem do serviço, não de quem pediu
  _local := new.inicio at time zone _g.fuso;
  if exists (select 1 from feriados_agenda where conta_id = new.conta_id and data = _local::date) then raise exception 'É feriado nessa data'; end if;
  if not exists (select 1 from horarios_profissional h where h.profissional_id = new.profissional_id and h.dia = extract(dow from _local)::int
                   and _local >= _local::date + h.de and _local + _dur * interval '1 minute' <= _local::date + h.ate) then raise exception 'O profissional não atende nesse horário'; end if;
  if new.inicio < now() then raise exception 'Esse horário já passou'; end if;
  perform soltar_reservas(new.conta_id, new.id);
  if exists (select 1 from agendamentos x where x.profissional_id = new.profissional_id and x.id <> new.id and x.status <> 'cancelado' and tstzrange(x.inicio, x.fim) && tstzrange(new.inicio, new.fim)) then raise exception 'Horário ocupado. Já tem alguém marcado'; end if;
  if new.origem = 'agente' and not pelo_navegador() then                                 -- a equipe marca em cima da hora; o agente, não
    if _g.fora_do_ar then raise exception 'A agenda está fora do ar. Anote o pedido e chame uma pessoa'; end if;
    if new.inicio < now() + _g.antecedencia_horas * interval '1 hour' then raise exception 'Só dá para marcar com % horas de antecedência', _g.antecedencia_horas; end if;
    _folga := _g.folga_min * interval '1 minute';
    if _g.folga_min > 0 and exists (select 1 from agendamentos x where x.profissional_id = new.profissional_id and x.id <> new.id and x.status <> 'cancelado' and tstzrange(x.inicio - _folga, x.fim + _folga) && tstzrange(new.inicio, new.fim)) then raise exception 'Horário ocupado'; end if;
  end if;
  return new;
end $$;
create trigger regra before insert or update or delete on agendamentos for each row execute function regra_agendamento();

create or replace function calcular_horarios(_conta uuid, _servico uuid, _de date, _ate date, _profissional uuid, _periodo text, _limite int)
returns table (inicio timestamptz, fim timestamptz, profissional_id uuid)
language sql stable security definer set search_path = public as $$
  with g as (select *, (now() at time zone fuso)::date as hoje from agendas where conta_id = _conta and not fora_do_ar),
       s as (select duracao_min * interval '1 minute' as dura from servicos_agenda where id = _servico and conta_id = _conta and ativo),
       dias as (select d::date as d from g, generate_series(greatest(coalesce(_de, g.hoje), g.hoje)::timestamp, least(coalesce(_ate, g.hoje + g.ate_dias), g.hoje + g.ate_dias)::timestamp, interval '1 day') d
                 where not exists (select 1 from feriados_agenda f where f.conta_id = _conta and f.data = d::date)),
       vagas as (select (t at time zone g.fuso) as i, ((t + s.dura) at time zone g.fuso) as f, h.profissional_id as p
                   from g cross join s cross join dias
                   join horarios_profissional h on h.conta_id = _conta and h.dia = extract(dow from dias.d)::int
                   join profissional_servicos ps on ps.profissional_id = h.profissional_id and ps.servico_id = _servico
                   join profissionais_agenda pr on pr.id = h.profissional_id and pr.ativo
                   cross join lateral generate_series(dias.d + h.de, dias.d + h.ate - s.dura, g.passo_min * interval '1 minute') t
                  where (_profissional is null or h.profissional_id = _profissional) and (coalesce(_periodo, 'qualquer') = 'qualquer' or (_periodo = 'manha') = (t::time < '12:00')))
  select v.i, v.f, v.p from vagas v cross join g
   where v.i >= now() + g.antecedencia_horas * interval '1 hour'
     and not exists (select 1 from agendamentos x where x.profissional_id = v.p and x.status <> 'cancelado' and (x.status <> 'reservado' or x.segura_ate > now())
                       and tstzrange(x.inicio, x.fim) && tstzrange(v.i - g.folga_min * interval '1 minute', v.f + g.folga_min * interval '1 minute'))
   order by v.i, v.p limit _limite
$$;
-- Para as telas da LN e do cliente
create or replace function horarios_livres(_conta uuid, _servico uuid, _de date default null, _ate date default null, _profissional uuid default null, _periodo text default 'qualquer', _limite int default 200)
returns table (inicio timestamptz, fim timestamptz, profissional_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (ln_pode('agendas', 'ler', _conta) or coalesce(_conta = minha_conta(), false)) then raise exception 'Você não vê esta agenda'; end if;
  return query select * from calcular_horarios(_conta, _servico, _de, _ate, _profissional, _periodo, least(_limite, 500));
end $$;

-- =====================================================================
-- 7. Auditor, fornecedores e prazo de guarda
-- =====================================================================
create table avaliacoes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid not null, conversa_id uuid references conversas(id) on delete set null,
  nota int not null check (nota between 1 and 5), achados text[] not null default '{}',
  sugestao jsonb,                                  -- {"titulo":"...","texto":"...","pergunta":"..."}
  situacao text not null default 'nova' check (situacao in ('nova', 'aprovada', 'descartada')),
  criada_em timestamptz not null default now(), revisada_por uuid references membros(id),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
-- O auditor só sugere. Aprovar leva para o rascunho e cria o teste; no ar, só publicando.
create or replace function revisar_avaliacao(_id uuid, _aprovar boolean, _texto text default null) returns void
language plpgsql security definer set search_path = public as $$
declare _a avaliacoes; _v versoes_agente; _item jsonb;
begin
  select * into _a from avaliacoes where id = _id for update;
  if not ln_pode('avaliacoes', 'editar', _a.conta_id) then raise exception 'Você não revisa o auditor'; end if;
  if _a.situacao <> 'nova' then raise exception 'Esta já foi revisada'; end if;
  update avaliacoes set situacao = case when _aprovar then 'aprovada' else 'descartada' end, revisada_por = eu_id() where id = _id;
  if not _aprovar or _a.sugestao is null or (select externo from agentes where id = _a.agente_id) then return; end if;
  if coalesce(trim(_texto), '') = '' then raise exception 'Escreva a resposta certa antes de aprovar'; end if;
  _item := jsonb_build_object('titulo', _a.sugestao ->> 'titulo', 'texto', _texto);
  select * into _v from versoes_agente where agente_id = _a.agente_id and situacao in ('rascunho', 'publicada') order by situacao = 'rascunho' desc limit 1;
  if _v.situacao = 'rascunho' then update versoes_agente set base = base || _item where id = _v.id;
  elsif _v.id is not null then
    insert into versoes_agente (conta_id, agente_id, numero, instrucoes, tom, modelo, horario, transferir, ferramentas, base, autor_id, motivo)
    values (_v.conta_id, _v.agente_id, 1, _v.instrucoes, _v.tom, _v.modelo, _v.horario, _v.transferir, _v.ferramentas, _v.base || _item, eu_id(), 'Sugestão do auditor');
  end if;
  insert into testes_agente (conta_id, agente_id, pergunta, espera) values (_a.conta_id, _a.agente_id, _a.sugestao ->> 'pergunta', 'responder');
end $$;

create table fornecedores (                        -- quem mais recebe os dados (LGPD). Aparece no portal.
  id uuid primary key default gen_random_uuid(), nome text not null unique, para_que text not null, dados text not null, onde text not null,
  situacao text not null default 'previsto' check (situacao in ('em_uso', 'previsto'))
);

-- Tarefa diária (pg_cron): apaga o que passou do prazo de cada empresa. Contrato, fatura, consumo e auditoria ficam.
create or replace function apagar_vencidos() returns jsonb
language plpgsql security definer set search_path = public as $$
declare _c record; _conv int; _exec int; _total int := 0; _limite timestamptz;
begin
  perform set_config('ln.guarda', 'sim', true);
  for _c in select id, coalesce(guarda_dias, (select (agentes ->> 'guarda_dias')::int from configuracoes where id = 1), 180) as dias from contas loop
    _limite := now() - _c.dias * interval '1 day';
    delete from conversas where conta_id = _c.id and ultima_em < _limite; get diagnostics _conv = row_count;
    delete from execucoes where conta_id = _c.id and quando < _limite; get diagnostics _exec = row_count;
    delete from eventos_fila where conta_id = _c.id and criado_em < _limite and situacao in ('resolvido', 'descartado');
    if _conv + _exec > 0 then
      insert into auditoria (conta_id, acao, detalhe) values (_c.id, 'Prazo de guarda: dados apagados', format('%s conversas e %s execuções com mais de %s dias', _conv, _exec, _c.dias));
      _total := _total + _conv + _exec;
    end if;
  end loop;
  perform set_config('ln.guarda', '', true);
  return jsonb_build_object('apagados', _total);
end $$;
-- No Supabase, depois de ligar a extensão pg_cron:  select cron.schedule('guarda', '17 6 * * *', 'select apagar_vencidos()');

-- O cliente leva tudo que é dele, em um arquivo só
create or replace function exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare _c uuid := minha_conta();
begin
  if meu_papel() is distinct from 'admin_cliente' then raise exception 'Só o administrador da empresa baixa os dados'; end if;
  insert into auditoria (conta_id, quem, categoria, acao) values (_c, eu_id(), 'acesso', 'Baixou todos os dados da empresa');
  return jsonb_build_object(
    'exportado_em', now(),
    'contatos', (select coalesce(jsonb_agg(to_jsonb(x) - 'chave_unica'), '[]') from contatos x where conta_id = _c),
    'vendas', (select coalesce(jsonb_agg(to_jsonb(x) - 'chave_unica'), '[]') from vendas x where conta_id = _c),
    'conversas', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object('mensagens', (select coalesce(jsonb_agg(jsonb_build_object('de', f.de, 'autor', f.autor, 'texto', f.texto, 'quando', f.quando) order by f.quando), '[]') from falas f where f.conversa_id = x.id and (f.de <> 'nota' or e_cliente(f.autor_id))))), '[]') from conversas x where conta_id = _c),
    'horarios', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from agendamentos x where conta_id = _c),
    'caixa', (select coalesce(jsonb_agg(to_jsonb(x) - 'chave_unica' order by x.id), '[]') from lancamentos_caixa x where conta_id = _c),
    'achados', (select coalesce(jsonb_agg(to_jsonb(x) - 'chave_unica'), '[]') from achados x where conta_id = _c));
end $$;

-- =====================================================================
-- 8. Da venda à fatura: o servidor escreve, a tela só pede
-- =====================================================================
create or replace function criar_do_modelo(_conta uuid, _contrato uuid, _plano text, _modelo text, _nome text default null, _piloto jsonb default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare _m modelos_agente; _p planos; _agente uuid; _n text;
begin
  select * into _m from modelos_agente where id = _modelo; select * into _p from planos where id = _plano;
  _n := coalesce(_nome, _m.nome, _p.nome);
  insert into agentes (conta_id, contrato_id, plano_id, modelo_id, nome, canal, limite_gasto, chave_hash)
  values (_conta, _contrato, _plano, _m.id, _n, case when _p.whatsapp then 'whatsapp' else 'crm' end, coalesce((select (agentes ->> 'limite_padrao')::numeric from configuracoes where id = 1), 150), resumir_chave(gen_random_uuid()::text || gen_random_uuid()::text)) returning id into _agente;
  insert into versoes_agente (conta_id, agente_id, numero, instrucoes, ferramentas, motivo, autor_id)
  values (_conta, _agente, 1, coalesce(_m.instrucoes, 'Descreva aqui o que o agente faz.'), coalesce(_m.ferramentas, '{chamar_pessoa}'), 'Primeira versão', eu_id());
  insert into testes_agente (conta_id, agente_id, pergunta, espera, deve)
  select _conta, _agente, t ->> 'pergunta', t ->> 'espera', array(select jsonb_array_elements_text(coalesce(t -> 'deve', '[]'))) from jsonb_array_elements(coalesce(_m.testes, '[]')) t;
  insert into implantacoes (conta_id, agente_id, titulo, checklist, acompanhamento, piloto, prazo)
  values (_conta, _agente, _n || ': ' || (select nome from contas where id = _conta),
          (select jsonb_agg(jsonb_build_object('item', x, 'feito', false)) from unnest(coalesce(_m.checklist, array['Contrato e anexo assinados', 'Base de conhecimento preenchida', 'Regra de quando chamar uma pessoa combinada'])) x),
          '[{"dia":1,"item":"Ler todas as conversas do primeiro dia","feito":false},{"dia":3,"item":"Ajustar a base com o que ele não soube","feito":false},{"dia":7,"item":"Mostrar o resultado da semana para o cliente","feito":false}]',
          _piloto, current_date + coalesce(_m.prazo_dias, 15));
  return _agente;
end $$;

-- O cliente aceitou: nasce a conta (se não existir), os contratos para assinar e cada agente em rascunho
create or replace function aceitar_proposta(_proposta uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare _p propostas; _o oportunidades; _conta uuid; _ct uuid; _item jsonb; _pl planos; _m modelos_agente; _k int; _cobrou boolean := false; _total numeric := 0;
begin
  select * into _p from propostas where id = _proposta for update;
  if not alcanca(meu_nivel('propostas', 'editar'), _p.dono_id) then raise exception 'Esta proposta não é sua'; end if;
  if _p.status <> 'enviada' then raise exception 'Só dá para aceitar uma proposta enviada'; end if;
  select * into _o from oportunidades where id = _p.oportunidade_id for update;
  _conta := _o.conta_id;
  if _conta is null then
    insert into contas (nome, tipo, status, desconto, dono_id) values (_o.empresa, 'cliente', 'negociacao', _p.desconto, _o.dono_id) returning id into _conta;
    insert into contratos (conta_id, tipo, titulo, status, desconto) values (_conta, 'mestre', 'Contrato-mestre (serviço, LGPD, nível de serviço)', 'enviado', _p.desconto);
  end if;
  for _item in select * from jsonb_array_elements(_p.itens) loop
    select * into _pl from planos where id = _item ->> 'plano_id';
    if _pl.id is null then raise exception 'Plano desconhecido na proposta'; end if;
    select * into _m from modelos_agente where id = _item ->> 'modelo_id';
    for _k in 1 .. greatest(1, coalesce((_item ->> 'qtd')::int, 1)) loop
      insert into contratos (conta_id, tipo, plano_id, titulo, status, valor_mensal, desconto, implantacao)
      values (_conta, 'anexo', _pl.id, 'Anexo: ' || coalesce(_m.nome, _pl.nome), 'enviado', _pl.preco_mensal, _p.desconto, case when not _cobrou and _pl.grupo <> 'CRM' then _p.implantacao end) returning id into _ct;
      _total := _total + _pl.preco_mensal * (1 - _p.desconto);
      if _pl.grupo <> 'CRM' or _pl.id = 'copiloto' then
        perform criar_do_modelo(_conta, _ct, _pl.id, _m.id, null, case when not _cobrou then _p.piloto end);
        _cobrou := true;
      end if;
    end loop;
  end loop;
  if not _cobrou and _p.implantacao > 0 then update contratos set implantacao = _p.implantacao where id = _ct; end if;
  update propostas set status = 'aceita' where id = _proposta;
  update oportunidades set etapa = 'ganha', conta_id = _conta, valor_mensal = _total where id = _o.id;
  return _conta;
end $$;

-- Contratar pelo portal. Preço, desconto e implantação vêm do catálogo.
create or replace function contratar_plano(_plano text, _modelo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare _c contas; _p planos; _m modelos_agente; _ct uuid;
begin
  if meu_papel() is distinct from 'admin_cliente' then raise exception 'Só o administrador da empresa contrata'; end if;
  select * into _c from contas where id = minha_conta();
  select * into _p from planos where id = _plano and ativo and grupo <> 'Sob medida';
  if _p.id is null then raise exception 'Esse plano não está à venda'; end if;
  if _modelo is not null then
    select * into _m from modelos_agente where id = _modelo and situacao = 'pronto' and not interno;
    if _m.id is null then raise exception 'Esse agente ainda não está pronto'; end if;
  end if;
  insert into contratos (conta_id, tipo, plano_id, titulo, status, valor_mensal, desconto, implantacao) values (_c.id, 'anexo', _p.id, 'Anexo: ' || coalesce(_m.nome, _p.nome), 'enviado', _p.preco_mensal, _c.desconto, _m.implantacao) returning id into _ct;
  if _p.grupo <> 'CRM' or _p.id = 'copiloto' then perform criar_do_modelo(_c.id, _ct, _p.id, _m.id); end if;
  return _ct;
end $$;

-- Assinou: marca o item na implantação e ativa a conta. O agente continua fora do ar até o cliente aprovar.
create or replace function apos_assinar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'assinado' and old.status <> 'assinado' then
    update implantacoes i set checklist = (select jsonb_agg(case when c ->> 'item' = 'Contrato e anexo assinados' then c || '{"feito":true}' else c end) from jsonb_array_elements(i.checklist) c)
      from agentes a where a.id = i.agente_id and a.contrato_id = new.id;
    if new.tipo = 'mestre' then update contas set status = 'ativa' where id = new.conta_id and status = 'negociacao'; end if;
  end if;
  return null;
end $$;
create trigger apos_assinar after update on contratos for each row execute function apos_assinar();

-- Mensalidade do mês + implantação (uma vez) + excedente do mês anterior, que já fechou
create or replace function itens_da_fatura(_conta uuid, _competencia char(7)) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare _itens jsonb; _desc numeric; _pct numeric; _mes date := (_competencia || '-01')::date - interval '1 month';
  _nomes text[] := array['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
begin
  select coalesce(jsonb_agg(jsonb_build_object('nome', replace(titulo, 'Anexo: ', ''), 'valor', valor_mensal) order by inicio, titulo), '[]'), coalesce(sum(round(valor_mensal * desconto, 2)), 0), coalesce(max(desconto), 0)
    into _itens, _desc, _pct from contratos where conta_id = _conta and tipo = 'anexo' and status = 'assinado';
  if _desc > 0 then _itens := _itens || jsonb_build_object('nome', case when _pct = 1 then 'Desconto parceiro fundador 100%' else format('Desconto %s%%', round(_pct * 100)) end, 'valor', -_desc); end if;
  _itens := _itens || (select coalesce(jsonb_agg(jsonb_build_object('nome', 'Implantação (uma vez): ' || replace(titulo, 'Anexo: ', ''), 'valor', implantacao)), '[]')
                         from contratos where conta_id = _conta and tipo = 'anexo' and status = 'assinado' and implantacao > 0 and not implantacao_cobrada);
  if _pct < 1 then
    _itens := _itens || (select coalesce(jsonb_agg(jsonb_build_object('nome', format('Excedente de %s: %s respostas de %s', _nomes[extract(month from _mes)::int], alem, nome), 'valor', round(alem * preco, 2))), '[]') from (
      select a.nome, p.preco_excedente as preco, sum(c.respostas) - p.respostas_incluidas as alem from consumo c join agentes a on a.id = c.agente_id join planos p on p.id = a.plano_id
       where c.conta_id = _conta and c.dia >= _mes and c.dia < _mes + interval '1 month' and p.respostas_incluidas > 0 group by a.id, a.nome, p.preco_excedente, p.respostas_incluidas having sum(c.respostas) > p.respostas_incluidas) x);
  end if;
  return _itens;
end $$;
create or replace function gerar_faturas(_competencia char(7), _vencimento date default current_date + 10) returns int
language plpgsql security definer set search_path = public as $$
declare _c uuid; _itens jsonb; _n int := 0;
begin
  if meu_nivel('faturas', 'criar') = 0 then raise exception 'Você não gera faturas'; end if;
  for _c in select id from contas where tipo <> 'principal' and status = 'ativa' and not exists (select 1 from faturas f where f.conta_id = contas.id and f.competencia = _competencia) loop
    _itens := itens_da_fatura(_c, _competencia);
    insert into faturas (conta_id, competencia, valor, vencimento, itens) values (_c, _competencia, (select coalesce(sum((i ->> 'valor')::numeric), 0) from jsonb_array_elements(_itens) i), _vencimento, _itens);
    update contratos set implantacao_cobrada = true where conta_id = _c and tipo = 'anexo' and status = 'assinado' and implantacao > 0 and not implantacao_cobrada;
    _n := _n + 1;
  end loop;
  return _n;
end $$;

-- =====================================================================
-- 9. Contrato de integração: o que os agentes chamam (docs/contrato-integracao.md)
-- Entra com a chave do agente. A empresa NÃO vai no aviso: sai da chave, então
-- um agente nunca escreve na conta de outro. Tudo pode ser reenviado sem medo.
-- =====================================================================
create or replace function agente_da_chave(_chave text) returns agentes
language plpgsql stable security definer set search_path = public as $$
declare _a agentes;
begin
  if length(coalesce(_chave, '')) >= 30 then select * into _a from agentes where chave_hash = resumir_chave(_chave); end if;
  if _a.id is null then raise exception 'Chave inválida' using errcode = 'PT401'; end if;
  return _a;
end $$;
create or replace function texto_curto(_aviso jsonb, _campo text, _max int default 200) returns text
language sql immutable as $$ select nullif(left(trim(_aviso ->> _campo), _max), '') $$;
create or replace function numero_ate(_aviso jsonb, _campo text, _max bigint) returns bigint
language plpgsql immutable as $$
declare _n numeric;
begin
  _n := coalesce((_aviso ->> _campo)::numeric, 0);
  if _n < 0 or _n > _max or _n <> trunc(_n) then raise exception 'Valor fora do esperado em %', _campo; end if;
  return _n::bigint;
exception when invalid_text_representation then raise exception 'Valor fora do esperado em %', _campo;
end $$;

create or replace function gasto_30_dias(_agente uuid) returns numeric
language sql stable security definer set search_path = public as $$ select coalesce(sum(custo_ia + custo_whatsapp), 0) from consumo where agente_id = _agente and dia > current_date - 30 $$;

create or replace function resposta_ao_agente(_a agentes) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('pode_responder', _a.status in ('ativo', 'teste'), 'motivo', case _a.status when 'pausado' then 'pausado_' || _a.pausado_por when 'rascunho' then 'rascunho' end, 'versao', _a.versao)
$$;

-- Antes de responder: posso trabalhar? Com qual versão?
create or replace function agente_situacao(_chave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _v versoes_agente; _c contas;
begin
  update agentes set ultimo_sinal = now() where id = _a.id;
  select * into _v from versoes_agente where agente_id = _a.id and situacao = 'publicada';
  select * into _c from contas where id = _a.conta_id;
  return resposta_ao_agente(_a) || jsonb_build_object('empresa', _c.nome, 'segmento', _c.segmento, 'canal', _a.canal,
    'aviso', replace(coalesce((select agentes ->> 'aviso_ia' from configuracoes where id = 1), 'Oi! Sou o assistente virtual da {empresa}. Se preferir falar com uma pessoa, é só pedir.'), '{empresa}', _c.nome)) || case when _v.id is null then '{}' else jsonb_build_object('config', jsonb_build_object('instrucoes', _v.instrucoes, 'tom', _v.tom, 'modelo', _v.modelo, 'horario', _v.horario, 'transferir', _v.transferir, 'ferramentas', _v.ferramentas, 'base', _v.base)) end;
end $$;

-- Depois de cada resposta: o que ele fez. O custo é calculado aqui, com os preços da LN.
create or replace function registrar_execucao(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  _a agentes := agente_da_chave(_chave); _cfg jsonb; _p jsonb; _unica text := texto_curto(_aviso, 'chave_unica'); _modelo text := texto_curto(_aviso, 'modelo', 60); _res text := coalesce(texto_curto(_aviso, 'resultado'), 'respondida');
  _ent bigint := numero_ate(_aviso, 'tokens_entrada', 5000000); _cache bigint := numero_ate(_aviso, 'tokens_cache', 5000000); _sai bigint := numero_ate(_aviso, 'tokens_saida', 1000000);
  _msg bigint := numero_ate(_aviso, 'mensagens_whatsapp', 50); _ms bigint := numero_ate(_aviso, 'duracao_ms', 3600000); _ia numeric; _wa numeric; _fuso text; _dia date;
  _conversa text := texto_curto(_aviso, 'conversa'); _nova int; _passou int; _partes jsonb; _x jsonb; _grav bigint;
begin
  if _unica is null then raise exception 'Falta a chave_unica'; end if;
  if _cache > _ent then raise exception 'tokens_cache faz parte de tokens_entrada, não pode ser maior'; end if;
  if _res not in ('respondida', 'transferida', 'recusada', 'erro') then raise exception 'Resultado desconhecido'; end if;
  select agentes into _cfg from configuracoes where id = 1;
  -- Uma resposta pode usar mais de um modelo (o barato entende, o melhor escreve). Cada parte tem o seu preço.
  _partes := case when jsonb_typeof(_aviso -> 'partes') = 'array' and jsonb_array_length(_aviso -> 'partes') between 1 and 20 then _aviso -> 'partes'
                  else jsonb_build_array(jsonb_build_object('modelo', _modelo, 'entrada', _ent, 'cache', _cache, 'saida', _sai)) end;
  if (select (sum(numero_ate(x, 'entrada', 5000000)), sum(numero_ate(x, 'cache', 5000000)), sum(numero_ate(x, 'saida', 1000000))) from jsonb_array_elements(_partes) x) is distinct from (select (_ent::numeric, _cache::numeric, _sai::numeric)) then
    raise exception 'A soma das partes não bate com o total de tokens'; end if;
  _ia := 0;
  for _x in select * from jsonb_array_elements(_partes) loop
    _p := _cfg -> 'precos' -> (case when _x ->> 'modelo' ilike '%haiku%' then 'haiku' else 'sonnet' end);   -- modelo que não conheço conta pelo mais caro
    _grav := numero_ate(_x, 'gravado', 5000000);     -- o que entrou no cache pela primeira vez custa 25% a mais
    if _grav + (_x ->> 'cache')::bigint > (_x ->> 'entrada')::bigint then raise exception 'Cache maior que a entrada'; end if;
    _ia := _ia + (((_x ->> 'entrada')::bigint - (_x ->> 'cache')::bigint) + _grav * 0.25) * (_p ->> 'entrada')::numeric + (_x ->> 'cache')::bigint * (_p ->> 'cache')::numeric + (_x ->> 'saida')::bigint * (_p ->> 'saida')::numeric;
  end loop;
  _ia := _ia / 1000000 * (_cfg ->> 'dolar')::numeric;
  _wa := _msg * (_cfg ->> 'whatsapp')::numeric;
  -- Conversa conta uma vez, na primeira resposta. Se depois passar para uma pessoa, deixa de ser "resolvida sozinha".
  _nova := (_conversa is not null and not exists (select 1 from execucoes where agente_id = _a.id and conversa = _conversa))::int;
  _passou := (_res = 'transferida' and _conversa is not null and not exists (select 1 from execucoes where agente_id = _a.id and conversa = _conversa and resultado = 'transferida'))::int;
  insert into execucoes (conta_id, agente_id, chave_unica, conversa, versao, modelo, tokens_entrada, tokens_cache, tokens_saida, mensagens_whatsapp, custo, duracao_ms, resultado, ferramentas)
  values (_a.conta_id, _a.id, _unica, _conversa, greatest(numero_ate(_aviso, 'versao', 100000), 1), coalesce(_modelo, 'desconhecido'), _ent, _cache, _sai, _msg, _ia + _wa, _ms, _res,
          array(select left(x, 40) from jsonb_array_elements_text(case when jsonb_typeof(_aviso -> 'ferramentas') = 'array' then _aviso -> 'ferramentas' else '[]' end) x limit 20))
  on conflict (agente_id, chave_unica) do nothing;
  if not found then return resposta_ao_agente(_a) || '{"repetida":true}'; end if;       -- já contei esta
  select coalesce((select fuso from agendas where conta_id = _a.conta_id), 'America/Sao_Paulo') into _fuso;
  _dia := (now() at time zone _fuso)::date;
  insert into consumo as c (conta_id, agente_id, dia, respostas, conversas, resolvidas, erros, tokens_entrada, tokens_cache, tokens_saida, mensagens_whatsapp, custo_ia, custo_whatsapp, tempo_ms)
  values (_a.conta_id, _a.id, _dia, 1, _nova, _nova - _passou, (_res = 'erro')::int, _ent, _cache, _sai, _msg, _ia, _wa, _ms)
  on conflict (agente_id, dia) do update set respostas = c.respostas + 1, conversas = c.conversas + excluded.conversas, resolvidas = c.resolvidas + excluded.resolvidas, erros = c.erros + excluded.erros,
     tokens_entrada = c.tokens_entrada + excluded.tokens_entrada, tokens_cache = c.tokens_cache + excluded.tokens_cache, tokens_saida = c.tokens_saida + excluded.tokens_saida, mensagens_whatsapp = c.mensagens_whatsapp + excluded.mensagens_whatsapp,
     custo_ia = c.custo_ia + excluded.custo_ia, custo_whatsapp = c.custo_whatsapp + excluded.custo_whatsapp, tempo_ms = c.tempo_ms + excluded.tempo_ms;
  update agentes set ultimo_sinal = now(), versao = case when externo then greatest(numero_ate(_aviso, 'versao', 100000), 1)::int else versao end where id = _a.id;
  -- Chegou no limite: para sozinho e avisa
  if _a.status = 'ativo' and gasto_30_dias(_a.id) >= _a.limite_gasto then
    update agentes set status = 'pausado', pausado_por = 'limite' where id = _a.id and status = 'ativo';
    insert into auditoria (conta_id, acao, detalhe) values (_a.conta_id, 'Agente parou no limite de gasto', _a.nome);
  end if;
  select * into _a from agentes where id = _a.id;
  return resposta_ao_agente(_a) || '{"repetida":false}';
end $$;

-- Mensagem de uma conversa. A resposta diz quem deve falar: se uma pessoa assumiu, o agente cala.
create or replace function registrar_mensagem(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _c conversas; _repetida boolean; _ext text := texto_curto(_aviso, 'conversa'); _de text := texto_curto(_aviso, 'de'); _unica text := texto_curto(_aviso, 'chave_unica');
begin
  if _ext is null or _unica is null then raise exception 'Faltam conversa e chave_unica'; end if;
  if _de not in ('cliente', 'agente') then raise exception 'O agente só registra o que o cliente ou ele mesmo escreveu'; end if;
  insert into conversas (conta_id, agente_id, conversa_externa, pessoa, telefone, canal) values (_a.conta_id, _a.id, _ext, coalesce(texto_curto(_aviso, 'pessoa', 120), 'Sem nome'), texto_curto(_aviso, 'telefone', 40), coalesce(texto_curto(_aviso, 'canal'), 'whatsapp'))
  on conflict (agente_id, conversa_externa) do nothing;
  select * into _c from conversas where agente_id = _a.id and conversa_externa = _ext for update;
  if _de = 'agente' and _c.situacao = 'pessoa' then raise exception 'Uma pessoa assumiu esta conversa. O agente não responde' using errcode = 'PT409'; end if;
  insert into falas (conta_id, conversa_id, de, autor, texto, tipo, chave_unica) values (_a.conta_id, _c.id, _de, case _de when 'agente' then _a.nome else _c.pessoa end, coalesce(texto_curto(_aviso, 'texto', 8000), ''), coalesce(texto_curto(_aviso, 'tipo'), 'texto'), _unica)
  on conflict (conversa_id, chave_unica) do nothing;
  _repetida := not found;
  if _de = 'cliente' and _c.situacao = 'encerrada' then update conversas set situacao = 'agente', motivo = null where id = _c.id; _c.situacao := 'agente'; end if;
  if _de = 'cliente' and _c.situacao = 'agente' and _a.status = 'pausado' then           -- ninguém fica sem resposta
    update conversas set situacao = 'esperando', motivo = 'limite', transferida_em = now() where id = _c.id; _c.situacao := 'esperando';
  end if;
  if coalesce((_aviso ->> 'pediu_parar')::boolean, false) then update conversas set pediu_parar = coalesce(pediu_parar, now()) where id = _c.id; end if;
  return resposta_ao_agente(_a) || jsonb_build_object('repetida', _repetida, 'quem_responde', case when _c.situacao in ('pessoa', 'esperando') or _a.status = 'pausado' then 'pessoa' else 'agente' end);
end $$;

create or replace function chamar_pessoa(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _c conversas; _motivo text := coalesce(texto_curto(_aviso, 'motivo'), 'nao_soube');
begin
  select * into _c from conversas where agente_id = _a.id and conversa_externa = texto_curto(_aviso, 'conversa') for update;
  if _c.id is null then raise exception 'Essa conversa não existe. Mande antes com registrar_mensagem'; end if;
  if _c.situacao in ('agente', 'encerrada') then
    update conversas set situacao = 'esperando', motivo = _motivo, transferida_em = now() where id = _c.id;
    insert into falas (conta_id, conversa_id, de, autor, texto) values (_c.conta_id, _c.id, 'sistema', 'Sistema', 'Passou para uma pessoa' || coalesce(': ' || texto_curto(_aviso, 'resumo', 500), ''));
  end if;
  return '{"quem_responde":"pessoa"}';
end $$;

-- O agente avisa que algo deu errado com ele. Vira incidente; a mesma falha de novo só soma.
create or replace function avisar_erro(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _unica text := texto_curto(_aviso, 'chave_unica'); _tipo text := coalesce(texto_curto(_aviso, 'tipo'), 'erro');
begin
  if _unica is null then raise exception 'Falta a chave_unica'; end if;
  if _tipo not in ('erro', 'lentidao', 'fora_do_ar') then raise exception 'Tipo de erro desconhecido'; end if;
  return resposta_ao_agente(_a) || jsonb_build_object('incidente', abrir_incidente(_a.conta_id, _a.id, _tipo, coalesce(texto_curto(_aviso, 'descricao', 500), 'Sem descrição'), _unica));
end $$;

create or replace function registrar_contato(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _id uuid; _unica text := texto_curto(_aviso, 'chave_unica');
begin
  if _unica is null or texto_curto(_aviso, 'nome') is null then raise exception 'Faltam nome e chave_unica'; end if;
  insert into contatos (conta_id, nome, telefone, origem, criado_por_agente, autorizou, chave_unica) values (_a.conta_id, texto_curto(_aviso, 'nome', 120), texto_curto(_aviso, 'telefone', 40), coalesce(texto_curto(_aviso, 'origem', 40), 'agente'), _a.id, case when coalesce((_aviso ->> 'autorizou')::boolean, false) then now() end, _unica)
  on conflict (conta_id, chave_unica) do nothing returning id into _id;
  return jsonb_build_object('repetido', _id is null, 'contato', coalesce(_id, (select id from contatos where conta_id = _a.conta_id and chave_unica = _unica)));
end $$;
create or replace function registrar_venda(_chave text, _aviso jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave); _unica text := texto_curto(_aviso, 'chave_unica'); _valor numeric := (_aviso ->> 'valor')::numeric; _id uuid;
begin
  if _unica is null then raise exception 'Falta a chave_unica'; end if;
  insert into vendas (conta_id, contato_id, descricao, valor, registrada_por, chave_unica) values (_a.conta_id, (_aviso ->> 'contato')::uuid, coalesce(texto_curto(_aviso, 'descricao'), 'Venda'), _valor, _a.nome, _unica)
  on conflict (conta_id, chave_unica) do nothing returning id into _id;
  return jsonb_build_object('repetida', _id is null);
end $$;

-- Agenda para o agente: ver, segurar, confirmar e cancelar. Só funciona se a versão no ar tiver a ferramenta.
-- O rascunho consulta, para os testes rodarem, mas não grava nada.
create or replace function agente_com_ferramenta(_chave text, _ferramenta text, _grava boolean default true) returns agentes
language plpgsql stable security definer set search_path = public as $$
declare _a agentes := agente_da_chave(_chave);
begin
  if _a.status not in ('ativo', 'teste') and (_grava or _a.status <> 'rascunho') then raise exception 'O agente não está trabalhando'; end if;
  if not _a.externo and not exists (select 1 from versoes_agente v where v.agente_id = _a.id and v.situacao in ('publicada', case when _a.status in ('teste', 'rascunho') then 'rascunho' else 'publicada' end) and _ferramenta = any (v.ferramentas)) then raise exception 'Este agente não tem a ferramenta %', _ferramenta; end if;
  return _a;
end $$;
create or replace function agente_horarios(_chave text, _servico uuid, _de date default null, _ate date default null, _profissional uuid default null, _periodo text default 'qualquer') returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'consultar_agenda', false); _g agendas;
begin
  select * into _g from agendas where conta_id = _a.conta_id;
  if _g.conta_id is null or _g.fora_do_ar then return '{"fora_do_ar":true,"horarios":[]}'; end if;
  return jsonb_build_object('fuso', _g.fuso, 'politica', _g.politica, 'horarios', (select coalesce(jsonb_agg(jsonb_build_object('inicio', h.inicio, 'fim', h.fim, 'profissional', h.profissional_id, 'com', (select nome from profissionais_agenda where id = h.profissional_id)) order by h.inicio), '[]')
    from calcular_horarios(_a.conta_id, _servico, _de, _ate, _profissional, _periodo, 20) h));
end $$;
create or replace function agente_segurar(_chave text, _servico uuid, _profissional uuid, _inicio timestamptz, _pessoa text, _telefone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'marcar_horario'); _id uuid; _ate timestamptz;
begin
  begin
    insert into agendamentos (conta_id, servico_id, profissional_id, pessoa, telefone, inicio, fim, status, segura_ate, origem)
    select _a.conta_id, _servico, _profissional, left(_pessoa, 120), left(_telefone, 40), _inicio, _inicio + interval '1 minute', 'reservado', now() + segura_min * interval '1 minute', 'agente' from agendas where conta_id = _a.conta_id
    returning id, segura_ate into _id, _ate;
  exception when exclusion_violation then return '{"segurou":false,"motivo":"Esse horário acabou de ser ocupado"}';
            when raise_exception then return jsonb_build_object('segurou', false, 'motivo', sqlerrm);
  end;
  return jsonb_build_object('segurou', _id is not null, 'horario', _id, 'segura_ate', _ate);
end $$;
create or replace function agente_confirmar(_chave text, _horario uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'marcar_horario'); _h agendamentos;
begin
  select * into _h from agendamentos where id = _horario and conta_id = _a.conta_id for update;
  if _h.id is null then raise exception 'Esse horário não existe'; end if;
  if _h.status = 'reservado' and _h.segura_ate < now() then return '{"marcado":false,"motivo":"A reserva venceu. Consulte os horários de novo"}'; end if;
  if _h.status = 'cancelado' then return '{"marcado":false,"motivo":"Esse horário foi cancelado"}'; end if;
  update agendamentos set status = 'marcado' where id = _horario and status = 'reservado';
  return '{"marcado":true}';
end $$;
create or replace function agente_cancelar(_chave text, _horario uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _a agentes := agente_com_ferramenta(_chave, 'marcar_horario'); _h agendamentos;
begin
  select * into _h from agendamentos where id = _horario and conta_id = _a.conta_id for update;
  if _h.id is null then raise exception 'Esse horário não existe'; end if;
  if _h.status in ('marcado', 'confirmado') and _h.inicio < now() + (select cancelar_horas from agendas where conta_id = _a.conta_id) * interval '1 hour' then return '{"cancelado":false,"motivo":"Fora do prazo. Chame uma pessoa"}'; end if;
  update agendamentos set status = 'cancelado' where id = _horario and status in ('reservado', 'marcado', 'confirmado');
  return '{"cancelado":true}';
end $$;

-- =====================================================================
-- 10. Auditoria feita pelo banco: a tela não precisa lembrar de registrar
-- Guarda quem, quando, onde e quais campos mudaram. Nunca o conteúdo.
-- =====================================================================
create or replace function auditar_mudanca() returns trigger
language plpgsql security definer set search_path = public as $$
declare _a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; _d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; _r jsonb := coalesce(_d, _a); _mudou text[];
begin
  if tg_op = 'UPDATE' then
    _mudou := array(select unnest(colunas_mudadas(_a, _d)) except select unnest(array['ultimo_acesso', 'ultimo_sinal', 'mudada_em']));
    if cardinality(_mudou) = 0 then return null; end if;
  end if;
  insert into auditoria (conta_id, quem, categoria, acao, detalhe) values (
    case when tg_table_name = 'contas' then case when tg_op = 'DELETE' then null else (_r ->> 'id')::uuid end else (_r ->> 'conta_id')::uuid end, eu_id(),
    case when tg_table_name in ('membros', 'membro_equipes', 'equipes', 'equipe_envia', 'configuracoes') then 'acesso' else 'dados' end,
    tg_table_name || ': ' || case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'mudou' else 'apagou' end,
    coalesce(_r ->> 'nome', _r ->> 'titulo', _r ->> 'numero', _r ->> 'id', _r ->> 'membro_id', '') || case when tg_op = 'UPDATE' then ' (' || array_to_string(_mudou, ', ') || ')' else '' end);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['contas', 'contratos', 'agentes', 'modelos_agente', 'versoes_agente', 'implantacoes', 'faturas', 'oportunidades', 'propostas', 'membros', 'membro_equipes', 'equipes', 'equipe_envia', 'configuracoes', 'fornecedores', 'agendas', 'pedidos_lgpd', 'campanhas', 'incidentes'] loop
    execute format('create trigger auditar after insert or update or delete on %I for each row execute function auditar_mudanca()', t);
  end loop;
end $$;

-- =====================================================================
-- 11. Quem vê e quem mexe
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['modelos_agente', 'versoes_agente', 'testes_agente', 'rodadas_teste', 'modelos_mensagem', 'respostas_prontas', 'conversas', 'falas', 'execucoes', 'eventos_fila', 'agendas', 'servicos_agenda',
                           'profissionais_agenda', 'profissional_servicos', 'horarios_profissional', 'feriados_agenda', 'agendamentos', 'esperas_agenda', 'avaliacoes', 'fornecedores'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- Partes do agente: quem edita o agente cria, muda e tira
  foreach t in array array['versoes_agente', 'testes_agente'] loop
    execute format('create policy ln_ler on %I for select using (ln_pode(''agentes'', ''ler'', conta_id))', t);
    execute format('create policy ln_mexer on %I for all using (ln_pode(''agentes'', ''editar'', conta_id)) with check (ln_pode(''agentes'', ''editar'', conta_id))', t);
  end loop;
  -- Partes da agenda: a LN com acesso, e o cliente conforme o perfil
  foreach t in array array['agendas', 'servicos_agenda', 'profissionais_agenda', 'profissional_servicos', 'horarios_profissional', 'feriados_agenda', 'agendamentos', 'esperas_agenda'] loop
    execute format('create policy ln_ler on %I for select using (ln_pode(''agendas'', ''ler'', conta_id))', t);
    execute format('create policy ln_mexer on %I for all using (ln_pode(''agendas'', ''editar'', conta_id)) with check (ln_pode(''agendas'', ''editar'', conta_id))', t);
    execute format('create policy cli_ler on %I for select using (conta_id = minha_conta())', t);
    if t in ('agendamentos', 'esperas_agenda') then
      execute format('create policy cli_mexer on %I for all using (cliente_pode(conta_id, ''admin_cliente'', ''gestor'', ''operador'')) with check (cliente_pode(conta_id, ''admin_cliente'', ''gestor'', ''operador''))', t);
    else
      execute format('create policy cli_mexer on %I for all using (cliente_pode(conta_id, ''admin_cliente'', ''gestor'')) with check (cliente_pode(conta_id, ''admin_cliente'', ''gestor''))', t);
    end if;
  end loop;
end $$;
-- Tirar a agenda do ar e ligá-la a outro agente é da LN
create or replace function regra_agenda() returns trigger language plpgsql set search_path = public as $$
begin
  if pelo_navegador() and not sou_interno() and (new.conta_id, new.agente_id, new.fora_do_ar) is distinct from (old.conta_id, old.agente_id, old.fora_do_ar) then raise exception 'Isso é mudado pela LN'; end if;
  return new;
end $$;
create trigger regra before update on agendas for each row execute function regra_agenda();

create policy ln_ler on modelos_agente for select using (sou_interno() and meu_nivel('modelos', 'ler') > 0);
create policy ln_criar on modelos_agente for insert with check (sou_interno() and meu_nivel('modelos', 'criar') > 0 and situacao = 'planejado');
create policy ln_editar on modelos_agente for update using (sou_interno() and meu_nivel('modelos', 'editar') > 0);
create policy ln_ler on rodadas_teste for select using (ln_pode('agentes', 'ler', conta_id));
create policy cli_testes on testes_agente for select using (cliente_pode(conta_id, 'admin_cliente'));
create policy ln_ler on execucoes for select using (ln_pode('execucoes', 'ler', conta_id));
create policy ln_ler on eventos_fila for select using (ln_pode('execucoes', 'ler', conta_id));
create policy ln_ler on avaliacoes for select using (ln_pode('avaliacoes', 'ler', conta_id));
create policy ln_ler on fornecedores for select using (auth.uid() is not null);
create policy ln_criar on fornecedores for insert with check (meu_nivel('fornecedores', 'editar') > 0);
create policy ln_editar on fornecedores for update using (meu_nivel('fornecedores', 'editar') > 0);

create policy ln_ler on conversas for select using (ln_pode('conversas', 'ler', conta_id));
create policy ln_editar on conversas for update using (ln_pode('conversas', 'editar', conta_id)) with check (sou_interno());
create policy cli_ler on conversas for select using (conta_id = minha_conta());
create policy cli_editar on conversas for update using (cliente_pode(conta_id, 'admin_cliente', 'gestor', 'operador')) with check (conta_id = minha_conta());
create policy ln_ler on falas for select using (ln_pode('conversas', 'ler', conta_id));
create policy ln_escrever on falas for insert with check (ln_pode('conversas', 'editar', conta_id));
create policy cli_ler on falas for select using (conta_id = minha_conta() and (de <> 'nota' or e_cliente(autor_id)));   -- nota da LN é da LN
create policy cli_escrever on falas for insert with check (cliente_pode(conta_id, 'admin_cliente', 'gestor', 'operador'));
create policy ln_ler on modelos_mensagem for select using (ln_pode('conversas', 'ler', conta_id));
create policy cli_ler on modelos_mensagem for select using (conta_id = minha_conta());
create policy ln_ler on respostas_prontas for select using (ln_pode('conversas', 'ler', conta_id));
create policy ln_criar on respostas_prontas for insert with check (ln_pode('conversas', 'editar', conta_id));
create policy cli_ler on respostas_prontas for select using (conta_id = minha_conta());
create policy cli_criar on respostas_prontas for insert with check (cliente_pode(conta_id, 'admin_cliente', 'gestor', 'operador'));

-- O que muda nas tabelas do schema.sql
create policy cli_pausar_agente on agentes for update using (cliente_pode(conta_id, 'admin_cliente', 'gestor')) with check (conta_id = minha_conta());
create policy cli_implantacoes on implantacoes for select using (conta_id = minha_conta());
create policy cli_homologar on implantacoes for update using (cliente_pode(conta_id, 'admin_cliente') and etapa = 'homologar') with check (conta_id = minha_conta());
create policy cli_lgpd on pedidos_lgpd for select using (cliente_pode(conta_id, 'admin_cliente'));
create policy cli_lgpd_criar on pedidos_lgpd for insert with check (cliente_pode(conta_id, 'admin_cliente') and status = 'aberta' and responsavel_id is null);

-- Prazo de guarda é de quem cuida da LGPD; regras gerais dos agentes, de quem cuida da segurança
create or replace function definir_guarda(_conta uuid, _dias int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_nivel('fornecedores', 'editar') = 0 then raise exception 'Só quem cuida da guarda dos dados muda esse prazo'; end if;
  if _conta is null then
    if _dias not between 7 and 3650 then raise exception 'O prazo vai de 7 a 3650 dias'; end if;
    update configuracoes set agentes = agentes || jsonb_build_object('guarda_dias', _dias) where id = 1;
  else update contas set guarda_dias = _dias where id = _conta; end if;
end $$;

create or replace function regra_conta() returns trigger language plpgsql set search_path = public as $$
begin
  if pelo_navegador() and new.guarda_dias is distinct from old.guarda_dias then raise exception 'Só quem cuida da guarda dos dados muda esse prazo'; end if;
  return new;
end $$;
create trigger regra before update on contas for each row execute function regra_conta();

-- ---------- Campos sensíveis das tabelas novas ----------
create view v_catalogo_agentes as                  -- o cliente vê o que é vendido, sem as instruções
  select id, nome, resumo, para_quem, dificuldade, situacao, ordem, plano_id, implantacao, prazo_dias, medidas from modelos_agente where not interno and auth.uid() is not null;
create view v_base_do_agente as                    -- para o cliente conferir antes de aprovar: o que o agente sabe
  select v.agente_id, v.conta_id, v.numero, v.situacao, v.base, v.horario from versoes_agente v where v.situacao in ('rascunho', 'publicada') and (cliente_pode(v.conta_id, 'admin_cliente') or ln_pode('agentes', 'ler', v.conta_id));
create view v_conversas as
  select id, conta_id, agente_id, pessoa, canal, situacao, motivo, assumida_por, contato_id, iniciada_em, ultima_em, ultima_do_cliente_em, transferida_em, autorizou, pediu_parar, nota,
         case when not sou_interno() or meu_campo('dadosclientes.telefone') >= 2 then telefone when meu_campo('dadosclientes.telefone') = 1 then mascarar_fim(telefone) end as telefone
    from conversas where ln_pode('conversas', 'ler', conta_id) or conta_id = minha_conta();
create view v_agendamentos as
  select id, conta_id, servico_id, profissional_id, pessoa, inicio, fim, status, segura_ate, origem, remarcacoes, da_espera, lembrete_em, criado_em,
         case when not sou_interno() or meu_campo('dadosclientes.telefone') >= 2 then telefone when meu_campo('dadosclientes.telefone') = 1 then mascarar_fim(telefone) end as telefone
    from agendamentos where ln_pode('agendas', 'ler', conta_id) or conta_id = minha_conta();
create view v_execucoes as
  select id, conta_id, agente_id, chave_unica, conversa, quando, versao, modelo, tokens_entrada, tokens_cache, tokens_saida, mensagens_whatsapp, duracao_ms, resultado, ferramentas,
         case when meu_campo('consumo.custo') >= 2 then custo end as custo
    from execucoes where ln_pode('execucoes', 'ler', conta_id);

do $$
declare r record; colunas text;
begin
  execute 'revoke all on all tables in schema public from anon';
  for r in select tablename from pg_tables where schemaname = 'public' and tablename in ('modelos_agente', 'versoes_agente', 'testes_agente', 'rodadas_teste', 'modelos_mensagem', 'respostas_prontas', 'conversas', 'falas', 'execucoes', 'eventos_fila',
             'agendas', 'servicos_agenda', 'profissionais_agenda', 'profissional_servicos', 'horarios_profissional', 'feriados_agenda', 'agendamentos', 'esperas_agenda', 'avaliacoes', 'fornecedores') loop
    execute format('grant select, insert, update, delete on %I to authenticated', r.tablename);
  end loop;
  for r in select * from (values ('conversas', array['telefone']), ('agendamentos', array['telefone']), ('esperas_agenda', array['telefone']), ('execucoes', array['custo'])) as t(tabela, sensiveis) loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into colunas from information_schema.columns where table_schema = 'public' and table_name = r.tabela and column_name <> all (r.sensiveis);
    execute format('revoke select on %I from authenticated', r.tabela);
    execute format('grant select (%s) on %I to authenticated', colunas, r.tabela);
  end loop;
  for r in select table_name from information_schema.views where table_schema = 'public' loop
    execute format('grant select on %I to authenticated', r.table_name);
    execute format('revoke insert, update, delete on %I from authenticated', r.table_name);
  end loop;
end $$;

-- ---------- Quem pode chamar cada função ----------
-- Ninguém, por padrão. Quem entrou no sistema usa as das telas; o servidor, todas; o agente (sem login), só as do contrato.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function abrir_incidente(uuid, uuid, text, text, text), trocar_versao(uuid, text), criar_do_modelo(uuid, uuid, text, text, text, jsonb), calcular_horarios(uuid, uuid, date, date, uuid, text, int), itens_da_fatura(uuid, char),
  receber_evento(text, text, uuid, uuid, jsonb, text), pegar_eventos(int), evento_feito(uuid), evento_falhou(uuid, text), apagar_vencidos(), agente_da_chave(text), agente_com_ferramenta(text, text, boolean), gasto_30_dias(uuid) from authenticated;
grant execute on function agente_situacao(text), registrar_execucao(text, jsonb), registrar_mensagem(text, jsonb), chamar_pessoa(text, jsonb), avisar_erro(text, jsonb), registrar_contato(text, jsonb), registrar_venda(text, jsonb),
  agente_horarios(text, uuid, date, date, uuid, text), agente_segurar(text, uuid, uuid, timestamptz, text, text), agente_confirmar(text, uuid), agente_cancelar(text, uuid) to anon;
alter default privileges in schema public revoke execute on functions from public, anon;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  execute 'grant all on all tables in schema public to service_role'; execute 'grant usage, select on all sequences in schema public to service_role'; execute 'grant execute on all functions in schema public to service_role';
end if; end $$;
