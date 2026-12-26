// Toda gravação que vem de uma tela passa por aqui, nesta ordem:
//  1. a mudança cabe no estado de agora? (se outra pessoa mexeu no mesmo campo, avisa em vez de apagar)
//  2. o servidor escreve o que não se confia à tela: número, autor, hora
//  3. o Painel de Acessos deixa? (src/lib/regras.ts, o mesmo arquivo que a tela usa)
//  4. entra na auditoria, inclusive quando foi barrada
import type { Banco, Membro } from '../src/types'
import { proximoNumero } from '../src/lib/areas'
import { auditar, normalizar } from '../src/lib/cadastros'
import { comSemente } from '../src/lib/datas'
import { aplicar, calcular, type Linha, type Lista, type Mudanca } from '../src/lib/diferencas'
import { resultadoDe } from '../src/lib/operacao'
import { efeitosDe, fazerOperacao, OPERACOES, porqueNaoOpera, type NomeOperacao } from '../src/lib/operacoes'
import { conferir } from '../src/lib/regras'
import { Recusa } from './estado'

export interface PedidoDeMudanca { acao: string; detalhe: string; contaId?: string; categoria?: 'acesso' | 'dados' }

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
export function lerRotulo(c: Record<string, unknown>, eu: Membro): PedidoDeMudanca {
  return { acao: texto(c.acao, 120) || 'Mudança', detalhe: texto(c.detalhe, 400), categoria: c.categoria === 'acesso' ? 'acesso' : 'dados', contaId: eu.tipo === 'cliente' ? eu.contaId : texto(c.contaId, 80) || eu.contaId }
}

// Só o servidor escreve nestas
const FECHADAS = new Set<string>(['auditoria', 'execucoes', 'consumo', 'desempenho', 'rondas', 'achados'])
// O que a tela do cliente pode criar direto, e com quais campos. O resto nasce por operação com nome (contratar um plano, por exemplo).
const NOVO_DO_PORTAL: Partial<Record<Lista, string[]>> = {
  contatos: ['nome', 'telefone', 'origem', 'etapa', 'criadoPor', 'atualizadoEm', 'autorizou'], vendas: ['contatoId', 'descricao', 'valor', 'data', 'registradaPor'],
  chamados: ['numero', 'titulo', 'descricao', 'tipo', 'origem', 'canal', 'categoria', 'nivel', 'solicitanteId', 'status', 'prioridade', 'equipeId', 'criadoEm', 'prazo'],
  mensagens: ['chamadoId', 'autor', 'tipo', 'texto', 'quando'], falas: ['conversaId', 'de', 'autor', 'texto', 'quando', 'modeloMsgId'], prontas: ['titulo', 'texto'],
  agendamentos: ['servicoId', 'profissionalId', 'pessoa', 'telefone', 'inicio', 'fim', 'status', 'origem', 'criadoEm', 'conversaId', 'remarcacoes', 'daEspera'],
  esperas: ['servicoId', 'profissionalId', 'pessoa', 'telefone', 'periodo', 'situacao', 'criadoEm'], lgpd: ['titular', 'email', 'tipo', 'status', 'abertaEm', 'prazo'],
}

function lerMudancas(v: unknown, b: Banco, eu: Membro): Mudanca[] {
  const nao = (motivo = 'Mudança que não dá para entender.') => new Recusa(400, motivo)
  if (!Array.isArray(v) || v.length > 2000) throw nao()
  for (const m of v as (Mudanca & Record<string, unknown>)[]) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[\w.-]{1,90}$/.test(m.id)) throw nao()
    if (m.t !== 'config' && !Array.isArray(b[m.t])) throw nao()
    if (FECHADAS.has(m.t)) throw nao('Isso é escrito pelo sistema.')
    if ('campos' in m && (typeof m.campos !== 'object' || typeof m.antes !== 'object' || !m.campos || !m.antes)) throw nao()
    if (JSON.stringify(m).length > (eu.tipo === 'cliente' ? 20_000 : 400_000)) throw nao('O texto está grande demais.')
    if ('novo' in m) {
      if (!m.novo || typeof m.novo !== 'object') throw nao()
      if (eu.tipo === 'cliente') {
        const pode = NOVO_DO_PORTAL[m.t as Lista]
        if (!pode) throw new Recusa(403, 'Isso não é criado por aqui.')
        const novo = m.novo as Linha
        for (const k of Object.keys(novo)) if (k !== 'id' && k !== 'contaId' && !pode.includes(k)) delete novo[k]
      }
    }
  }
  return v as Mudanca[]
}

