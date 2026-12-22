-- =====================================================================
-- CRM da LN — banco de dados (para o Supabase, quando sair da maquete)
-- Ainda NÃO está em uso: a maquete guarda os dados no navegador.
-- Para usar: no Supabase, abrir "SQL Editor", colar este arquivo e rodar.
--
-- Mesmo modelo do Painel de Acessos (inspirado no Dynamics 365):
--  • Equipes têm acessos (aplicativos, tabelas, campos) guardados em JSON.
--  • Usuário = soma das equipes + acessos individuais. Vale o maior nível.
--  • Níveis por privilégio: 0 nenhum · 1 próprio · 2 equipe · 3 tudo.
--  • Cliente só enxerga a própria conta, sempre.
-- Quem barra é o próprio banco (Row Level Security), não a tela.
-- =====================================================================

create type tipo_conta as enum ('principal', 'parceiro', 'cliente', 'direto');
create type papel_cliente as enum ('admin_cliente', 'gestor', 'operador', 'leitura');
create type status_membro as enum ('ativo', 'pendente', 'bloqueado');
create type status_contrato as enum ('rascunho', 'enviado', 'assinado', 'encerrado');
create type status_agente as enum ('ativando', 'ativo', 'pausado');
create type status_chamado as enum ('triagem', 'proposta', 'aprovado', 'desenvolvimento', 'entregue', 'recusado');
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
  criada_em timestamptz not null default now()
);

create table equipes (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  descricao text not null default '',
  cor text not null default 'roxo',
  -- {"apps":["vendas"], "tabelas":{"contas":{"ler":3,"editar":2}}, "campos":{"contas.desconto":3}}
  acessos jsonb not null default '{"apps":[],"tabelas":{},"campos":{}}',
  criada_em timestamptz not null default now()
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
  inicio date not null default current_date,
  valor_mensal numeric(10,2) not null default 0,  -- campo sensível
  desconto numeric(4,3) not null default 0,
  arquivo_url text
);

create table agentes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contrato_id uuid not null references contratos(id),
  plano_id text not null references planos(id),
  nome text not null,
  canal text not null check (canal in ('whatsapp', 'crm', 'site', 'crm+whatsapp')),
  status status_agente not null default 'ativando',
  chave_hash text not null unique,                -- a chave em si fica no cofre de segredos
  criado_em timestamptz not null default now()
);

create table consumo (
  id bigint generated always as identity primary key,
  conta_id uuid not null references contas(id),
  agente_id uuid not null references agentes(id),
  quando timestamptz not null default now(),
  modelo text not null,
  respostas int not null default 1,
  tokens_entrada int not null default 0, tokens_cache int not null default 0, tokens_saida int not null default 0,
  mensagens_whatsapp int not null default 0,
  custo_ia numeric(12,6) not null default 0,       -- campo sensível
  custo_whatsapp numeric(12,6) not null default 0  -- campo sensível
);
create index consumo_conta_quando on consumo (conta_id, quando);

create table chamados (
  id uuid primary key default gen_random_uuid(),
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
  itens text[] not null default '{}',
  unique (conta_id, competencia)
);

-- Dados que o CLIENTE guarda no CRM dele (os clientes dos clientes — LGPD)
create table contatos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  nome text not null, telefone text,
  origem text not null default 'manual',
  etapa etapa_contato not null default 'novo',
  criado_por_agente uuid references agentes(id),
  atualizado_em timestamptz not null default now()
);

