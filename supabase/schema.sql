-- =====================================================================
-- CRM da LN — banco de dados (para o Supabase, quando sair da maquete)
-- Ainda NÃO está em uso: a maquete guarda os dados no navegador.
-- Para usar: no Supabase, abrir "SQL Editor", colar este arquivo e rodar.
-- Depois, do mesmo jeito, o operacao.sql (agentes, conversas, agenda e integração)
-- e o agentes.sql (o que os três agentes prontos usam).
--
-- Mesmo modelo do Painel de Acessos (inspirado no Dynamics 365):
--  • Equipes têm acessos (aplicativos, tabelas, campos) guardados em JSON.
--  • Usuário = soma das equipes + acessos individuais. Vale o maior nível.
--  • Níveis por privilégio: 0 nenhum · 1 próprio · 2 equipe · 3 tudo.
--  • Cliente só enxerga a própria conta, sempre.
--  • Criar e atribuir também olham para QUEM o registro vai: cada equipe tem a
--    lista de equipes para quem pode mandar (Equipes → Fila e envio).
-- Quem barra é o próprio banco (Row Level Security e gatilhos), não a tela.
-- As mesmas regras, no navegador, estão em app/src/lib/regras.ts.
-- =====================================================================

create type tipo_conta as enum ('principal', 'parceiro', 'cliente', 'direto');
create type papel_cliente as enum ('admin_cliente', 'gestor', 'operador', 'leitura');
create type status_membro as enum ('ativo', 'pendente', 'bloqueado');
create type status_contrato as enum ('rascunho', 'enviado', 'assinado', 'encerrado');
create type status_agente as enum ('rascunho', 'teste', 'ativo', 'pausado');
-- triagem = aguardando atendimento · desenvolvimento = em atendimento · aguardando = aguardando solicitante · entregue = resolvido
create type status_chamado as enum ('triagem', 'desenvolvimento', 'aguardando', 'proposta', 'aprovado', 'entregue', 'recusado');
create type status_problema as enum ('identificado', 'aguardando', 'assistida', 'resolvido');
create type etapa_oportunidade as enum ('lead', 'qualificacao', 'proposta', 'negociacao', 'ganha', 'perdida');
create type etapa_contato as enum ('novo', 'conversando', 'proposta', 'cliente', 'perdido');

-- ---------------- Pessoas, equipes e acessos ----------------
create table contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo tipo_conta not null,
  status text not null default 'negociacao' check (status in ('ativa', 'negociacao', 'pausada')),
  desconto numeric(4,3) not null default 0 check (desconto between 0 and 1),
  dono_id uuid,                                  -- responsável da LN
  codigo_convite text unique,
  observacao text,
  segmento text,                                 -- saúde, jurídico... decide o que o agente nunca responde
  guarda_dias int check (guarda_dias between 7 and 3650), -- por quanto tempo guardar as conversas. Vazio = o padrão da LN
  criada_em timestamptz not null default now()
);

create table equipes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  descricao text not null default '',
  cor text not null default 'roxo',
  -- {"apps":["vendas"], "tabelas":{"contas":{"ler":3,"editar":2}}, "campos":{"contas.desconto":3}}
  acessos jsonb not null default '{"apps":[],"tabelas":{},"campos":{}}',
  -- Vazio = a equipe não recebe chamado. Quem tem o assunto "Acesso a sistema" é quem entrega acesso.
  -- {"app":"atendimento", "atende":"ambos", "ajuda":"Acesso a sistema, erro no CRM", "assuntos":["Acesso a sistema","Outro"]}
  fila jsonb,
  protegida boolean not null default false,       -- só administrador coloca ou tira gente
  criada_em timestamptz not null default now()
);

-- Para quais outras equipes esta pode mandar ocorrência
create table equipe_envia (
  de uuid references equipes(id) on delete cascade,
  para uuid references equipes(id) on delete cascade,
  primary key (de, para), check (de <> para)
);

-- Login vem do Supabase Auth (Microsoft/Google para a LN; e-mail com link para clientes).
create table membros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  conta_id uuid not null references contas(id),
  tipo text not null check (tipo in ('interno', 'cliente')),
  nome text not null,
  email text not null unique,
  cargo text,
  status status_membro not null default 'pendente',
  admin boolean not null default false,          -- só internos
  papel papel_cliente,                           -- só clientes
  acessos jsonb not null default '{"apps":[],"tabelas":{},"campos":{}}', -- individuais
  area_pedida text,
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);
alter table contas add constraint contas_dono_fk foreign key (dono_id) references membros(id);

create table membro_equipes (
  membro_id uuid references membros(id) on delete cascade,
  equipe_id uuid references equipes(id) on delete restrict,  -- não apaga equipe com gente dentro
  primary key (membro_id, equipe_id)
);

-- ---------------- Negócio ----------------
create table planos (
  id text primary key, grupo text not null, nome text not null, inclui text not null,
  preco_mensal numeric(10,2) not null, respostas_incluidas int not null default 0,
  whatsapp boolean not null default false,
  preco_excedente numeric(8,4) not null default 0, -- cada resposta além da franquia
  custo_estimado numeric(10,2),                   -- campo sensível
  ativo boolean not null default true
);

create table oportunidades (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, conta_id uuid references contas(id),
  empresa text not null, contato text, email text,
  etapa etapa_oportunidade not null default 'lead',
  valor_mensal numeric(10,2) not null default 0,  -- campo sensível
  plano_id text references planos(id),
  modelo_id text,                                 -- que agente a empresa quer (operacao.sql)
  origem text not null default 'manual',
  dono_id uuid references membros(id),
  equipe_id uuid references equipes(id),          -- fila enquanto não tem dono
  criada_em timestamptz not null default now()
);

create table contratos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  tipo text not null check (tipo in ('mestre', 'anexo')),
  plano_id text references planos(id),
  titulo text not null,
  status status_contrato not null default 'rascunho',
  inicio date not null default current_date, fim date, renovacao_automatica boolean not null default true,
  valor_mensal numeric(10,2) not null default 0 check (valor_mensal >= 0),  -- campo sensível
  desconto numeric(4,3) not null default 0 check (desconto between 0 and 1),
  implantacao numeric(10,2) check (implantacao >= 0),                       -- valor único, campo sensível
  implantacao_cobrada boolean not null default false,
  arquivo_url text,
  unique (id, conta_id)
);

-- A dupla (id, conta_id) é repetida em toda tabela que aponta para o agente: assim nem um erro do servidor
-- consegue ligar o agente de uma empresa a dados de outra.
create table agentes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contrato_id uuid,                               -- vazio só no agente que a própria LN usa
  plano_id text references planos(id),
  uso_proprio boolean not null default false,     -- trabalha para a LN: não tem contrato, plano nem fatura
  modelo_id text,                                 -- de qual modelo foi copiado (operacao.sql)
  nome text not null,
  canal text not null check (canal in ('whatsapp', 'crm', 'site', 'crm+whatsapp')),
  status status_agente not null default 'rascunho',
  pausado_por text check (pausado_por in ('ln', 'cliente', 'limite')),
  externo boolean not null default false,         -- roda em outro sistema: aqui só chega o que ele avisa
  versao int not null default 0 check (versao >= 0), -- a que está no ar
  modelo text not null default 'haiku',           -- modelo de IA: é configuração, não fica fixo no código
  limite_gasto numeric(10,2) not null default 150 check (limite_gasto > 0), -- R$ em 30 dias, campo sensível
  chave_hash text not null unique,                -- a chave em si aparece uma vez só e fica no cofre de quem usa
  chave_trocada_em timestamptz, ultimo_sinal timestamptz,
  criado_em timestamptz not null default now(),
  unique (id, conta_id),
  foreign key (contrato_id, conta_id) references contratos(id, conta_id),
  check ((status = 'pausado') = (pausado_por is not null)),
  check (case when uso_proprio then contrato_id is null and plano_id is null else contrato_id is not null and plano_id is not null end)
);

-- Um resumo por agente por dia. Fica para sempre (é a base da fatura); o detalhe de cada resposta
-- está em "execucoes" e sai no prazo de guarda. Só o servidor grava.
create table consumo (
  conta_id uuid not null references contas(id),
  agente_id uuid not null,
  dia date not null,
  respostas int not null default 0, conversas int not null default 0, resolvidas int not null default 0, erros int not null default 0,
  tokens_entrada bigint not null default 0, tokens_cache bigint not null default 0, tokens_saida bigint not null default 0,
  mensagens_whatsapp int not null default 0,
  custo_ia numeric(12,6) not null default 0,       -- campo sensível
  custo_whatsapp numeric(12,6) not null default 0, -- campo sensível
  tempo_ms bigint not null default 0,              -- soma: dividir por "respostas"
  primary key (agente_id, dia),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);
create index consumo_conta_dia on consumo (conta_id, dia);

-- Numeração única: CH (cliente), OC (ocorrência interna) e PB (problema)
create sequence numero_atendimento;

-- Várias ocorrências com a mesma causa: resolve uma vez, resolve todas
create table problemas (
  id uuid primary key default gen_random_uuid(),
  numero text unique,
  titulo text not null, descricao text not null default '',
  causa text, contorno text,                      -- contorno = o que fazer enquanto não resolve
  status status_problema not null default 'identificado',
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  equipe_id uuid not null references equipes(id), -- fila
  responsavel_id uuid references membros(id),
  criado_por uuid not null references membros(id),
  passou_por uuid[] not null default '{}',
  criado_em timestamptz not null default now(), resolvido_em timestamptz
);