/** O que o servidor escreve por cima do que veio da tela. */
function carimbar(antes: Banco, depois: Banco, eu: Membro, mexidos: Mudanca[]): Banco {
  let b = depois
  const agora = new Date().toISOString()
  const trocar = (t: Lista, id: string, f: (r: Linha) => Linha) => { b = { ...b, [t]: (b[t] as unknown as Linha[]).map((r) => (r.id === id ? f(r) : r)) } as Banco }
  for (const m of mexidos) {
    if (m.t === 'config' || 'apagar' in m) continue
    const novo = 'novo' in m
    const por = (campos: Record<string, unknown>) => trocar(m.t as Lista, m.id, (r) => ({ ...r, ...campos }))
    if (novo) {
      if (m.t === 'chamados') por({ numero: proximoNumero(antes, m.novo.origem === 'interno' ? 'OC' : 'CH'), criadoEm: agora, ...(eu.tipo === 'cliente' ? { solicitanteId: eu.id, nivel: 1, canal: 'portal' } : {}) })
      if (m.t === 'problemas') por({ numero: proximoNumero(antes, 'PB'), criadoEm: agora, criadoPorId: eu.id })
      if (m.t === 'propostas') por({ numero: `PRO-${String(Math.max(0, ...antes.propostas.map((p) => Number(p.numero.slice(4)) || 0)) + 1).padStart(4, '0')}` })
      if (m.t === 'mensagens') por({ autor: eu.nome, quando: agora })
      if (m.t === 'falas') por(m.novo.de === 'sistema' ? { autor: 'Sistema', quando: agora } : { autor: eu.nome, quando: agora })
      if (m.t === 'vendas') por({ registradaPor: eu.nome })
      if (m.t === 'contatos') por({ criadoPor: eu.nome })
      if (m.t === 'versoes') por({ autor: eu.nome, criadaEm: agora, rodada: undefined })
      if (m.t === 'artigos') por({ autorId: eu.id, atualizadoEm: agora.slice(0, 10) })
      if (m.t === 'combinados') por({ criadoPorId: eu.id, criadoEm: agora, origem: 'pessoa', feitoEm: undefined, adiado: undefined })
      if (['reunioes', 'combinados', 'desenvolvimento', 'coberturas', 'iniciativas'].includes(m.t)) por({ contaId: eu.contaId })
    } else {
      if (m.t === 'combinados' && 'situacao' in m.campos) por({ feitoEm: m.campos.situacao === 'feito' ? agora : undefined })
      if (m.t === 'implantacoes' && 'homologacao' in m.campos) trocar('implantacoes', m.id, (r) => ({ ...r, homologacao: r.homologacao ? { ...(r.homologacao as object), quando: agora } : undefined }))
    }
    // Versão que vai ao ar leva a nota que o servidor conhece, não a que a tela mandou
    if (m.t === 'versoes') { const v = b.versoes.find((x) => x.id === m.id), a = antes.agentes.find((x) => x.id === v?.agenteId); if (v?.situacao === 'publicada' && a) por({ resultado: resultadoDe(antes, a, v) ?? undefined }) }
  }
  return b
}