create table vendas (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contato_id uuid references contatos(id),
  descricao text not null, valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  registrada_por text not null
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
  select me.equipe_id from membro_equipes me join membros m on m.id = me.membro_id where m.user_id = auth.uid()
$$;

-- Colegas = pessoas que dividem pelo menos uma equipe comigo (inclui eu)
create or replace function meus_colegas() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct me.membro_id from membro_equipes me where me.equipe_id in (select minhas_equipes())
  union select eu_id()
$$;

-- O registro está ao meu alcance neste nível?
create or replace function alcanca(nivel int, dono uuid, equipe uuid default null) returns boolean
language sql stable as $$
  select case nivel
    when 3 then true
    when 2 then (dono in (select meus_colegas())) or (equipe is not null and equipe in (select minhas_equipes()))
    when 1 then dono = eu_id()
    else false end
$$;

create or replace function dono_da_conta(conta uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select dono_id from contas where id = conta
$$;

-- ---------------- Liga o isolamento ----------------
alter table contas enable row level security;
alter table equipes enable row level security;
alter table membros enable row level security;
alter table membro_equipes enable row level security;
alter table planos enable row level security;
alter table oportunidades enable row level security;
alter table contratos enable row level security;
alter table agentes enable row level security;
alter table consumo enable row level security;
alter table chamados enable row level security;
alter table faturas enable row level security;
alter table contatos enable row level security;
alter table vendas enable row level security;
alter table auditoria enable row level security;

-- ---------- Equipe da LN (por nível) ----------
create policy ln_contas on contas for select using (sou_interno() and alcanca(meu_nivel('contas', 'ler'), dono_id));
create policy ln_contas_criar on contas for insert with check (meu_nivel('contas', 'criar') > 0);
create policy ln_contas_editar on contas for update using (alcanca(meu_nivel('contas', 'editar'), dono_id));

create policy ln_oportunidades on oportunidades for select using (alcanca(meu_nivel('oportunidades', 'ler'), dono_id, equipe_id));
create policy ln_oportunidades_criar on oportunidades for insert with check (meu_nivel('oportunidades', 'criar') > 0);
create policy ln_oportunidades_editar on oportunidades for update using (alcanca(meu_nivel('oportunidades', 'editar'), dono_id, equipe_id) or alcanca(meu_nivel('oportunidades', 'atribuir'), dono_id, equipe_id));
create policy ln_oportunidades_apagar on oportunidades for delete using (alcanca(meu_nivel('oportunidades', 'apagar'), dono_id, equipe_id));

create policy ln_contratos on contratos for select using (sou_interno() and alcanca(meu_nivel('contratos', 'ler'), dono_da_conta(conta_id)));
create policy ln_contratos_criar on contratos for insert with check (sou_interno() and meu_nivel('contratos', 'criar') > 0);
create policy ln_contratos_editar on contratos for update using (alcanca(meu_nivel('contratos', 'editar'), dono_da_conta(conta_id)));

create policy ln_agentes on agentes for select using (sou_interno() and alcanca(meu_nivel('agentes', 'ler'), dono_da_conta(conta_id)));
create policy ln_agentes_editar on agentes for update using (alcanca(meu_nivel('agentes', 'editar'), dono_da_conta(conta_id)));

create policy ln_consumo on consumo for select using (sou_interno() and alcanca(meu_nivel('consumo', 'ler'), dono_da_conta(conta_id)));

create policy ln_chamados on chamados for select using (sou_interno() and alcanca(meu_nivel('chamados', 'ler'), coalesce(responsavel_id, dono_da_conta(conta_id)), equipe_id));
create policy ln_chamados_editar on chamados for update using (alcanca(meu_nivel('chamados', 'editar'), coalesce(responsavel_id, dono_da_conta(conta_id)), equipe_id) or alcanca(meu_nivel('chamados', 'atribuir'), coalesce(responsavel_id, dono_da_conta(conta_id)), equipe_id));

-- Ocorrência interna: qualquer pessoa da LN pede ajuda a outra área e acompanha o próprio pedido
create policy ln_chamados_criar on chamados for insert with check (sou_interno() and (meu_nivel('chamados', 'criar') > 0 or (origem = 'interno' and solicitante_id = eu_id())));
create policy ln_minhas_ocorrencias on chamados for select using (sou_interno() and solicitante_id = eu_id());

create policy ln_faturas on faturas for select using (sou_interno() and alcanca(meu_nivel('faturas', 'ler'), dono_da_conta(conta_id)));
create policy ln_faturas_criar on faturas for insert with check (meu_nivel('faturas', 'criar') > 0);
create policy ln_faturas_editar on faturas for update using (alcanca(meu_nivel('faturas', 'editar'), dono_da_conta(conta_id)));

-- Dados dos clientes dos clientes: só com acesso explícito (LGPD)
create policy ln_contatos on contatos for select using (sou_interno() and meu_nivel('dadosclientes', 'ler') = 3);
create policy ln_vendas on vendas for select using (sou_interno() and meu_nivel('dadosclientes', 'ler') = 3);

create policy ln_planos on planos for select using (auth.uid() is not null);
create policy ln_planos_editar on planos for update using (meu_nivel('planos', 'editar') = 3);

-- Painel de Acessos
create policy ln_equipes on equipes for select using (meu_nivel('equipes', 'ler') > 0 or id in (select minhas_equipes()));
create policy ln_equipes_criar on equipes for insert with check (meu_nivel('equipes', 'criar') = 3);
create policy ln_equipes_editar on equipes for update using (meu_nivel('equipes', 'editar') = 3);
-- Colega de LN aparece pelo nome para todos da LN; usuário de cliente, só para quem tem esse acesso
create policy ln_membros on membros for select using (id = eu_id() or conta_id = minha_conta() or (tipo = 'interno' and sou_interno()) or (tipo = 'cliente' and sou_interno() and meu_nivel('membrosclientes', 'ler') > 0));
create policy ln_membros_editar on membros for update using (tipo = 'interno' and meu_nivel('usuarios', 'editar') = 3 and id <> eu_id());
create policy ln_membro_equipes on membro_equipes for select using (sou_interno());
create policy ln_membro_equipes_editar on membro_equipes for all using (meu_nivel('usuarios', 'editar') = 3 and membro_id <> eu_id()) with check (meu_nivel('usuarios', 'editar') = 3 and membro_id <> eu_id());
create policy ln_auditoria on auditoria for select using (meu_nivel('auditoria', 'ler') > 0);

-- ---------- Portal do cliente (sempre preso à própria conta) ----------
create policy cli_conta on contas for select using (id = minha_conta());
create policy cli_contratos on contratos for select using (conta_id = minha_conta() and meu_papel() = 'admin_cliente');
create policy cli_contratar on contratos for insert with check (conta_id = minha_conta() and meu_papel() = 'admin_cliente' and tipo = 'anexo' and status = 'enviado');
create policy cli_agentes on agentes for select using (conta_id = minha_conta());
create policy cli_consumo on consumo for select using (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor'));
create policy cli_chamados on chamados for select using (conta_id = minha_conta());
create policy cli_abrir_chamado on chamados for insert with check (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor'));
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

-- Cadastro: "Trabalho na LN" entra como pendente e sem equipe; só um administrador libera.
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
  itens jsonb not null,                       -- [{ "plano_id": "...", "qtd": 1 }]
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

create table implantacoes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id), agente_id uuid references agentes(id),
  titulo text not null,
  etapa text not null default 'configurar' check (etapa in ('configurar', 'testar', 'homologar', 'publicado')),
  responsavel_id uuid references membros(id),
  checklist jsonb not null default '[]',
  criada_em timestamptz not null default now()
);

create table incidentes (
  id uuid primary key default gen_random_uuid(),
  agente_id uuid not null references agentes(id), conta_id uuid not null references contas(id),
  tipo text not null check (tipo in ('erro', 'lentidao', 'fora_do_ar', 'resposta_ruim')),
  descricao text not null, resolvido boolean not null default false,
  responsavel_id uuid references membros(id),   -- quem assumiu no painel
  quando timestamptz not null default now()
);

create table configuracoes (
  id int primary key default 1 check (id = 1),  -- uma linha só
  sla jsonb not null,                            -- { "alta": {"resposta": 2, "solucao": 24}, ... } em horas
  politicas jsonb not null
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
create policy ln_atividades_criar on atividades for insert with check (meu_nivel('atividades', 'criar') > 0 and dono_id = eu_id());
create policy ln_atividades_editar on atividades for update using (alcanca(meu_nivel('atividades', 'editar'), dono_id));
create policy ln_propostas on propostas for select using (alcanca(meu_nivel('propostas', 'ler'), dono_id));
create policy ln_propostas_criar on propostas for insert with check (meu_nivel('propostas', 'criar') > 0);
create policy ln_propostas_editar on propostas for update using (alcanca(meu_nivel('propostas', 'editar'), dono_id));
create policy ln_metas on metas for select using (alcanca(meu_nivel('metas', 'ler'), dono_id));
create policy ln_metas_editar on metas for all using (meu_nivel('metas', 'editar') = 3);
create policy ln_artigos on artigos for select using (sou_interno() and meu_nivel('artigos', 'ler') > 0);
create policy ln_artigos_editar on artigos for all using (meu_nivel('artigos', 'editar') > 0);
-- Quem só abriu a ocorrência lê a conversa, mas não as notas internas de quem atende
create policy ln_mensagens on mensagens for select using (sou_interno() and exists (
  select 1 from chamados c where c.id = chamado_id
     and (mensagens.tipo <> 'nota' or alcanca(meu_nivel('chamados', 'ler'), coalesce(c.responsavel_id, dono_da_conta(c.conta_id)), c.equipe_id))));
create policy ln_mensagens_criar on mensagens for insert with check (sou_interno() and autor_id = eu_id() and exists (select 1 from chamados c where c.id = chamado_id));
create policy ln_lgpd on pedidos_lgpd for select using (meu_nivel('lgpd', 'ler') > 0);
create policy ln_lgpd_editar on pedidos_lgpd for all using (meu_nivel('lgpd', 'editar') > 0);
create policy ln_custos on custos_fixos for select using (meu_nivel('custos', 'ler') > 0);
create policy ln_custos_editar on custos_fixos for all using (meu_nivel('custos', 'editar') = 3);
create policy ln_implantacoes on implantacoes for select using (alcanca(meu_nivel('implantacoes', 'ler'), responsavel_id));
create policy ln_implantacoes_editar on implantacoes for update using (alcanca(meu_nivel('implantacoes', 'editar'), responsavel_id));
create policy ln_incidentes on incidentes for select using (sou_interno() and meu_nivel('incidentes', 'ler') > 0);
create policy ln_incidentes_editar on incidentes for all using (meu_nivel('incidentes', 'editar') > 0);
create policy ln_config on configuracoes for select using (sou_interno());
create policy ln_config_editar on configuracoes for update using (meu_nivel('configuracoes', 'editar') = 3);

-- Clientes: artigos públicos e a conversa dos próprios chamados (nunca as notas internas)
create policy cli_artigos on artigos for select using (publico and auth.uid() is not null);
create policy cli_mensagens on mensagens for select using (
  tipo <> 'nota' and exists (select 1 from chamados c where c.id = chamado_id and c.conta_id = minha_conta()));
create policy cli_mensagens_criar on mensagens for insert with check (
  tipo = 'cliente' and autor_id = eu_id() and exists (select 1 from chamados c where c.id = chamado_id and c.conta_id = minha_conta()));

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
  atualizada_em timestamptz not null default now()
);

create table paineis (
  id uuid primary key default gen_random_uuid(),
  nome text not null, descricao text,
  app text not null check (app in ('vendas', 'marketing', 'atendimento', 'contratos', 'financeiro', 'ia', 'acessos')),
  formato text not null, colunas int not null check (colunas between 2 and 4),
  componentes jsonb not null default '[]',
  sistema boolean not null default false,
  dono_id uuid references membros(id),
  atualizado_em timestamptz not null default now()
);

alter table exibicoes enable row level security;
alter table paineis enable row level security;

-- Todo mundo da LN lê as do sistema e as suas; cria e mexe nas suas.
-- Publicar para todos exige o acesso "Personalização do sistema".
create policy ln_exibicoes on exibicoes for select using (sou_interno() and (sistema or dono_id = eu_id()));
create policy ln_exibicoes_minhas on exibicoes for all using (sou_interno() and not sistema and dono_id = eu_id()) with check (not sistema and dono_id = eu_id());
create policy ln_exibicoes_sistema on exibicoes for all using (sistema and meu_nivel('personalizacao', 'editar') > 0) with check (meu_nivel('personalizacao', 'editar') > 0);
create policy ln_paineis on paineis for select using (sou_interno() and (sistema or dono_id = eu_id()));
create policy ln_paineis_meus on paineis for all using (sou_interno() and not sistema and dono_id = eu_id()) with check (not sistema and dono_id = eu_id());
create policy ln_paineis_sistema on paineis for all using (sistema and meu_nivel('personalizacao', 'editar') > 0) with check (meu_nivel('personalizacao', 'editar') > 0);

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
create policy ln_projetos_mkt_editar on projetos_mkt for all using (meu_nivel('campanhas', 'editar') > 0) with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_publicos on publicos for select using (sou_interno() and meu_nivel('campanhas', 'ler') > 0);
create policy ln_publicos_editar on publicos for all using (meu_nivel('campanhas', 'editar') > 0) with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_campanhas on campanhas for select using (sou_interno() and alcanca(meu_nivel('campanhas', 'ler'), responsavel_id));
create policy ln_campanhas_criar on campanhas for insert with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_campanhas_editar on campanhas for update using (alcanca(meu_nivel('campanhas', 'editar'), responsavel_id) or meu_nivel('verbamkt', 'editar') > 0);
create policy ln_conjuntos on conjuntos for select using (exists (select 1 from campanhas c where c.id = campanha_id));
create policy ln_conjuntos_editar on conjuntos for all using (meu_nivel('campanhas', 'editar') > 0) with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_anuncios on anuncios for select using (exists (select 1 from conjuntos c where c.id = conjunto_id));
create policy ln_anuncios_editar on anuncios for all using (meu_nivel('campanhas', 'editar') > 0) with check (meu_nivel('campanhas', 'criar') > 0);
create policy ln_criativos on criativos for select using (sou_interno() and alcanca(meu_nivel('criativos', 'ler'), responsavel_id));
create policy ln_criativos_criar on criativos for insert with check (meu_nivel('criativos', 'criar') > 0);
create policy ln_criativos_editar on criativos for update using (alcanca(meu_nivel('criativos', 'editar'), responsavel_id));
-- Resultado: só leitura. Não existe regra de escrita, então só a chave do servidor grava.
create policy ln_desempenho on desempenho_anuncios for select using (exists (select 1 from anuncios a where a.id = anuncio_id));
create policy ln_leads on leads_mkt for select using (sou_interno() and alcanca(meu_nivel('leadsmkt', 'ler'), responsavel_id));
create policy ln_leads_editar on leads_mkt for update using (alcanca(meu_nivel('leadsmkt', 'editar'), responsavel_id));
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
    'custo_ia_whatsapp_30d', (select coalesce(sum(custo_ia + custo_whatsapp), 0) from consumo where quando >= now() - interval '30 days'),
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
   where id = eu_id() or conta_id = minha_conta() or (tipo = 'interno' and sou_interno()) or (tipo = 'cliente' and sou_interno() and meu_nivel('membrosclientes', 'ler') > 0);

create view v_planos as
  select id, grupo, nome, inclui, preco_mensal, respostas_incluidas, whatsapp, ativo,
         case when sou_interno() and meu_campo('planos.custo') >= 2 then custo_estimado end as custo_estimado
    from planos where auth.uid() is not null;

create view v_oportunidades as
  select id, titulo, conta_id, empresa, contato, email, etapa, plano_id, origem, campanha_id, dono_id, equipe_id, criada_em,
         case when meu_campo('oportunidades.valor') >= 2 then valor_mensal end as valor_mensal
    from oportunidades where sou_interno() and alcanca(meu_nivel('oportunidades', 'ler'), dono_id, equipe_id);

create view v_contratos as
  select id, conta_id, tipo, plano_id, titulo, status, inicio, arquivo_url,
         case when not sou_interno() or meu_campo('contratos.valor') >= 2 then valor_mensal end as valor_mensal,
         case when not sou_interno() or meu_campo('contas.desconto') >= 2 then desconto end as desconto
    from contratos
   where (sou_interno() and alcanca(meu_nivel('contratos', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() = 'admin_cliente');

create view v_consumo as
  select id, conta_id, agente_id, quando, modelo, respostas, tokens_entrada, tokens_cache, tokens_saida, mensagens_whatsapp,
         case when sou_interno() and meu_campo('consumo.custo') >= 2 then custo_ia end as custo_ia,
         case when sou_interno() and meu_campo('consumo.custo') >= 2 then custo_whatsapp end as custo_whatsapp
    from consumo
   where (sou_interno() and alcanca(meu_nivel('consumo', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() in ('admin_cliente', 'gestor'));

create view v_faturas as
  select id, conta_id, competencia, status, vencimento, itens,
         case when not sou_interno() or meu_campo('faturas.valor') >= 2 then valor end as valor
    from faturas
   where (sou_interno() and alcanca(meu_nivel('faturas', 'ler'), dono_da_conta(conta_id))) or (conta_id = minha_conta() and meu_papel() = 'admin_cliente');

create view v_contatos as
  select id, conta_id, nome, origem, etapa, criado_por_agente, atualizado_em,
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
    ('oportunidades', array['valor_mensal']), ('contratos', array['valor_mensal', 'desconto']), ('agentes', array['chave_hash']),
    ('consumo', array['custo_ia', 'custo_whatsapp']), ('faturas', array['valor']), ('contatos', array['telefone']),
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
