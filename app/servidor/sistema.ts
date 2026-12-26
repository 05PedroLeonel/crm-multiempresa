// O que é do sistema, não do dia a dia: como ele está, cópia de segurança, volta de uma cópia e começo limpo.
import { mkdirSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Banco, Membro } from '../src/types'
import { EDICAO } from '../src/data/edicao'
import { bancoLimpo, bancoVazio } from '../src/data/limpo'
import { dia, EMPRESA_PRINCIPAL, VERSAO_BANCO } from '../src/data/seed'
import { auditar, normalizar } from '../src/lib/cadastros'
import type { ComSessao } from './api'
import type { Banda } from './db'
import { Recusa, type Estado } from './estado'
import type { Servidor } from './http'

const FORMATO = 'crm-copia-1', GUARDAR = 14
export interface Copia { formato: string; edicao: string; versao: number; quando: string; banco: Banco }
export const copiar = (b: Banco): Copia => ({ formato: FORMATO, edicao: EDICAO, versao: VERSAO_BANCO, quando: new Date().toISOString(), banco: b })

/** Confere a cópia antes de trocar qualquer coisa. Senhas e chaves nunca vão na cópia. */
function ler(v: unknown): Banco {
  const c = v as Partial<Copia> | null, nao = (motivo: string) => new Recusa(400, motivo)
  if (!c || c.formato !== FORMATO || !c.banco || typeof c.banco !== 'object') throw nao('Este arquivo não é uma cópia deste CRM.')
  if (c.edicao !== EDICAO) throw nao('Esta cópia é do outro CRM. Abra o CRM certo para voltar com ela.')
  if (Number(c.versao) > VERSAO_BANCO) throw nao('Esta cópia é de uma versão mais nova do sistema.')
  const vazio = bancoVazio() as Banco & Record<string, unknown>, veio = c.banco as Banco & Record<string, unknown>
  for (const t of Object.keys(vazio)) {
    if (!Array.isArray(vazio[t])) continue
    const l = veio[t] ?? [], ids = new Set<string>()
    if (!Array.isArray(l)) throw nao(`A parte “${t}” da cópia está estragada.`)
    for (const r of l as { id?: unknown }[]) { if (!r || typeof r.id !== 'string' || ids.has(r.id)) throw nao(`A parte “${t}” da cópia está estragada.`); ids.add(r.id) }
    vazio[t] = l
  }
  if (!vazio.contas.some((x) => x.id === EMPRESA_PRINCIPAL)) throw nao('A cópia não tem a empresa principal.')
  return { ...vazio, config: { ...vazio.config, ...veio.config, politicas: { ...vazio.config.politicas, ...veio.config?.politicas }, agentes: { ...vazio.config.agentes, ...veio.config?.agentes }, marketing: { ...vazio.config.marketing, ...veio.config?.marketing } } }
}

