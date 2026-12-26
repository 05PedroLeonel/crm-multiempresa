// O banco. No computador é um Postgres que roda dentro do próprio programa e guarda tudo numa pasta (PGlite):
// não precisa instalar nada. No Google é um Postgres de verdade (Cloud SQL). O SQL é o mesmo.
import { mkdirSync } from 'node:fs'
import pg from 'pg'

export interface Tx { consultar<T = Record<string, unknown>>(sql: string, dados?: unknown[]): Promise<T[]> }
export interface Banda extends Tx {
  tipo: 'computador' | 'google'
  transacao<T>(f: (t: Tx) => Promise<T>): Promise<T>
  fechar(): Promise<void>
}

async function noComputador(pasta: string): Promise<Banda> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (!pasta.startsWith('memory://')) mkdirSync(pasta, { recursive: true })
  const db = await PGlite.create(pasta)
  return {
    tipo: 'computador',
    consultar: async <T,>(sql: string, dados: unknown[] = []) => (await db.query<T>(sql, dados)).rows,
    transacao: (f) => db.transaction((t) => f({ consultar: async <T,>(sql: string, dados: unknown[] = []) => (await t.query<T>(sql, dados)).rows })),
    fechar: () => db.close(),
  }
}

async function noPostgres(endereco: string): Promise<Banda> {
  const pool = new pg.Pool({ connectionString: endereco, max: 3, connectionTimeoutMillis: 10000, idleTimeoutMillis: 60000 })
  pool.on('error', (e) => console.error('Banco: uma ligação caiu.', e.message)) // a próxima consulta abre outra
  return {
    tipo: 'google',
    consultar: async <T,>(sql: string, dados: unknown[] = []) => (await pool.query(sql, dados)).rows as T[],
    transacao: async (f) => {
      const c = await pool.connect()
      let quebrou: Error | undefined
      try {
        await c.query('begin')
        const r = await f({ consultar: async <T,>(sql: string, dados: unknown[] = []) => (await c.query(sql, dados)).rows as T[] })
        await c.query('commit')
        return r
      } catch (e) {
        await c.query('rollback').catch((x: Error) => { quebrou = x })
        throw e
      } finally { c.release(quebrou) }
    },
    fechar: () => pool.end(),
  }
}

// Uma tabela só para os registros do CRM, com a empresa sempre junto. O resto é do servidor: senha, sessão, segredo.
const ESQUEMA = [
  `create table if not exists controle (id int primary key check (id = 1), versao bigint not null, config jsonb not null)`,
  `create table if not exists registros (t text not null, id text not null, conta text, ordem double precision not null, dados jsonb not null, mudou timestamptz not null default now(), primary key (t, id))`,
  `create index if not exists registros_ordem on registros (t, ordem)`,
  `create table if not exists senhas (membro text primary key, resumo text not null, trocada_em timestamptz not null default now(), segredo_2f text, ligado_2f boolean not null default false)`,
  `create table if not exists sessoes (resumo text primary key, membro text not null, criada_em timestamptz not null default now(), vista_em timestamptz not null default now(), aparelho text)`,
  `create table if not exists convites (resumo text primary key, membro text not null, vence_em timestamptz not null, usado_em timestamptz)`,
  `create table if not exists segredos (nome text primary key, valor text not null)`,
  `create table if not exists pedidos (id text primary key, quando timestamptz not null default now())`,
  `create table if not exists visitas (resumo text primary key, conversa text not null, agente text not null, criada_em timestamptz not null default now())`,
  `create table if not exists noticias (id text primary key, fase text not null, achada timestamptz not null, dados jsonb not null)`,
  `create index if not exists noticias_fase on noticias (fase, achada)`,
  `create table if not exists guardados (chave text primary key, dados jsonb not null, quando timestamptz not null default now())`,
]
// Segunda tranca: o que vem do portal de um cliente é gravado com um papel que só alcança a empresa dele.
// Mesmo que o código erre, o próprio banco recusa linha de outra empresa.
// O papel leva o nome do banco: papéis valem para o servidor inteiro, e nele podem morar os bancos de duas empresas.
const TRANCA = (papel: string) => [
  `do $$ begin create role ${papel} nologin; exception when duplicate_object then null; end $$`,
  `do $$ begin execute format('grant usage on schema %I to ${papel}', current_schema()); end $$`,
  `grant select, insert, update, delete on registros to ${papel}`,
  `alter table registros enable row level security`,
  `drop policy if exists portal on registros`,
  `create policy portal on registros to ${papel} using (conta = current_setting('app.conta', true)) with check (conta = current_setting('app.conta', true))`,
  `do $$ begin execute format('grant ${papel} to %I', current_user); exception when others then null; end $$`,
]

export type BancoAberto = Banda & { tranca: string | null } // o papel que só alcança uma empresa; null = o banco não deixou criar

export async function abrirBanco(o: { endereco?: string; pasta: string }): Promise<BancoAberto> {
  const db = o.endereco && !o.endereco.startsWith('memory://') ? await noPostgres(o.endereco) : await noComputador(o.endereco ?? o.pasta)
  for (const s of ESQUEMA) await db.consultar(s)
  const [{ nome }] = await db.consultar<{ nome: string }>('select current_database()::text nome')
  let tranca: string | null = `crm_portal_${nome.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`.slice(0, 60)
  try {
    for (const s of TRANCA(tranca)) await db.consultar(s)
    await db.transacao(async (t) => { await t.consultar(`set local role ${tranca}`); await t.consultar('select 1 from registros limit 1'); await t.consultar('reset role') })
  } catch (e) { tranca = null; console.warn('Banco: a segunda tranca ficou desligada, porque este usuário não pode criar papéis.', (e as Error).message) }
  return { ...db, tranca }
}