create table chamados (
  id uuid primary key default gen_random_uuid(),
  numero text unique,
  conta_id uuid not null references contas(id),
  titulo text not null, descricao text not null default '',
  tipo text not null check (tipo in ('sob_medida', 'suporte', 'interno')),
  origem text not null default 'externo' check (origem in ('externo', 'interno')),   -- cliente ou equipe da LN
  canal text not null default 'portal' check (canal in ('portal', 'whatsapp', 'email', 'telefone', 'interno')),
  categoria text not null default 'Dúvida',
  nivel int not null default 1 check (nivel in (1, 2)),                               -- N1 ou N2
  solicitante_id uuid references membros(id),
  status status_chamado not null default 'triagem',
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  equipe_id uuid references equipes(id),          -- fila
  responsavel_id uuid references membros(id),
  passou_por uuid[] not null default '{}',        -- equipes que já cuidaram: continuam acompanhando, sem mexer
  problema_id uuid references problemas(id),
  membro_id uuid references membros(id),          -- cadastro novo: quem espera o acesso
  pausado_em timestamptz, pausa interval not null default '0', -- o prazo não corre enquanto espera o solicitante
  prazo date,
  valor_projeto numeric(10,2), valor_mensal numeric(10,2),
  primeira_resposta_em timestamptz, resolvido_em timestamptz,
  avaliacao int check (avaliacao between 1 and 5),
  criado_em timestamptz not null default now()
);

create table faturas (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  competencia char(7) not null,                   -- AAAA-MM
  valor numeric(12,2) not null,                   -- campo sensível
  status text not null default 'aberta' check (status in ('aberta', 'paga', 'vencida')),
  vencimento date not null,
  itens jsonb not null default '[]',              -- [{"nome":"CRM Start","valor":97}]: sai de gerar_faturas(), nunca digitado
  unique (conta_id, competencia)
);

-- Dados que o CLIENTE guarda no CRM dele (os clientes dos clientes — LGPD)
create table contatos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  nome text not null, telefone text,
  origem text not null default 'manual',
  etapa etapa_contato not null default 'novo',
  criado_por_agente uuid,
  autorizou timestamptz, pediu_parar timestamptz,  -- quando aceitou receber mensagem e quando pediu para parar
  chave_unica text,                                -- o mesmo aviso duas vezes cria um contato só
  atualizado_em timestamptz not null default now(),
  unique (id, conta_id), unique (conta_id, chave_unica),
  foreign key (criado_por_agente, conta_id) references agentes(id, conta_id)
);

create table vendas (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contato_id uuid,
  descricao text not null, valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  registrada_por text not null,
  chave_unica text, unique (conta_id, chave_unica),
  foreign key (contato_id, conta_id) references contatos(id, conta_id)
);

create table auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  conta_id uuid references contas(id),
  quem uuid,
  categoria text not null default 'dados' check (categoria in ('acesso', 'dados')),
  acao text not null,
  detalhe text not null default ''
);

-- Auditoria só cresce. Vale para todos, até para a chave do servidor.
create or replace function auditoria_so_cresce() returns trigger
language plpgsql as $$ begin raise exception 'A auditoria não muda nem é apagada'; end $$;
create trigger so_cresce before update or delete on auditoria for each row execute function auditoria_so_cresce();
create trigger so_cresce_tudo before truncate on auditoria for each statement execute function auditoria_so_cresce();

-- ---------------- Funções de acesso ----------------
create or replace function eu_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from membros where user_id = auth.uid() and status = 'ativo'
$$;

create or replace function sou_interno() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select tipo = 'interno' from membros where user_id = auth.uid() and status = 'ativo'), false)
$$;

create or replace function sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select admin from membros where user_id = auth.uid() and status = 'ativo' and tipo = 'interno'), false)
$$;

-- Só para cliente. Para quem é da LN volta vazio: senão "a conta dele" seria a própria LN,
-- e qualquer colaborador leria todas as ocorrências internas.
create or replace function minha_conta() returns uuid
language sql stable security definer set search_path = public as $$
  select conta_id from membros where user_id = auth.uid() and status = 'ativo' and tipo = 'cliente'
$$;

create or replace function meu_papel() returns papel_cliente
language sql stable security definer set search_path = public as $$
  select papel from membros where user_id = auth.uid() and status = 'ativo' and tipo = 'cliente'
$$;

-- Todos os "acessos" que valem para mim: das minhas equipes + individuais
create or replace function minhas_fontes() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select e.acessos from equipes e
    join membro_equipes me on me.equipe_id = e.id
    join membros m on m.id = me.membro_id
   where m.user_id = auth.uid() and m.status = 'ativo' and m.tipo = 'interno'
  union all
  select m.acessos from membros m where m.user_id = auth.uid() and m.status = 'ativo' and m.tipo = 'interno'
$$;

-- Meu nível numa tabela/privilégio: 0..3 (o maior entre equipes e individual)
create or replace function meu_nivel(tabela text, privilegio text) returns int
language sql stable security definer set search_path = public as $$
  select case when sou_admin() then 3
         else coalesce((select max((f -> 'tabelas' -> tabela ->> privilegio)::int) from minhas_fontes() f), 0) end
$$;

-- Meu acesso a um campo sensível: 0 oculto · 1 mascarado · 2 ler · 3 editar
create or replace function meu_campo(campo text) returns int
language sql stable security definer set search_path = public as $$
  select case when sou_admin() then 3
         else coalesce((select max((f -> 'campos' ->> campo)::int) from minhas_fontes() f), 0) end
$$;

create or replace function tenho_app(app text) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_admin() or exists (select 1 from minhas_fontes() f where f -> 'apps' ? app)
$$;

create or replace function minhas_equipes() returns setof uuid
language sql stable security definer set search_path = public as $$
  select me.equipe_id from membro_equipes me join membros m on m.id = me.membro_id where m.user_id = auth.uid() and m.status = 'ativo'
$$;

-- Colegas = pessoas que dividem pelo menos uma equipe comigo (inclui eu)
create or replace function meus_colegas() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct me.membro_id from membro_equipes me where me.equipe_id in (select minhas_equipes())
  union select eu_id()
$$;

-- O registro está ao meu alcance neste nível? Se ele está na fila de uma equipe, vale a equipe:
-- dividir outra equipe com o responsável não abre a fila dele.
create or replace function alcanca(nivel int, dono uuid, equipe uuid default null) returns boolean
language sql stable as $$
  select coalesce(case
    when nivel = 3 then true
    when coalesce(nivel, 0) = 0 then false
    when dono = eu_id() then true
    when nivel = 1 then false
    when equipe is not null then equipe in (select minhas_equipes())
    else dono in (select meus_colegas()) end, false)
$$;

create or replace function dono_da_conta(conta uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select dono_id from contas where id = conta
$$;

-- Equipes para quem as minhas podem mandar
create or replace function meus_destinos() returns setof uuid
language sql stable security definer set search_path = public as $$
  select para from equipe_envia where de in (select minhas_equipes())
$$;

-- Posso criar (ou passar) um registro para esta equipe?
create or replace function posso_mandar(equipe uuid, privilegio text, tabela text default 'chamados') returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case meu_nivel(tabela, privilegio)
    when 3 then true
    when 2 then equipe in (select minhas_equipes()) or equipe in (select meus_destinos())
    when 1 then equipe in (select minhas_equipes())
    else false end, false)
$$;

-- Criar: próprio = só para mim · equipe = para um colega ou equipe liberada · tudo = para qualquer um
create or replace function posso_criar(tabela text, dono uuid default null, equipe uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case
    when n = 0 then false
    when n = 3 then true
    when equipe is not null and not posso_mandar(equipe, 'criar', tabela) then false
    when dono is null or dono = eu_id() then true
    else n = 2 and dono in (select meus_colegas()) end, false)
  from (select meu_nivel(tabela, 'criar') as n) x
$$;

-- Atribuir: assumir para mim ou passar adiante
create or replace function posso_atribuir(tabela text, dono uuid, equipe uuid default null, conta uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(case
    when n = 0 then false
    when n = 3 then true
    when dono = eu_id() then true
    when dono is not null and n = 1 then false
    when equipe is not null then equipe in (select minhas_equipes())
    when dono is not null then dono in (select meus_colegas())
    else alcanca(meu_nivel(tabela, 'ler'), dono_da_conta(conta)) end, false)
  from (select meu_nivel(tabela, 'atribuir') as n) x
$$;

-- A outra pessoa consegue trabalhar neste registro? (nas filas, precisa ser da equipe)
create or replace function posso_passar_para(tabela text, pessoa uuid, equipe uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (meu_nivel(tabela, 'atribuir') = 3 or pessoa in (select meus_colegas()))
       and (m.admin
         or case when tabela in ('chamados', 'problemas') then exists (select 1 from membro_equipes me where me.membro_id = m.id and me.equipe_id = equipe)
            else exists (select 1 from (select e.acessos from equipes e join membro_equipes me on me.equipe_id = e.id where me.membro_id = m.id union all select m.acessos) f
                          where (f.acessos -> 'tabelas' -> tabela ->> 'editar')::int > 0) end)
      from membros m where m.id = pessoa and m.tipo = 'interno' and m.status = 'ativo'), false)
$$;

create or replace function colunas_mudadas(a jsonb, d jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(k), '{}') from jsonb_object_keys(d) k where a -> k is distinct from d -> k
$$;

-- Compara o antes e o depois de um registro. Quem só pode atribuir muda só quem cuida; o resto pede "editar".
create or replace function conferir_linha(tabela text, a jsonb, d jsonb, coluna_dono text, junto text[], sensiveis text[]) returns void
language plpgsql stable set search_path = public as $$
declare
  mudou text[] := colunas_mudadas(a, d);
  dono_a uuid := (a ->> coluna_dono)::uuid; dono_d uuid := (d ->> coluna_dono)::uuid;
  equipe_a uuid := (a ->> 'equipe_id')::uuid; equipe_d uuid := (d ->> 'equipe_id')::uuid;
  conta uuid := (a ->> 'conta_id')::uuid; par text;