export function rotasDoSistema(s: Servidor, comSessao: ComSessao, estado: Estado, db: Banda & { tranca: boolean }, o: { local: boolean; pasta: string; ligouEm: number }, depois: () => Promise<void>) {
  const admin = (eu: Membro) => { if (eu.tipo !== 'interno' || !eu.admin) throw new Recusa(403, 'Só um administrador faz isso.') }
  const anotar = (eu: Membro, acao: string, detalhe: string) => estado.gravar((b) => ({ banco: auditar(b, eu.nome, eu.contaId, acao, detalhe, 'acesso'), resposta: null }))

  /** Troca tudo mantendo quem está fazendo como administrador, com a mesma senha. */
  async function trocar(novo: Banco, eu: Membro, acao: string, detalhe: string) {
    const dela = novo.membros.find((m) => m.tipo === 'interno' && normalizar(m.email) === normalizar(eu.email)), id = dela?.id ?? eu.id
    const quem: Membro = { ...eu, ...dela, id, status: 'ativo', admin: true, ultimoAcesso: new Date().toISOString() }
    const banco: Banco = { ...novo, membros: [quem, ...novo.membros.filter((m) => m.id !== id)], config: { ...novo.config, agentes: { ...novo.config.agentes, iaLigada: estado.banco.config.agentes.iaLigada } } }
    await guardarNoComputador(estado.banco, o, 'antes-da-troca')
    await estado.trocarTudo(auditar(banco, eu.nome, EMPRESA_PRINCIPAL, acao, detalhe, 'acesso'))
    await db.transacao(async (tx) => {
      if (id !== eu.id) { await tx.consultar('delete from senhas where membro = $1', [id]); await tx.consultar('update senhas set membro = $1 where membro = $2', [id, eu.id]) }
      await tx.consultar('delete from sessoes'); await tx.consultar('delete from convites'); await tx.consultar('delete from visitas'); await tx.consultar('delete from noticias')
      await tx.consultar(`delete from senhas where not exists (select 1 from registros r where r.t = 'membros' and r.id = senhas.membro)`)
    })
    await depois()
  }

  s.rota('GET', '/api/sistema', comSessao(async (eu) => {
    if (eu.tipo !== 'interno') throw new Recusa(403, 'Você não vê as conexões.')
    const [n] = await db.consultar<{ n: string }>('select count(*) as n from registros')
    const b = estado.banco
    return {
      onde: o.local ? 'computador' : 'google', banco: db.tipo, tranca: db.tranca, registros: Number(n.n), ligouEm: new Date(o.ligouEm).toISOString(), versaoNode: process.versions.node,
      exemplos: b.membros.some((m) => m.email.endsWith('.exemplo')), copias: o.local ? listar(o.pasta) : [], pasta: o.local ? join(o.pasta, 'copias') : null,
    }
  }))
  s.rota('GET', '/api/sistema/copia', comSessao(async (eu) => { admin(eu); await anotar(eu, 'Baixou a cópia de segurança', `${estado.banco.contas.length} contas`); return copiar(estado.banco) }))
  s.rota('POST', '/api/sistema/voltar', comSessao(async (eu, p) => { admin(eu); const novo = ler(p.corpo.copia); await trocar(novo, eu, 'Voltou uma cópia de segurança', `Cópia de ${String((p.corpo.copia as Copia).quando).slice(0, 10)}`); return { ok: true } }), { limite: 80_000_000 })
  s.rota('POST', '/api/sistema/limpar', comSessao(async (eu, p) => {
    admin(eu)
    if (p.corpo.confirmo !== 'LIMPAR') throw new Recusa(400, 'Escreva LIMPAR para confirmar.')
    await trocar({ ...bancoLimpo(), membros: [] }, { ...eu, equipes: ['eq-diretoria'] }, 'Começou limpo', 'Os dados anteriores foram apagados')
    return { ok: true }
  }))
}

// ---------- Cópias no computador: uma por dia, as últimas catorze ----------
const pastaDasCopias = (pasta: string) => join(pasta, 'copias')
function listar(pasta: string): { nome: string; tamanho: number; quando: string }[] {
  try { return readdirSync(pastaDasCopias(pasta)).filter((n) => n.endsWith('.json')).map((nome) => { const x = statSync(join(pastaDasCopias(pasta), nome)); return { nome, tamanho: x.size, quando: x.mtime.toISOString() } }).sort((a, b) => b.quando.localeCompare(a.quando)) } catch { return [] }
}
export async function guardarNoComputador(b: Banco, o: { local: boolean; pasta: string }, marca = '') {
  if (!o.local) return // no Google, quem faz a cópia diária é o próprio Cloud SQL
  const pasta = pastaDasCopias(o.pasta), nome = `${dia(0)}${marca ? `-${marca}` : ''}.json`
  mkdirSync(pasta, { recursive: true })
  writeFileSync(join(pasta, `${nome}.meio`), JSON.stringify(copiar(b)))
  renameSync(join(pasta, `${nome}.meio`), join(pasta, nome)) // só troca de nome depois de escrever inteiro
  for (const velha of listar(o.pasta).slice(GUARDAR)) unlinkSync(join(pasta, velha.nome))
}
/** Chamada de tempos em tempos: faz a cópia do dia se ela ainda não existe. */
export async function copiaDoDia(estado: Estado, o: { local: boolean; pasta: string }) {
  if (o.local && estado.pronto && !listar(o.pasta).some((c) => c.nome === `${dia(0)}.json`)) await guardarNoComputador(estado.banco, o)
}