/** Conferências que só fazem sentido no servidor, porque a tela não enxerga tudo. */
function soAqui(antes: Banco, depois: Banco, eu: Membro): string | null {
  if (antes.membros !== depois.membros) {
    const vistos = new Set<string>()
    for (const m of depois.membros) {
      if (!m.email) continue
      const e = normalizar(m.email)
      if (vistos.has(e)) return 'Já existe um cadastro com esse e-mail.'
      vistos.add(e)
    }
    const quantos = (b: Banco) => b.membros.filter((m) => m.admin && m.status === 'ativo').length
    if (quantos(antes) > 0 && quantos(depois) === 0) return 'Precisa sobrar pelo menos um administrador.'
    if (depois.membros.some((m) => { const a = antes.membros.find((x) => x.id === m.id); return a && (a.contaId !== m.contaId || a.tipo !== m.tipo) })) return 'Ninguém muda de empresa.'
  }
  if (antes.agentes !== depois.agentes && depois.agentes.some((a) => { const x = antes.agentes.find((y) => y.id === a.id); return x && (x.chave !== a.chave || x.codigoPublico !== a.codigoPublico) })) return 'A chave e o endereço do agente são gerados pelo servidor.'
  if (antes.config !== depois.config && antes.config.agentes.iaLigada !== depois.config.agentes.iaLigada) return 'Quem liga a IA é a chave, em Painel de Acessos.'
  // A frase automática da conversa só fala de quem está fazendo
  if (antes.falas !== depois.falas) { const tinha = new Set(antes.falas); for (const f of depois.falas) if (!tinha.has(f) && f.de === 'sistema' && !antes.falas.some((x) => x.id === f.id) && !f.texto.startsWith(eu.nome + ' ')) return 'Ninguém escreve em nome do sistema.' }
  return null
}

/** Duas linhas com o mesmo código estragariam o banco. */
export function semRepetir(antes: Banco, depois: Banco) {
  for (const t of Object.keys(depois) as (keyof Banco)[]) {
    if (antes[t] === depois[t] || !Array.isArray(depois[t])) continue
    const l = depois[t] as { id: string }[]
    if (new Set(l.map((x) => x.id)).size !== l.length) throw new Recusa(409, 'Esse registro já existe.')
  }
}

function fechar(antes: Banco, depois: Banco, eu: Membro, p: PedidoDeMudanca, efeitos: (keyof Banco)[]): Banco {
  semRepetir(antes, depois)
  const nao = soAqui(antes, depois, eu) ?? conferir(antes, depois, eu, efeitos)
  if (nao) throw new Recusa(403, nao, { barrado: true })
  return auditar(depois, eu.nome, p.contaId ?? eu.contaId, p.acao, p.detalhe, p.categoria)
}

export function alterar(b: Banco, eu: Membro, mudancas: unknown, p: PedidoDeMudanca): Banco {
  const l = lerMudancas(mudancas, b, eu)
  const r = aplicar(b, l)
  if ('conflito' in r) throw new Recusa(409, `${r.conflito} Confira como ficou e faça de novo.`)
  return fechar(b, carimbar(b, r.banco, eu, l), eu, p, [])
}

export function operar(b: Banco, eu: Membro, nome: unknown, dados: unknown, id: string, p: PedidoDeMudanca): Banco {
  const o = typeof nome === 'string' && Object.hasOwn(OPERACOES, nome) ? OPERACOES[nome as NomeOperacao] : null
  if (!o || o.soExemplo || !dados || typeof dados !== 'object' || JSON.stringify(dados).length > 100_000) throw new Recusa(400, 'Essa ação não existe aqui.')
  const n = nome as NomeOperacao
  const depois = comSemente(id, () => fazerOperacao(n, b, dados, eu))
  const nao = porqueNaoOpera(n, b, depois, dados, eu)
  if (nao) throw new Recusa(403, nao, { barrado: true })
  return fechar(b, carimbar(b, depois, eu, calcular(b, depois).filter((m) => 'novo' in m && (m.t === 'chamados' || m.t === 'problemas'))), eu, p, efeitosDe(n, dados, b))
}

export const barrado = (b: Banco, eu: Membro, p: PedidoDeMudanca, motivo: string): Banco => auditar(b, eu.nome, p.contaId ?? eu.contaId, 'Bloqueado pelo Painel de Acessos', `${p.acao}: ${p.detalhe}. ${motivo}`, 'acesso')