begin
  if mudou && array[coluna_dono, 'equipe_id'] then
    if not posso_atribuir(tabela, dono_a, equipe_a, conta) then raise exception 'Você não pode assumir nem passar adiante'; end if;
    if equipe_d is distinct from equipe_a and equipe_d is not null and not posso_mandar(equipe_d, 'atribuir', tabela) then raise exception 'Você não pode passar para essa equipe'; end if;
    if dono_d is distinct from dono_a and dono_d is not null and dono_d <> eu_id() and not posso_passar_para(tabela, dono_d, equipe_d) then raise exception 'Você não pode passar para essa pessoa'; end if;
    mudou := array(select unnest(mudou) except select unnest(junto || array[coluna_dono, 'equipe_id']));
  end if;
  if cardinality(mudou) = 0 then return; end if;
  if not alcanca(meu_nivel(tabela, 'editar'), case when tabela in ('chamados', 'problemas') then dono_a else coalesce(dono_a, dono_da_conta(conta)) end, equipe_a) then
    raise exception 'Você não pode mudar este registro';
  end if;
  foreach par in array sensiveis loop      -- "coluna=campo do Painel de Acessos"
    if split_part(par, '=', 1) = any (mudou) and meu_campo(split_part(par, '=', 2)) < 3 then raise exception 'Esse valor é restrito para o seu acesso'; end if;
  end loop;
end $$;

-- Gatilho comum: (tabela, coluna de quem cuida, colunas que mudam junto, colunas sensíveis).
-- Só vale para quem chega pelo navegador. Função do servidor já fez a conferência dela.
create or replace function conferir_mudanca() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and sou_interno() then
    perform conferir_linha(tg_argv[0], to_jsonb(old), to_jsonb(new), tg_argv[1], string_to_array(tg_argv[2], ','), string_to_array(tg_argv[3], ','));
  end if;
  return new;
end $$;

-- ---------------- Liga o isolamento ----------------
alter table contas enable row level security;
alter table equipes enable row level security;
alter table equipe_envia enable row level security;
alter table membros enable row level security;
alter table membro_equipes enable row level security;
alter table planos enable row level security;
alter table oportunidades enable row level security;
alter table contratos enable row level security;
alter table agentes enable row level security;
alter table consumo enable row level security;
alter table chamados enable row level security;
alter table problemas enable row level security;
alter table faturas enable row level security;
alter table contatos enable row level security;
alter table vendas enable row level security;
alter table auditoria enable row level security;

-- ---------- Equipe da LN (por nível) ----------
create policy ln_contas on contas for select using (sou_interno() and alcanca(meu_nivel('contas', 'ler'), dono_id));
create policy ln_contas_criar on contas for insert with check (posso_criar('contas', dono_id));
create policy ln_contas_editar on contas for update using (alcanca(meu_nivel('contas', 'editar'), dono_id) or posso_atribuir('contas', dono_id)) with check (sou_interno());
create trigger conferir before update on contas for each row execute function conferir_mudanca('contas', 'dono_id', '', 'desconto=contas.desconto');

create policy ln_oportunidades on oportunidades for select using (alcanca(meu_nivel('oportunidades', 'ler'), dono_id, equipe_id));
create policy ln_oportunidades_criar on oportunidades for insert with check (posso_criar('oportunidades', dono_id, equipe_id));
create policy ln_oportunidades_editar on oportunidades for update using (alcanca(meu_nivel('oportunidades', 'editar'), dono_id, equipe_id) or posso_atribuir('oportunidades', dono_id, equipe_id, conta_id)) with check (sou_interno());
create trigger conferir before update on oportunidades for each row execute function conferir_mudanca('oportunidades', 'dono_id', '', 'valor_mensal=oportunidades.valor');
create policy ln_oportunidades_apagar on oportunidades for delete using (alcanca(meu_nivel('oportunidades', 'apagar'), dono_id, equipe_id));

create policy ln_contratos on contratos for select using (sou_interno() and alcanca(meu_nivel('contratos', 'ler'), dono_da_conta(conta_id)));
-- Contrato nasce sozinho da venda (função do servidor). Quem edita envia, assina, renova e encerra.
create policy ln_contratos_editar on contratos for update using (alcanca(meu_nivel('contratos', 'editar'), dono_da_conta(conta_id)));
create trigger conferir before update on contratos for each row execute function conferir_mudanca('contratos', '', '', 'valor_mensal=contratos.valor,desconto=contratos.valor,implantacao=contratos.valor');

create policy ln_agentes on agentes for select using (sou_interno() and alcanca(meu_nivel('agentes', 'ler'), dono_da_conta(conta_id)));
create policy ln_agentes_editar on agentes for update using (alcanca(meu_nivel('agentes', 'editar'), dono_da_conta(conta_id)));
create trigger conferir before update on agentes for each row execute function conferir_mudanca('agentes', '', '', 'chave_hash=agentes.chave');

create policy ln_consumo on consumo for select using (sou_interno() and alcanca(meu_nivel('consumo', 'ler'), dono_da_conta(conta_id)));

create policy ln_faturas on faturas for select using (sou_interno() and alcanca(meu_nivel('faturas', 'ler'), dono_da_conta(conta_id)));
-- Fatura nasce de gerar_faturas() (operacao.sql): o valor sai do contrato e do consumo medido.
create policy ln_faturas_editar on faturas for update using (alcanca(meu_nivel('faturas', 'editar'), dono_da_conta(conta_id)));
create trigger conferir before update on faturas for each row execute function conferir_mudanca('faturas', '', '', 'valor=faturas.valor');

-- Dados dos clientes dos clientes: só com acesso explícito (LGPD)
create policy ln_contatos on contatos for select using (sou_interno() and meu_nivel('dadosclientes', 'ler') = 3);
create policy ln_vendas on vendas for select using (sou_interno() and meu_nivel('dadosclientes', 'ler') = 3);

create policy ln_planos on planos for select using (auth.uid() is not null);

