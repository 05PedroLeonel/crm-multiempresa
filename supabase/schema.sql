-- =====================================================================
-- CRM multiempresa — banco de dados (para o Supabase, quando sair da maquete)
-- Ainda NÃO está em uso: a maquete guarda os dados no navegador.
-- Para usar: no Supabase, abrir "SQL Editor", colar este arquivo e rodar.
--
-- A regra de ouro: cada linha tem conta_id, e o próprio banco filtra
-- (Row Level Security). Mesmo que a tela tenha um erro, um cliente
-- nunca consegue ler dados de outro.
-- =====================================================================

-- ---------- Tipos ----------
create type tipo_conta as enum ('principal', 'parceiro', 'cliente', 'direto');
create type papel as enum (
  'dono', 'comercial', 'tecnico', 'financeiro', 'suporte',   -- equipe interna
  'admin_cliente', 'gestor', 'operador', 'leitura'           -- membros de cliente
);
create type status_contrato as enum ('rascunho', 'enviado', 'assinado', 'encerrado');
create type status_agente as enum ('ativando', 'ativo', 'pausado');
create type status_chamado as enum ('triagem', 'proposta', 'aprovado', 'desenvolvimento', 'entregue', 'recusado');
create type etapa_contato as enum ('novo', 'conversando', 'proposta', 'cliente', 'perdido');

-- ---------- Tabelas ----------
create table contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo tipo_conta not null,
  status text not null default 'negociacao' check (status in ('ativa', 'negociacao', 'pausada')),
  desconto numeric(4,3) not null default 0 check (desconto between 0 and 1),
  observacao text,
  criada_em timestamptz not null default now()
);

-- Quem faz login. user_id vem do Supabase Auth (login terceirizado).
create table membros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  conta_id uuid not null references contas(id),
  nome text not null,
  email text not null,
  papel papel not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table planos (
  id text primary key,                 -- ex.: 'agente-whatsapp'
  grupo text not null,
  nome text not null,
  inclui text not null,
  preco_mensal numeric(10,2) not null,
  respostas_incluidas int not null default 0,
  whatsapp boolean not null default false,
  ativo boolean not null default true
);

create table contratos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  tipo text not null check (tipo in ('mestre', 'anexo')),
  plano_id text references planos(id),
  titulo text not null,
  status status_contrato not null default 'rascunho',
  inicio date not null default current_date,
  valor_mensal numeric(10,2) not null default 0,
  desconto numeric(4,3) not null default 0,
  arquivo_url text                     -- PDF assinado (serviço de assinatura eletrônica)
);

create table agentes (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contrato_id uuid not null references contratos(id),
  plano_id text not null references planos(id),
  nome text not null,
  canal text not null check (canal in ('whatsapp', 'crm', 'site', 'crm+whatsapp')),
  status status_agente not null default 'ativando',
  -- Só o "resumo" da chave fica aqui. A chave em si vive no cofre de segredos.
  chave_hash text not null unique,
  criado_em timestamptz not null default now()
);

-- Uma linha por resposta (ou por lote) que o agente der. É daqui que sai custo e cobrança.
create table consumo (
  id bigint generated always as identity primary key,
  conta_id uuid not null references contas(id),
  agente_id uuid not null references agentes(id),
  quando timestamptz not null default now(),
  modelo text not null,
  respostas int not null default 1,
  tokens_entrada int not null default 0,
  tokens_cache int not null default 0,
  tokens_saida int not null default 0,
  mensagens_whatsapp int not null default 0,
  custo_ia numeric(12,6) not null default 0,       -- em reais
  custo_whatsapp numeric(12,6) not null default 0  -- em reais
);
create index consumo_conta_quando on consumo (conta_id, quando);

create table chamados (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  titulo text not null,
  descricao text not null default '',
  tipo text not null check (tipo in ('sob_medida', 'suporte')),
  status status_chamado not null default 'triagem',
  valor_projeto numeric(10,2),
  valor_mensal numeric(10,2),
  criado_por uuid references membros(id),
  criado_em timestamptz not null default now()
);

create table contatos (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  nome text not null,
  telefone text,
  origem text not null default 'manual' check (origem in ('whatsapp', 'site', 'manual', 'crm')),
  etapa etapa_contato not null default 'novo',
  criado_por_agente uuid references agentes(id),
  atualizado_em timestamptz not null default now()
);

create table vendas (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references contas(id),
  contato_id uuid references contatos(id),
  descricao text not null,
  valor numeric(12,2) not null check (valor > 0),
  data date not null default current_date,
  registrada_por text not null
);

-- Auditoria: só entra, nunca sai nem muda.
create table auditoria (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  conta_id uuid references contas(id),
  quem uuid,                -- membro ou agente
  acao text not null,
  detalhe text not null default ''
);

-- ---------- Quem é o usuário logado ----------
create or replace function eu() returns membros
language sql stable security definer set search_path = public as $$
  select * from membros where user_id = auth.uid() and ativo limit 1
$$;

create or replace function sou_interno() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel in ('dono','comercial','tecnico','financeiro','suporte') from membros
                   where user_id = auth.uid() and ativo), false)
$$;

create or replace function minha_conta() returns uuid
language sql stable security definer set search_path = public as $$
  select conta_id from membros where user_id = auth.uid() and ativo
$$;

create or replace function tenho_papel(variadic papeis papel[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = any(papeis) from membros where user_id = auth.uid() and ativo), false)
$$;

-- Pode ver a linha? Internos veem tudo; cliente só a própria conta.
create or replace function posso_ver(conta uuid) returns boolean
language sql stable as $$ select sou_interno() or conta = minha_conta() $$;

-- ---------- Liga o isolamento em todas as tabelas ----------
alter table contas    enable row level security;
alter table membros   enable row level security;
alter table planos    enable row level security;
alter table contratos enable row level security;
alter table agentes   enable row level security;
alter table consumo   enable row level security;
alter table chamados  enable row level security;
alter table contatos  enable row level security;
alter table vendas    enable row level security;
alter table auditoria enable row level security;

-- Leitura
create policy ver_contas    on contas    for select using (posso_ver(id));
create policy ver_membros   on membros   for select using (posso_ver(conta_id));
create policy ver_planos    on planos    for select using (auth.uid() is not null);
create policy ver_contratos on contratos for select using (sou_interno() or (conta_id = minha_conta() and tenho_papel('admin_cliente')));
create policy ver_agentes   on agentes   for select using (posso_ver(conta_id));
create policy ver_consumo   on consumo   for select using (
  tenho_papel('dono','tecnico','financeiro') or (conta_id = minha_conta() and tenho_papel('admin_cliente','gestor')));
create policy ver_chamados  on chamados  for select using (posso_ver(conta_id));
create policy ver_contatos  on contatos  for select using (conta_id = minha_conta() or tenho_papel('dono'));
create policy ver_vendas    on vendas    for select using (conta_id = minha_conta() or tenho_papel('dono'));
create policy ver_auditoria on auditoria for select using (
  tenho_papel('dono','financeiro') or (conta_id = minha_conta() and tenho_papel('admin_cliente')));

-- Escrita: empresa principal
create policy gerir_contas    on contas    for all using (tenho_papel('dono','comercial')) with check (tenho_papel('dono','comercial'));
create policy gerir_planos    on planos    for all using (tenho_papel('dono')) with check (tenho_papel('dono'));
create policy gerir_contratos on contratos for all using (tenho_papel('dono','comercial')) with check (tenho_papel('dono','comercial'));
create policy gerir_agentes   on agentes   for update using (tenho_papel('dono','tecnico')) with check (tenho_papel('dono','tecnico'));
create policy mover_chamados  on chamados  for update using (tenho_papel('dono','comercial','tecnico','suporte'));
create policy equipe_interna  on membros   for all
  using (tenho_papel('dono') and conta_id = minha_conta())
  with check (tenho_papel('dono') and conta_id = minha_conta());

-- Escrita: membros de cliente (sempre presos à própria conta)
create policy membros_do_cliente on membros for all
  using (conta_id = minha_conta() and tenho_papel('admin_cliente'))
  with check (conta_id = minha_conta() and tenho_papel('admin_cliente')
              and papel in ('admin_cliente','gestor','operador','leitura'));
create policy abrir_chamado on chamados for insert
  with check (conta_id = minha_conta() and tenho_papel('admin_cliente','gestor'));
create policy editar_contatos on contatos for all
  using (conta_id = minha_conta() and tenho_papel('admin_cliente','gestor','operador'))
  with check (conta_id = minha_conta() and tenho_papel('admin_cliente','gestor','operador'));
create policy registrar_vendas on vendas for insert
  with check (conta_id = minha_conta() and tenho_papel('admin_cliente','gestor','operador'));
create policy contratar on contratos for insert
  with check (conta_id = minha_conta() and tenho_papel('admin_cliente') and tipo = 'anexo' and status = 'enviado');

-- Auditoria: qualquer membro logado registra o que ele mesmo fez; ninguém edita ou apaga.
create policy registrar_auditoria on auditoria for insert
  with check (auth.uid() is not null and (sou_interno() or conta_id = minha_conta()));

-- Consumo e escritas dos agentes NÃO passam por aqui:
-- o agente chama uma função no servidor (Edge Function) com a chave dele;
-- a função confere a chave, descobre a conta e grava com a chave de serviço.
-- Assim o agente nunca toca em outra conta, e a chave de serviço nunca vai para a tela.