-- ---------- Painel de Acessos ----------
-- Equipe protegida: marcada na mão ou que dá poder sobre os acessos. Só administrador coloca ou tira gente.
create or replace function equipe_protegida(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select protegida or exists (
    select 1 from (values ('usuarios', 'criar'), ('usuarios', 'atribuir'), ('equipes', 'criar'), ('equipes', 'editar'), ('configuracoes', 'editar')) as p(tabela, privilegio)
     where (acessos -> 'tabelas' -> p.tabela ->> p.privilegio)::int > 0)
    from equipes where id = e
$$;

create or replace function posso_entregar_equipe(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_admin() or (not equipe_protegida(e) and case meu_nivel('usuarios', 'atribuir') when 3 then true when 0 then false else e in (select minhas_equipes()) end)
$$;

-- Vazio = pode mexer no acesso desta pessoa. Senão, o motivo.
create or replace function porque_nao_mexe(pessoa uuid, privilegio text default 'atribuir') returns text
language sql stable security definer set search_path = public as $$
  select case
    when m.id = eu_id() then 'Ninguém muda o próprio acesso'
    when sou_admin() then null
    when meu_nivel('usuarios', privilegio) = 0 then 'Você não entrega acesso nem bloqueia usuários'
    when m.admin then 'Só um administrador mexe em outro administrador'
    when exists (select 1 from membro_equipes me where me.membro_id = m.id and equipe_protegida(me.equipe_id)) then 'Essa pessoa está em uma equipe protegida'
    when meu_nivel('usuarios', privilegio) < 3 and m.status <> 'pendente' and not exists (select 1 from membro_equipes me where me.membro_id = m.id and me.equipe_id in (select minhas_equipes())) then 'Essa pessoa não é das suas equipes'
    end from membros m where m.id = pessoa
$$;

-- O acesso novo passa do teto? Só conta o que AUMENTOU.
create or replace function passa_do_teto(antes jsonb, novo jsonb, teto jsonb[]) returns boolean
language sql immutable as $$
  select exists (select 1 from jsonb_array_elements_text(coalesce(novo -> 'apps', '[]')) app
                  where not coalesce(antes -> 'apps', '[]') ? app and not exists (select 1 from unnest(teto) x where x -> 'apps' ? app))
      or exists (select 1 from jsonb_each(coalesce(novo -> 'tabelas', '{}')) t(tabela, privs), jsonb_each_text(privs) p(priv, nivel)
                  where nivel::int > coalesce((antes -> 'tabelas' -> tabela ->> priv)::int, 0)
                    and nivel::int > coalesce((select max((x -> 'tabelas' -> tabela ->> priv)::int) from unnest(teto) x), 0))
      or exists (select 1 from jsonb_each_text(coalesce(novo -> 'campos', '{}')) c(campo, nivel)
                  where nivel::int > coalesce((antes -> 'campos' ->> campo)::int, 0)
                    and nivel::int > coalesce((select max((x -> 'campos' ->> campo)::int) from unnest(teto) x), 0))
$$;
-- O máximo que dá para entregar como acesso individual: o que alguma equipe que a pessoa pode entregar já dá
create or replace function teto_de_entrega() returns jsonb[]
language sql stable security definer set search_path = public as $$
  select case when meu_nivel('usuarios', 'atribuir') < 3 then '{}' else array(select acessos from equipes where posso_entregar_equipe(id)) end
$$;

create policy ln_equipes on equipes for select using (sou_interno());
create policy ln_equipes_criar on equipes for insert with check (meu_nivel('equipes', 'criar') > 0 and (sou_admin() or not (protegida or passa_do_teto('{}', acessos, array(select minhas_fontes())))));
create policy ln_equipes_editar on equipes for update using (meu_nivel('equipes', 'editar') > 0 and (sou_admin() or not equipe_protegida(id)));
create policy ln_equipes_apagar on equipes for delete using (meu_nivel('equipes', 'apagar') > 0 and (sou_admin() or not equipe_protegida(id)));
create policy ln_envia on equipe_envia for select using (sou_interno());
create policy ln_envia_editar on equipe_envia for all using (meu_nivel('equipes', 'editar') > 0 and (sou_admin() or not equipe_protegida(de))) with check (meu_nivel('equipes', 'editar') > 0 and (sou_admin() or not equipe_protegida(de)));

create or replace function conferir_equipe() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not sou_admin() then
    if old.protegida <> new.protegida then raise exception 'Só um administrador protege uma equipe'; end if;
    if passa_do_teto(old.acessos, new.acessos, array(select minhas_fontes())) then raise exception 'Você só libera até o nível que você mesmo tem'; end if;
  end if;
  return new;
end $$;
create trigger conferir before update on equipes for each row execute function conferir_equipe();

-- Colega da LN aparece pelo nome para todos da LN; usuário de cliente, só para quem tem esse acesso
create policy ln_membros on membros for select using (id = eu_id() or conta_id = minha_conta() or (tipo = 'interno' and sou_interno()) or (tipo = 'cliente' and sou_interno() and alcanca(meu_nivel('membrosclientes', 'ler'), dono_da_conta(conta_id))));
create policy ln_membros_editar on membros for update using (sou_interno() and case tipo when 'interno' then meu_nivel('usuarios', 'criar') + meu_nivel('usuarios', 'editar') + meu_nivel('usuarios', 'atribuir') > 0 else alcanca(meu_nivel('membrosclientes', 'editar'), dono_da_conta(conta_id)) end);
create policy ln_membros_convidar on membros for insert with check (tipo = 'cliente' and not admin and posso_criar('membrosclientes', dono_da_conta(conta_id)));
create policy ln_membro_equipes on membro_equipes for select using (sou_interno());
create policy ln_membro_equipes_entrar on membro_equipes for insert with check (posso_entregar_equipe(equipe_id) and porque_nao_mexe(membro_id) is null);
create policy ln_membro_equipes_sair on membro_equipes for delete using (posso_entregar_equipe(equipe_id) and porque_nao_mexe(membro_id) is null);

create or replace function conferir_membro() returns trigger
language plpgsql set search_path = public as $$
declare mudou text[] := array_remove(colunas_mudadas(to_jsonb(old), to_jsonb(new)), 'ultimo_acesso'); nao text;
begin
  if current_user <> 'authenticated' or cardinality(mudou) = 0 then return new; end if;
  if old.id = eu_id() then raise exception 'Ninguém muda o próprio acesso'; end if;
  if old.tipo = 'cliente' then
    if not mudou <@ array['papel', 'status', 'nome'] then raise exception 'Aqui só mudam o nome, o perfil e a situação'; end if;
    return new;
  end if;
  if 'admin' = any (mudou) and not sou_admin() then raise exception 'Só um administrador escolhe outro administrador'; end if;
  if 'acessos' = any (mudou) then
    nao := porque_nao_mexe(old.id, 'atribuir');
    if nao is not null then raise exception '%', nao; end if;
    if not sou_admin() and passa_do_teto(old.acessos, new.acessos, teto_de_entrega()) then raise exception 'Esse acesso individual passa do que você pode entregar'; end if;
  end if;
  if 'status' = any (mudou) then
    if old.status = 'pendente' then
      if meu_nivel('usuarios', 'criar') = 0 then raise exception 'Você não pode liberar nem recusar cadastro novo'; end if;
    else
      nao := porque_nao_mexe(old.id, 'editar');
      if nao is not null then raise exception '%', nao; end if;
    end if;
  end if;
  if not mudou <@ array['admin', 'acessos', 'status'] and not sou_admin() then raise exception 'Só um administrador muda os dados do usuário'; end if;
  return new;
end $$;
create trigger conferir before update on membros for each row execute function conferir_membro();

create policy ln_auditoria on auditoria for select using (meu_nivel('auditoria', 'ler') > 0);

-- ---------- Portal do cliente (sempre preso à própria conta) ----------
create or replace function equipe_atende_cliente(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select fila ->> 'atende' in ('clientes', 'ambos') from equipes where id = e), false)
$$;
create policy cli_conta on contas for select using (id = minha_conta());
create policy cli_contratos on contratos for select using (conta_id = minha_conta() and meu_papel() = 'admin_cliente');
-- Contratar passa por contratar_plano() (operacao.sql): preço e desconto vêm do catálogo, não da tela.
create policy cli_agentes on agentes for select using (conta_id = minha_conta());
create policy cli_consumo on consumo for select using (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor'));
create policy cli_chamados on chamados for select using (conta_id = minha_conta());
-- Chamado do cliente nasce sem responsável, na fila de uma equipe que atende clientes. Depois ele só responde e dá a nota.
create policy cli_abrir_chamado on chamados for insert with check (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor') and origem = 'externo' and status = 'triagem' and nivel = 1 and responsavel_id is null and solicitante_id = eu_id() and equipe_atende_cliente(equipe_id));
create policy cli_responder_chamado on chamados for update using (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor')) with check (conta_id = minha_conta());
create policy cli_faturas on faturas for select using (conta_id = minha_conta() and meu_papel() = 'admin_cliente');
create policy cli_contatos on contatos for select using (conta_id = minha_conta());
create policy cli_contatos_editar on contatos for all
  using (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor', 'operador'))
  with check (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor', 'operador'));
create policy cli_vendas on vendas for select using (conta_id = minha_conta());
create policy cli_vendas_criar on vendas for insert with check (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor', 'operador'));
create policy cli_membros_editar on membros for update
  using (tipo = 'cliente' and conta_id = minha_conta() and meu_papel() = 'admin_cliente' and id <> eu_id())
  with check (tipo = 'cliente' and conta_id = minha_conta());
create policy cli_auditoria on auditoria for select using (conta_id = minha_conta() and meu_papel() = 'admin_cliente');

-- Auditoria: todo mundo registra o que fez; ninguém edita nem apaga (não há policy de update/delete).
create policy registrar_auditoria on auditoria for insert with check (auth.uid() is not null and (sou_interno() or conta_id = minha_conta()));

-- Cadastro: "Trabalho na LN" entra como pendente e sem equipe, e vira sozinho uma ocorrência na fila de
-- quem entrega acesso (gatilho pedido_de_acesso, na seção das filas).
-- Consumo e escritas dos agentes passam por uma função no servidor (Edge Function)
-- que confere a chave do agente e grava com a chave de serviço, sempre na conta dele.


-- =====================================================================
-- Tabelas da operação (atividades, propostas, metas, base de conhecimento,
-- conversa dos chamados, LGPD, custos, implantações, incidentes, regras)
-- =====================================================================
create table atividades (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('tarefa', 'ligacao', 'reuniao', 'email')),
  titulo text not null, notas text,
  conta_id uuid references contas(id), oportunidade_id uuid references oportunidades(id),
  dono_id uuid not null references membros(id),
  quando date not null, concluida boolean not null default false
);

create table propostas (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  oportunidade_id uuid not null references oportunidades(id),
  itens jsonb not null,                       -- [{ "plano_id": "...", "modelo_id": "...", "qtd": 1 }]
  implantacao numeric(10,2) check (implantacao >= 0), piloto jsonb, -- {"meta":"...","alvo":60,"medida":"marcados","dias":30}
  desconto numeric(4,3) not null default 0 check (desconto between 0 and 1),
  validade date not null,
  status text not null default 'rascunho' check (status in ('rascunho', 'enviada', 'aceita', 'recusada')),
  dono_id uuid references membros(id),
  criada_em timestamptz not null default now()
);

create table metas (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null references membros(id),
  mes text not null,                           -- AAAA-MM
  valor numeric(10,2) not null,
  unique (dono_id, mes)
);

create table artigos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null, categoria text not null, conteudo text not null,
  publico boolean not null default false,      -- aparece para clientes no portal
  autor_id uuid references membros(id), usos int not null default 0,
  atualizado_em timestamptz not null default now()
);

create table mensagens (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),     -- preenchida sozinha a partir do chamado
  chamado_id uuid not null references chamados(id) on delete cascade,
  autor_id uuid references membros(id),
  tipo text not null check (tipo in ('cliente', 'resposta', 'nota')),   -- nota = só a equipe vê
  texto text not null,
  quando timestamptz not null default now()
);

create table pedidos_lgpd (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  titular text not null, email text not null,
  tipo text not null check (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade')),
  status text not null default 'aberta' check (status in ('aberta', 'em_analise', 'concluida', 'negada')),
  aberta_em date not null default current_date,
  prazo date not null default (current_date + 15),
  responsavel_id uuid references membros(id)
);

create table custos_fixos (
  id uuid primary key default gen_random_uuid(),
  descricao text not null,
  categoria text not null check (categoria in ('infra', 'ferramenta', 'pessoal', 'outros')),
  valor_mensal numeric(10,2) not null, desde date not null default current_date
);

create or replace function conta_do_chamado() returns trigger
language plpgsql security definer set search_path = public as $$
begin select conta_id into new.conta_id from chamados where id = new.chamado_id; return new; end $$;
create trigger conta_do_chamado before insert on mensagens for each row execute function conta_do_chamado();

create table implantacoes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid,
  titulo text not null,
  etapa text not null default 'configurar' check (etapa in ('configurar', 'testar', 'homologar', 'publicado')),
  responsavel_id uuid references membros(id),
  checklist jsonb not null default '[]',          -- [{"item":"Contrato e anexo assinados","feito":false}]
  acompanhamento jsonb not null default '[]',     -- primeiros dias no ar
  homologacao jsonb,                              -- {"situacao":"pedida|aprovada|ajustes","por":"...","quando":"...","comentario":"..."}: só o cliente decide
  piloto jsonb, prazo date not null default (current_date + 15), publicada_em date,
  criada_em timestamptz not null default now(),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);

create table incidentes (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null, conta_id uuid not null references contas(id),
  tipo text not null check (tipo in ('erro', 'lentidao', 'fora_do_ar', 'resposta_ruim')),
  descricao text not null, resolvido boolean not null default false,
  responsavel_id uuid references membros(id),   -- quem assumiu no painel
  quando timestamptz not null default now(),
  -- Roteiro: pausar, avisar, corrigir e registrar
  vezes int not null default 1,                 -- o mesmo erro de novo soma aqui, não abre outro
  chaves text[] not null default '{}',          -- avisos já contados, para repetido não somar
  aviso text, avisado_em timestamptz,           -- o que o cliente lê no portal
  correcao text, resolvido_em timestamptz,      -- a causa e o que mudou
  check (not resolvido or btrim(coalesce(correcao, '')) <> ''),
  foreign key (agente_id, conta_id) references agentes(id, conta_id)
);

create table configuracoes (
  id int primary key default 1 check (id = 1),  -- uma linha só
  sla jsonb not null,                            -- { "alta": {"resposta": 2, "solucao": 24}, ... } em horas
  politicas jsonb not null,                      -- {"dois_fatores":true, ..., "ajuda_para":["<id da equipe>"]} = equipes para quem todo colaborador pode pedir ajuda
  -- Regras gerais dos agentes e preços de fora: aviso de franquia (%), guarda (dias), limite padrão (R$), dólar, R$ por mensagem, US$ por milhão de tokens
  agentes jsonb not null default '{"avisos_franquia":[80,100],"guarda_dias":180,"limite_padrao":150,"dolar":5.77,"whatsapp":0.035,"precos":{"haiku":{"entrada":0.10,"cache":0.01,"saida":0.50},"sonnet":{"entrada":2,"cache":0.10,"saida":10}}}'
);

alter table atividades enable row level security;
alter table propostas enable row level security;
alter table metas enable row level security;
alter table artigos enable row level security;
alter table mensagens enable row level security;
alter table pedidos_lgpd enable row level security;
alter table custos_fixos enable row level security;
alter table implantacoes enable row level security;
alter table incidentes enable row level security;
alter table configuracoes enable row level security;

-- Equipe da LN
create policy ln_atividades on atividades for select using (alcanca(meu_nivel('atividades', 'ler'), dono_id));
create policy ln_atividades_criar on atividades for insert with check (posso_criar('atividades', dono_id));
create policy ln_atividades_apagar on atividades for delete using (alcanca(meu_nivel('atividades', 'apagar'), dono_id));
create policy ln_atividades_editar on atividades for update using (alcanca(meu_nivel('atividades', 'editar'), dono_id));
create policy ln_propostas on propostas for select using (alcanca(meu_nivel('propostas', 'ler'), dono_id));
create policy ln_propostas_criar on propostas for insert with check (posso_criar('propostas', dono_id));
create policy ln_propostas_editar on propostas for update using (alcanca(meu_nivel('propostas', 'editar'), dono_id));
create policy ln_metas on metas for select using (alcanca(meu_nivel('metas', 'ler'), dono_id));
create policy ln_metas_editar on metas for all using (meu_nivel('metas', 'editar') > 0);
create policy ln_artigos on artigos for select using (sou_interno() and meu_nivel('artigos', 'ler') > 0);
create policy ln_artigos_criar on artigos for insert with check (posso_criar('artigos', autor_id));
create policy ln_artigos_editar on artigos for update using (alcanca(meu_nivel('artigos', 'editar'), autor_id));
create policy ln_artigos_apagar on artigos for delete using (alcanca(meu_nivel('artigos', 'apagar'), autor_id));
create policy ln_lgpd on pedidos_lgpd for select using (sou_interno() and alcanca(meu_nivel('lgpd', 'ler'), coalesce(responsavel_id, dono_da_conta(conta_id))));
create policy ln_lgpd_criar on pedidos_lgpd for insert with check (posso_criar('lgpd', responsavel_id));
create policy ln_lgpd_editar on pedidos_lgpd for update using (alcanca(meu_nivel('lgpd', 'editar'), coalesce(responsavel_id, dono_da_conta(conta_id))) or posso_atribuir('lgpd', responsavel_id, null, conta_id)) with check (sou_interno());
create trigger conferir before update on pedidos_lgpd for each row execute function conferir_mudanca('lgpd', 'responsavel_id', '', '');
create policy ln_custos on custos_fixos for select using (meu_nivel('custos', 'ler') > 0);
create policy ln_custos_criar on custos_fixos for insert with check (meu_nivel('custos', 'criar') > 0);
create policy ln_custos_apagar on custos_fixos for delete using (meu_nivel('custos', 'apagar') > 0);
-- Implantação nasce sozinha da proposta aceita (função do servidor)
create policy ln_implantacoes on implantacoes for select using (sou_interno() and alcanca(meu_nivel('implantacoes', 'ler'), coalesce(responsavel_id, dono_da_conta(conta_id))));
create policy ln_implantacoes_editar on implantacoes for update using (alcanca(meu_nivel('implantacoes', 'editar'), coalesce(responsavel_id, dono_da_conta(conta_id))) or posso_atribuir('implantacoes', responsavel_id, null, conta_id)) with check (sou_interno());
create trigger conferir before update on implantacoes for each row execute function conferir_mudanca('implantacoes', 'responsavel_id', '', '');
create policy ln_incidentes on incidentes for select using (sou_interno() and alcanca(meu_nivel('incidentes', 'ler'), coalesce(responsavel_id, dono_da_conta(conta_id))));
create policy ln_incidentes_criar on incidentes for insert with check (posso_criar('incidentes', responsavel_id));
create policy ln_incidentes_editar on incidentes for update using (alcanca(meu_nivel('incidentes', 'editar'), coalesce(responsavel_id, dono_da_conta(conta_id))) or posso_atribuir('incidentes', responsavel_id, null, conta_id)) with check (sou_interno());
create trigger conferir before update on incidentes for each row execute function conferir_mudanca('incidentes', 'responsavel_id', '', '');
create policy ln_config on configuracoes for select using (sou_interno());
create policy ln_config_editar on configuracoes for update using (meu_nivel('configuracoes', 'editar') > 0);

-- Clientes: artigos públicos e a conversa dos próprios chamados (nunca as notas internas)
create policy cli_artigos on artigos for select using (publico and auth.uid() is not null);
create policy cli_mensagens on mensagens for select using (
  tipo <> 'nota' and exists (select 1 from chamados c where c.id = chamado_id and c.conta_id = minha_conta()));
create policy cli_mensagens_criar on mensagens for insert with check (
  tipo = 'cliente' and autor_id = eu_id() and exists (select 1 from chamados c where c.id = chamado_id and c.conta_id = minha_conta()));

-- =====================================================================
-- Filas: chamados de clientes, ocorrências internas e problemas
-- A equipe da fila é quem mexe. Quem pediu, quem já passou o chamado adiante e
-- o dono da conta do cliente acompanham, sem mexer.
-- =====================================================================
create or replace function posso_pedir_ajuda(equipe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_interno() and (posso_mandar(equipe, 'criar') or exists (select 1 from configuracoes where politicas -> 'ajuda_para' ? equipe::text))
$$;

create policy ln_chamados on chamados for select using (sou_interno() and (
  alcanca(meu_nivel('chamados', 'ler'), responsavel_id, equipe_id)
  or solicitante_id = eu_id()
  or passou_por && array(select minhas_equipes())
  or (origem = 'externo' and meu_nivel('chamados', 'ler') > 0 and alcanca(meu_nivel('chamados', 'ler'), dono_da_conta(conta_id)))));
-- Pedir ajuda é liberado para as equipes das Regras de segurança. O resto depende de "Criar" e da lista de envio.
create policy ln_chamados_criar on chamados for insert with check (sou_interno() and (
  posso_criar('chamados', responsavel_id, equipe_id)
  or (origem = 'interno' and solicitante_id = eu_id() and responsavel_id is null and posso_pedir_ajuda(equipe_id))));
create policy ln_chamados_editar on chamados for update using (sou_interno() and (
  alcanca(meu_nivel('chamados', 'editar'), responsavel_id, equipe_id) or posso_atribuir('chamados', responsavel_id, equipe_id) or solicitante_id = eu_id())) with check (sou_interno());

create or replace function conferir_chamado() returns trigger
language plpgsql set search_path = public as $$
declare mudou text[] := colunas_mudadas(to_jsonb(old), to_jsonb(new)); so_respondeu boolean;
begin
  if current_user = 'authenticated' then
    if 'avaliacao' = any (mudou) and old.solicitante_id is distinct from eu_id() then raise exception 'Só quem pediu dá a nota do atendimento'; end if;
    -- Quem pediu responde (o que tira da pausa) e dá a nota
    so_respondeu := mudou <@ array['avaliacao', 'status'] and (not 'status' = any (mudou) or (old.status = 'aguardando' and new.status in ('triagem', 'desenvolvimento')));
    if not sou_interno() then
      if not so_respondeu then raise exception 'Quem muda o chamado é o atendimento'; end if;
    elsif not (so_respondeu and old.solicitante_id = eu_id()) then
      perform conferir_linha('chamados', to_jsonb(old), to_jsonb(new), 'responsavel_id', array['status', 'nivel', 'categoria', 'primeira_resposta_em'], '{}');
    end if;
  end if;
  -- O que o próprio banco cuida: quem passou continua acompanhando, e o prazo para enquanto espera a resposta
  if new.equipe_id is distinct from old.equipe_id and old.equipe_id is not null then
    new.passou_por := array(select distinct e from unnest(old.passou_por || old.equipe_id) e where e is distinct from new.equipe_id);
  end if;
  if new.status = 'aguardando' and old.status <> 'aguardando' then
    new.pausado_em := now(); new.primeira_resposta_em := coalesce(new.primeira_resposta_em, now());
  elsif old.status = 'aguardando' and new.status <> 'aguardando' then
    new.pausa := old.pausa + coalesce(now() - old.pausado_em, '0'); new.pausado_em := null;
  end if;
  if new.status in ('entregue', 'recusado') and old.status not in ('entregue', 'recusado') then new.resolvido_em := now(); end if;
  return new;
end $$;
create trigger conferir before update on chamados for each row execute function conferir_chamado();

create or replace function numerar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.numero := case when tg_table_name = 'problemas' then 'PB' when to_jsonb(new) ->> 'origem' = 'interno' then 'OC' else 'CH' end || '-' || lpad(nextval('numero_atendimento')::text, 4, '0');
  return new;
end $$;
create trigger numerar before insert on chamados for each row execute function numerar();
create trigger numerar before insert on problemas for each row execute function numerar();

-- Conversa: nota interna é só de quem cuida ou já cuidou. Ninguém muda nem apaga mensagem.
create policy ln_mensagens on mensagens for select using (sou_interno() and exists (
  select 1 from chamados c where c.id = chamado_id
     and (mensagens.tipo <> 'nota' or alcanca(meu_nivel('chamados', 'ler'), c.responsavel_id, c.equipe_id) or c.passou_por && array(select minhas_equipes()))));
create policy ln_mensagens_criar on mensagens for insert with check (sou_interno() and autor_id = eu_id() and exists (
  select 1 from chamados c where c.id = chamado_id
     and ((mensagens.tipo = 'cliente' and c.solicitante_id = eu_id()) or (mensagens.tipo <> 'cliente' and alcanca(meu_nivel('chamados', 'editar'), c.responsavel_id, c.equipe_id)))));

-- Problemas: cada equipe vê os seus. Acompanha quem registrou, quem passou adiante e quem tem ocorrência ligada.
create or replace function tenho_ocorrencia_ligada(problema uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chamados c where c.problema_id = problema and c.equipe_id in (select minhas_equipes()))
$$;
create policy ln_problemas on problemas for select using (sou_interno() and (
  alcanca(meu_nivel('problemas', 'ler'), responsavel_id, equipe_id)
  or (meu_nivel('problemas', 'ler') > 0 and (criado_por = eu_id() or passou_por && array(select minhas_equipes()) or tenho_ocorrencia_ligada(id)))));
create policy ln_problemas_criar on problemas for insert with check (criado_por = eu_id() and posso_criar('problemas', responsavel_id, equipe_id));
create policy ln_problemas_editar on problemas for update using (alcanca(meu_nivel('problemas', 'editar'), responsavel_id, equipe_id) or posso_atribuir('problemas', responsavel_id, equipe_id)) with check (sou_interno());
create or replace function conferir_problema() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then perform conferir_linha('problemas', to_jsonb(old), to_jsonb(new), 'responsavel_id', '{}', '{}'); end if;
  if new.equipe_id is distinct from old.equipe_id then new.passou_por := array(select distinct e from unnest(old.passou_por || old.equipe_id) e where e is distinct from new.equipe_id); end if;
  return new;
end $$;
create trigger conferir before update on problemas for each row execute function conferir_problema();

-- Resolver o problema fecha as ocorrências ligadas, mesmo as de outras equipes, e avisa quem pediu
create or replace function resolver_problema(problema uuid) returns int
language plpgsql security definer set search_path = public as $$
declare pb problemas; quantas int;
begin
  select * into pb from problemas where id = problema;
  if pb.id is null or not alcanca(meu_nivel('problemas', 'editar'), pb.responsavel_id, pb.equipe_id) then raise exception 'Você não cuida deste problema'; end if;
  update problemas set status = 'resolvido', resolvido_em = now() where id = pb.id;
  with fechadas as (update chamados set status = 'entregue' where problema_id = pb.id and status not in ('entregue', 'recusado') returning id)
  insert into mensagens (chamado_id, tipo, texto)
    select id, 'resposta', 'Corrigimos a causa: ' || pb.titulo || '. Se ainda acontecer, é só abrir de novo.' from fechadas;
  get diagnostics quantas = row_count;
  return quantas;
end $$;

-- Cadastro novo de colaborador vira ocorrência na fila da equipe que entrega acesso
create or replace function pedido_de_acesso() returns trigger
language plpgsql security definer set search_path = public as $$
declare quem uuid := (select id from equipes where fila -> 'assuntos' ? 'Acesso a sistema' order by criada_em limit 1);
begin
  -- area_pedida só vem de quem se cadastrou sozinho
  if new.tipo = 'interno' and new.area_pedida is not null and quem is not null then
    insert into chamados (conta_id, titulo, descricao, tipo, origem, canal, categoria, prioridade, equipe_id, solicitante_id, membro_id)
    values (new.conta_id, 'Cadastro novo: ' || new.nome, 'Se cadastrou como colaborador da LN.' || coalesce(' Cargo: ' || new.cargo || '.', '') || coalesce(' Disse que trabalha em: ' || new.area_pedida || '.', ''),
            'interno', 'interno', 'interno', 'Acesso a sistema', 'alta', quem, new.id, new.id);
  end if;
  return new;
end $$;
create trigger pedido_de_acesso after insert on membros for each row execute function pedido_de_acesso();

-- =====================================================================
-- Exibições (filtros salvos) e painéis — área Desenvolvimento
-- O filtro é guardado em JSON e aplicado DEPOIS das regras acima:
-- a mesma exibição traz registros diferentes para cada pessoa.
-- =====================================================================
create table exibicoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null, descricao text,
  tabela text not null,                  -- id da tabela no catálogo de metadados
  colunas text[] not null default '{}',
  filtro jsonb not null,                 -- { juncao: 'e'|'ou', itens: [condição | grupo] }
  ordem jsonb,
  sistema boolean not null default false, -- true = para todos
  dono_id uuid references membros(id),
  equipe_id uuid references equipes(id),  -- preenchida = para esta equipe
  atualizada_em timestamptz not null default now()
);

create table paineis (
  id uuid primary key default gen_random_uuid(),
  nome text not null, descricao text,
  app text not null check (app in ('vendas', 'marketing', 'atendimento', 'contratos', 'financeiro', 'ia')),
  formato text not null, colunas int not null check (colunas between 2 and 4),
  componentes jsonb not null default '[]',
  sistema boolean not null default false,
  dono_id uuid references membros(id),
  equipe_id uuid references equipes(id),
  atualizado_em timestamptz not null default now()
);

alter table exibicoes enable row level security;
alter table paineis enable row level security;

-- "Personalização do sistema": próprio = só para mim · equipe = para uma equipe minha · tudo = para todos da LN
create or replace function posso_personalizar(privilegio text, sistema boolean, dono uuid, equipe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_interno() and coalesce(case
    when n = 3 then true
    when sistema then false
    when equipe is not null then n = 2 and equipe in (select minhas_equipes())
    else n >= 1 and dono = eu_id() end, false)
  from (select meu_nivel('personalizacao', privilegio) as n) x
$$;
create or replace function vejo_personalizado(sistema boolean, dono uuid, equipe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sou_interno() and coalesce(sistema or dono = eu_id() or equipe in (select minhas_equipes()) or (equipe is not null and sou_admin()), false)
$$;
create policy ln_exibicoes on exibicoes for select using (vejo_personalizado(sistema, dono_id, equipe_id));
create policy ln_exibicoes_criar on exibicoes for insert with check (posso_personalizar('criar', sistema, dono_id, equipe_id));
create policy ln_exibicoes_editar on exibicoes for update using (posso_personalizar('editar', sistema, dono_id, equipe_id)) with check (posso_personalizar('editar', sistema, dono_id, equipe_id));
create policy ln_exibicoes_apagar on exibicoes for delete using (posso_personalizar('apagar', sistema, dono_id, equipe_id));
create policy ln_paineis on paineis for select using (vejo_personalizado(sistema, dono_id, equipe_id));
create policy ln_paineis_criar on paineis for insert with check (posso_personalizar('criar', sistema, dono_id, equipe_id));
create policy ln_paineis_editar on paineis for update using (posso_personalizar('editar', sistema, dono_id, equipe_id)) with check (posso_personalizar('editar', sistema, dono_id, equipe_id));
create policy ln_paineis_apagar on paineis for delete using (posso_personalizar('apagar', sistema, dono_id, equipe_id));

-- =====================================================================
-- Hub de Marketing
-- Mesma estrutura do Meta: campanha -> conjunto -> anúncio, e uma linha de
-- resultado por anúncio por dia. Quem grava o resultado é o servidor
-- (tarefa agendada que lê a API do Meta), nunca a tela.
-- =====================================================================
create table projetos_mkt (
  id uuid primary key default gen_random_uuid(),
  nome text not null, descricao text not null default '', link text, cor text not null default 'azul',
  ativo boolean not null default true,
  conta_id uuid references contas(id),            -- preenchido = os contatos vão para o CRM desta conta (ex.: uAIInvest)
  atencao text
);

create table publicos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, tipo text not null check (tipo in ('interesse', 'parecido', 'quente')),
  local text not null, idade_min int not null default 18 check (idade_min >= 18), idade_max int not null default 65,
  interesses text[] not null default '{}', tamanho bigint,
  meta_id text unique
);

create table campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null, projeto_id uuid not null references projetos_mkt(id),
  objetivo text not null check (objetivo in ('reconhecimento', 'trafego', 'engajamento', 'leads', 'vendas')),
  destino text not null check (destino in ('whatsapp', 'site', 'formulario')),
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovacao', 'pronta', 'ativa', 'pausada', 'encerrada')),
  orcamento_diario numeric(10,2) not null check (orcamento_diario > 0),   -- campo sensível
  inicio date not null, fim date check (fim is null or fim >= inicio),
  custo_lead_max numeric(10,2),
  responsavel_id uuid references membros(id),
  aprovada_por uuid references membros(id), aprovada_em timestamptz,
  observacao text,
  meta_id text unique,                            -- número da campanha no Meta, quando existir lá
  criada_em timestamptz not null default now()
);

create table conjuntos (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references campanhas(id) on delete cascade,
  nome text not null, publico_id uuid references publicos(id), meta_id text unique
);

create table criativos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, projeto_id uuid not null references projetos_mkt(id),
  formato text not null check (formato in ('imagem', 'video', 'carrossel', 'story')),
  titulo text not null, texto text not null default '', botao text not null default 'Saiba mais',
  arquivo_url text,
  status text not null default 'ideia' check (status in ('ideia', 'producao', 'aprovacao', 'aprovado', 'reprovado')),
  comentario text, responsavel_id uuid references membros(id),
  criado_em timestamptz not null default now()
);

create table anuncios (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references conjuntos(id) on delete cascade,
  criativo_id uuid not null references criativos(id),
  nome text not null,
  status text not null default 'pausado' check (status in ('ativo', 'pausado', 'em_analise', 'reprovado')),
  meta_id text unique
);

create table desempenho_anuncios (
  anuncio_id uuid not null references anuncios(id) on delete cascade,
  data date not null,
  gasto numeric(10,2) not null default 0,         -- sem imposto, igual ao Meta (campo sensível)
  impressoes int not null default 0, cliques int not null default 0, leads int not null default 0,
  primary key (anuncio_id, data)
);

create table leads_mkt (
  id uuid primary key default gen_random_uuid(),
  nome text not null, telefone text, email text, cidade text,   -- telefone e e-mail: campo sensível
  campanha_id uuid references campanhas(id), anuncio_id uuid references anuncios(id),
  canal text not null check (canal in ('whatsapp', 'site', 'formulario')),
  mensagem text,
  status text not null default 'novo' check (status in ('novo', 'conversa', 'encaminhado', 'descartado')),
  motivo text, responsavel_id uuid references membros(id),
  oportunidade_id uuid references oportunidades(id), conta_destino uuid references contas(id),
  recebido_em timestamptz not null default now()
);

alter table oportunidades add column campanha_id uuid references campanhas(id);

create table marketing_config (
  id int primary key default 1 check (id = 1),    -- uma linha só
  teto_mensal numeric(10,2) not null, alerta_pct numeric(3,2) not null default 0.80 check (alerta_pct between 0 and 1),
  custo_lead_max numeric(10,2) not null, imposto_meta numeric(5,4) not null default 0.1215,
  encaminhar_sozinho boolean not null default false
);

-- A chave do Meta fica no cofre de segredos do servidor. Aqui só o estado da ligação.
create table conexoes_externas (
  servico text primary key,                       -- 'meta'
  conectado boolean not null default false,
  etapas jsonb not null default '[]',
  ultima_leitura timestamptz, ultimo_erro text
);

-- Verba: ninguém põe campanha no ar sem aprovação, e só quem pode aprovar verba aprova ou aumenta
create or replace function conferir_verba() returns trigger
language plpgsql security definer set search_path = public as $$
declare aprova boolean := meu_nivel('verbamkt', 'editar') > 0;
begin
  if new.status in ('pronta', 'ativa', 'pausada') and new.aprovada_por is null then
    raise exception 'A verba desta campanha ainda não foi aprovada';
  end if;
  if tg_op = 'INSERT' then
    if new.aprovada_por is not null and not aprova then raise exception 'Você não pode aprovar verba'; end if;
  else
    if new.aprovada_por is distinct from old.aprovada_por and new.aprovada_por is not null and not aprova then
      raise exception 'Você não pode aprovar verba';
    end if;
    if old.aprovada_por is not null and new.orcamento_diario > old.orcamento_diario and not aprova then
      raise exception 'Aumentar a verba de uma campanha aprovada precisa de aprovação';
    end if;
  end if;
  return new;
end $$;
create trigger campanhas_verba before insert or update on campanhas for each row execute function conferir_verba();

alter table projetos_mkt enable row level security;
alter table publicos enable row level security;
alter table campanhas enable row level security;
alter table conjuntos enable row level security;
alter table criativos enable row level security;
alter table anuncios enable row level security;
alter table desempenho_anuncios enable row level security;
alter table leads_mkt enable row level security;
alter table marketing_config enable row level security;
alter table conexoes_externas enable row level security;

create policy ln_projetos_mkt on projetos_mkt for select using (sou_interno() and meu_nivel('campanhas', 'ler') > 0);
create policy ln_projetos_mkt_criar on projetos_mkt for insert with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_projetos_mkt_editar on projetos_mkt for update using (meu_nivel('campanhas', 'editar') > 0);
create policy ln_projetos_mkt_apagar on projetos_mkt for delete using (meu_nivel('campanhas', 'apagar') > 0);
create policy ln_publicos on publicos for select using (sou_interno() and meu_nivel('campanhas', 'ler') > 0);
create policy ln_publicos_criar on publicos for insert with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_publicos_editar on publicos for update using (meu_nivel('campanhas', 'editar') > 0);
create policy ln_publicos_apagar on publicos for delete using (meu_nivel('campanhas', 'apagar') > 0);
create policy ln_campanhas on campanhas for select using (sou_interno() and alcanca(meu_nivel('campanhas', 'ler'), responsavel_id));
create policy ln_campanhas_criar on campanhas for insert with check (posso_criar('campanhas', responsavel_id));
create policy ln_campanhas_editar on campanhas for update using (alcanca(meu_nivel('campanhas', 'editar'), responsavel_id) or posso_atribuir('campanhas', responsavel_id) or meu_nivel('verbamkt', 'editar') > 0) with check (sou_interno());
create policy ln_campanhas_apagar on campanhas for delete using (alcanca(meu_nivel('campanhas', 'apagar'), responsavel_id));
-- Quem cuida da verba aprova, devolve e muda o valor, mesmo sem poder mexer no resto da campanha
create or replace function conferir_campanha() returns trigger
language plpgsql set search_path = public as $$
declare d jsonb := to_jsonb(new);
begin
  if current_user = 'authenticated' then
    if meu_nivel('verbamkt', 'editar') > 0 then d := d || jsonb_build_object('status', old.status, 'aprovada_por', old.aprovada_por, 'aprovada_em', old.aprovada_em, 'orcamento_diario', old.orcamento_diario); end if;
    perform conferir_linha('campanhas', to_jsonb(old), d, 'responsavel_id', '{}', '{}');
  end if;
  return new;
end $$;
create trigger conferir before update on campanhas for each row execute function conferir_campanha();
create policy ln_conjuntos on conjuntos for select using (exists (select 1 from campanhas c where c.id = campanha_id));
create policy ln_conjuntos_criar on conjuntos for insert with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_conjuntos_editar on conjuntos for update using (meu_nivel('campanhas', 'editar') > 0);
create policy ln_conjuntos_apagar on conjuntos for delete using (meu_nivel('campanhas', 'apagar') > 0);
create policy ln_anuncios on anuncios for select using (exists (select 1 from conjuntos c where c.id = conjunto_id));
create policy ln_anuncios_criar on anuncios for insert with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_anuncios_editar on anuncios for update using (meu_nivel('campanhas', 'editar') > 0);
create policy ln_anuncios_apagar on anuncios for delete using (meu_nivel('campanhas', 'apagar') > 0);
create policy ln_criativos on criativos for select using (sou_interno() and alcanca(meu_nivel('criativos', 'ler'), responsavel_id));
create policy ln_criativos_criar on criativos for insert with check (posso_criar('criativos', responsavel_id));
create policy ln_criativos_editar on criativos for update using (alcanca(meu_nivel('criativos', 'editar'), responsavel_id) or posso_atribuir('criativos', responsavel_id)) with check (sou_interno());
create policy ln_criativos_apagar on criativos for delete using (alcanca(meu_nivel('criativos', 'apagar'), responsavel_id));
create trigger conferir before update on criativos for each row execute function conferir_mudanca('criativos', 'responsavel_id', 'status', '');
-- Resultado: só leitura. Não existe regra de escrita, então só a chave do servidor grava.
create policy ln_desempenho on desempenho_anuncios for select using (exists (select 1 from anuncios a where a.id = anuncio_id));
create policy ln_leads on leads_mkt for select using (sou_interno() and alcanca(meu_nivel('leadsmkt', 'ler'), responsavel_id));
create policy ln_leads_criar on leads_mkt for insert with check (posso_criar('leadsmkt', responsavel_id));
create policy ln_leads_editar on leads_mkt for update using (alcanca(meu_nivel('leadsmkt', 'editar'), responsavel_id) or posso_atribuir('leadsmkt', responsavel_id)) with check (sou_interno());
create trigger conferir before update on leads_mkt for each row execute function conferir_mudanca('leadsmkt', 'responsavel_id', 'status', '');
create policy ln_mkt_config on marketing_config for select using (sou_interno() and meu_nivel('verbamkt', 'ler') > 0);
create policy ln_mkt_config_editar on marketing_config for update using (meu_nivel('verbamkt', 'editar') > 0);
create policy ln_conexoes on conexoes_externas for select using (sou_interno() and meu_nivel('integracoes', 'ler') > 0);
create policy ln_conexoes_editar on conexoes_externas for update using (meu_nivel('integracoes', 'editar') > 0);

-- =====================================================================
-- Início: geral da empresa
-- A diretoria vê os totais da empresa inteira, mesmo sem acesso a cada
-- registro. Por isso é uma função que só devolve números somados.
-- =====================================================================
create or replace function resumo_empresa() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare imposto numeric := coalesce((select imposto_meta from marketing_config where id = 1), 0.1215);
begin
  if not sou_interno() or meu_nivel('iniciogeral', 'ler') = 0 then
    raise exception 'Sem acesso ao resumo geral da empresa';
  end if;
  return jsonb_build_object(
    'clientes_ativos', (select count(*) from contas where status = 'ativa' and tipo <> 'principal'),
    'receita_mes', (select coalesce(sum(valor_mensal * (1 - desconto)), 0) from contratos where status = 'assinado'),
    'custos_fixos', (select coalesce(sum(valor_mensal), 0) from custos_fixos),
    'custo_ia_whatsapp_30d', (select coalesce(sum(custo_ia + custo_whatsapp), 0) from consumo where dia > current_date - 30),
    'anuncios_30d', (select coalesce(sum(gasto), 0) from desempenho_anuncios where data > current_date - 30),
    'anuncios_30d_com_imposto', (select coalesce(sum(gasto), 0) * (1 + imposto) from desempenho_anuncios where data > current_date - 30),
    'contatos_30d', (select count(*) from leads_mkt where recebido_em >= now() - interval '30 days'),
    'negocios_abertos', (select count(*) from oportunidades where etapa not in ('ganha', 'perdida')),
    'clientes_com_contrato', (select count(distinct conta_id) from contratos where tipo = 'mestre' and status = 'assinado'),
    'agentes_no_ar', (select count(*) from agentes where status = 'ativo'),
    'nota_dos_clientes', (select round(avg(avaliacao), 1) from chamados where origem = 'externo' and avaliacao is not null),
    'pedidos_abertos', (select count(*) from chamados where status not in ('entregue', 'recusado')),
    'campanhas_para_aprovar', (select count(*) from campanhas where status = 'aprovacao')
  );
end $$;

-- =====================================================================
-- Campos sensíveis
-- O navegador perde a leitura direta destas colunas: elas só saem pelas
-- views abaixo, que escondem ou mascaram conforme meu_campo().
-- As views rodam com a permissão do dono do banco, por isso cada uma repete
-- a regra de quem pode ver a linha.
-- =====================================================================
create or replace function mascarar_fim(t text) returns text language sql immutable as $$ select '••••' || right(t, 4) $$;
create or replace function mascarar_email(t text) returns text language sql immutable as $$ select '••••@' || split_part(t, '@', 2) $$;

create view v_contas as
  select id, nome, tipo, status, dono_id, codigo_convite, criada_em,
         case when not sou_interno() or meu_campo('contas.desconto') >= 2 then desconto end as desconto
    from contas where (sou_interno() and alcanca(meu_nivel('contas', 'ler'), dono_id)) or id = minha_conta();

create view v_membros as
  select id, conta_id, tipo, nome, cargo, status, admin, papel, area_pedida, criado_em, ultimo_acesso,
         case when id = eu_id() or not sou_interno() then email
              when meu_campo(case when tipo = 'interno' then 'usuarios.email' else 'membrosclientes.email' end) >= 2 then email
              when meu_campo(case when tipo = 'interno' then 'usuarios.email' else 'membrosclientes.email' end) = 1 then mascarar_email(email) end as email
    from membros
   where id = eu_id() or conta_id = minha_conta() or (tipo = 'interno' and sou_interno()) or (tipo = 'cliente' and sou_interno() and alcanca(meu_nivel('membrosclientes', 'ler'), dono_da_conta(conta_id)));

create view v_planos as
  select id, grupo, nome, inclui, preco_mensal, respostas_incluidas, whatsapp, ativo,
         case when sou_interno() and meu_campo('planos.custo') >= 2 then custo_estimado end as custo_estimado
    from planos where auth.uid() is not null;

create view v_oportunidades as
  select id, titulo, conta_id, empresa, contato, email, etapa, plano_id, origem, campanha_id, dono_id, equipe_id, criada_em,
         case when meu_campo('oportunidades.valor') >= 2 then valor_mensal end as valor_mensal
    from oportunidades where sou_interno() and alcanca(meu_nivel('oportunidades', 'ler'), dono_id, equipe_id);

create view v_contratos as
  select id, conta_id, tipo, plano_id, titulo, status, inicio, fim, renovacao_automatica, arquivo_url, implantacao_cobrada,
         case when not sou_interno() or meu_campo('contratos.valor') >= 2 then valor_mensal end as valor_mensal,
         case when not sou_interno() or meu_campo('contratos.valor') >= 2 then implantacao end as implantacao,
         case when not sou_interno() or meu_campo('contas.desconto') >= 2 then desconto end as desconto
    from contratos
   where (sou_interno() and alcanca(meu_nivel('contratos', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() = 'admin_cliente');

-- O cliente vê o agente dele, sem limite de gasto nem de onde ele foi copiado
create view v_agentes as
  select id, conta_id, contrato_id, plano_id, nome, canal, status, pausado_por, externo, versao, ultimo_sinal, criado_em,
         case when sou_interno() then modelo_id end as modelo_id, case when sou_interno() then modelo end as modelo,
         case when sou_interno() and meu_campo('consumo.custo') >= 2 then limite_gasto end as limite_gasto
    from agentes where (sou_interno() and alcanca(meu_nivel('agentes', 'ler'), dono_da_conta(conta_id))) or conta_id = minha_conta();

create view v_consumo as
  select conta_id, agente_id, dia, respostas, conversas, resolvidas, erros, tokens_entrada, tokens_cache, tokens_saida, mensagens_whatsapp, tempo_ms,
         case when sou_interno() and meu_campo('consumo.custo') >= 2 then custo_ia end as custo_ia,
         case when sou_interno() and meu_campo('consumo.custo') >= 2 then custo_whatsapp end as custo_whatsapp
    from consumo
   where (sou_interno() and alcanca(meu_nivel('consumo', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor'));

create view v_faturas as
  select id, conta_id, competencia, status, vencimento,
         case when not sou_interno() or meu_campo('faturas.valor') >= 2 then itens end as itens,
         case when not sou_interno() or meu_campo('faturas.valor') >= 2 then valor end as valor
    from faturas
   where (sou_interno() and alcanca(meu_nivel('faturas', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() = 'admin_cliente');

create view v_contatos as
  select id, conta_id, nome, origem, etapa, criado_por_agente, autorizou, pediu_parar, atualizado_em,
         case when not sou_interno() or meu_campo('dadosclientes.telefone') >= 2 then telefone
              when meu_campo('dadosclientes.telefone') = 1 then mascarar_fim(telefone) end as telefone
    from contatos where (sou_interno() and meu_nivel('dadosclientes', 'ler') = 3) or conta_id = minha_conta();

create view v_campanhas as
  select id, nome, projeto_id, objetivo, destino, status, inicio, fim, responsavel_id, aprovada_por, aprovada_em, observacao, meta_id, criada_em,
         case when meu_campo('campanhas.gasto') >= 2 then orcamento_diario end as orcamento_diario,
         case when meu_campo('campanhas.gasto') >= 2 then custo_lead_max end as custo_lead_max
    from campanhas where sou_interno() and alcanca(meu_nivel('campanhas', 'ler'), responsavel_id);

create view v_desempenho as
  select d.anuncio_id, d.data, d.impressoes, d.cliques, d.leads,
         case when meu_campo('campanhas.gasto') >= 2 then d.gasto end as gasto
    from desempenho_anuncios d
    join anuncios a on a.id = d.anuncio_id
    join conjuntos j on j.id = a.conjunto_id
    join campanhas c on c.id = j.campanha_id
   where sou_interno() and alcanca(meu_nivel('campanhas', 'ler'), c.responsavel_id);

create view v_leads as
  select id, nome, cidade, campanha_id, anuncio_id, canal, mensagem, status, motivo, responsavel_id, oportunidade_id, conta_destino, recebido_em,
         case when meu_campo('leadsmkt.contato') >= 2 then telefone when meu_campo('leadsmkt.contato') = 1 then mascarar_fim(telefone) end as telefone,
         case when meu_campo('leadsmkt.contato') >= 2 then email when meu_campo('leadsmkt.contato') = 1 then mascarar_email(email) end as email
    from leads_mkt where sou_interno() and alcanca(meu_nivel('leadsmkt', 'ler'), responsavel_id);

-- "authenticated" e "anon" são os papéis que o Supabase usa para quem acessa pelo navegador
do $$
declare
  r record;
  colunas text;
begin
  execute 'revoke all on all tables in schema public from anon';
  execute 'grant select, insert, update, delete on all tables in schema public to authenticated';
  for r in select * from (values
    ('contas', array['desconto']), ('membros', array['email']), ('planos', array['custo_estimado']),
    ('oportunidades', array['valor_mensal']), ('contratos', array['valor_mensal', 'desconto', 'implantacao']), ('agentes', array['chave_hash', 'limite_gasto', 'modelo', 'modelo_id']),
    ('consumo', array['custo_ia', 'custo_whatsapp']), ('faturas', array['valor', 'itens']), ('contatos', array['telefone']),
    ('campanhas', array['orcamento_diario', 'custo_lead_max']), ('desempenho_anuncios', array['gasto']), ('leads_mkt', array['telefone', 'email'])
  ) as t(tabela, sensiveis) loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into colunas
      from information_schema.columns
     where table_schema = 'public' and table_name = r.tabela and column_name <> all (r.sensiveis);
    execute format('revoke select on %I from authenticated', r.tabela);
    execute format('grant select (%s) on %I to authenticated', colunas, r.tabela);
  end loop;
  -- as views são só para leitura
  for r in select table_name from information_schema.views where table_schema = 'public' loop
    execute format('revoke insert, update, delete on %I from authenticated', r.table_name);
  end loop;
end $$;
revoke execute on function resumo_empresa() from public;
grant execute on function resumo_empresa() to authenticated;
revoke execute on function resolver_problema(uuid) from public;
grant execute on function resolver_problema(uuid) to authenticated;
