// =====================================================================
// Motor de exibições: aplica filtros, ordena, agrupa e soma.
// Sempre respeita o Painel de Acessos: a mesma exibição mostra registros
// diferentes para pessoas diferentes, e campo restrito não filtra nem soma.
// =====================================================================
import type { AcessoCampo, CampoId, Nivel, Privilegio, TabelaId } from './acessos'
import type { Agregacao, Banco, Condicao, Exibicao, GrupoFiltro, Membro, Operador } from '../types'
import { campoMeta, opcoesCampo, tabelaMeta, type CampoMeta, type Opcao, type TabelaMeta, type TabelaRef, type TipoCampo } from './metadados'
import { reais, numero, data as fData } from './formato'
import { isoLocal } from './datas'

export interface OperadorInfo { id: Operador; nome: string; valor: 'nenhum' | 'um' | 'dois' | 'lista' | 'dias' }

const O = (id: Operador, nome: string, valor: OperadorInfo['valor'] = 'um'): OperadorInfo => ({ id, nome, valor })
const VAZIOS = [O('vazio', 'está vazio', 'nenhum'), O('preenchido', 'está preenchido', 'nenhum')]

export const OPERADORES: Record<TipoCampo, OperadorInfo[]> = {
  texto: [O('contem', 'contém'), O('nao_contem', 'não contém'), O('igual', 'é igual a'), O('diferente', 'é diferente de'), O('comeca', 'começa com'), O('termina', 'termina com'), ...VAZIOS],
  numero: [O('igual', 'igual a'), O('diferente', 'diferente de'), O('maior', 'maior que'), O('maior_igual', 'maior ou igual a'), O('menor', 'menor que'), O('menor_igual', 'menor ou igual a'), O('entre', 'entre', 'dois'), ...VAZIOS],
  moeda: [O('igual', 'igual a'), O('diferente', 'diferente de'), O('maior', 'maior que'), O('maior_igual', 'maior ou igual a'), O('menor', 'menor que'), O('menor_igual', 'menor ou igual a'), O('entre', 'entre', 'dois'), ...VAZIOS],
  data: [
    O('hoje', 'é hoje', 'nenhum'), O('ontem', 'foi ontem', 'nenhum'), O('amanha', 'é amanhã', 'nenhum'),
    O('ultimos_dias', 'nos últimos … dias', 'dias'), O('proximos_dias', 'nos próximos … dias', 'dias'), O('mais_de_dias', 'há mais de … dias', 'dias'),
    O('esta_semana', 'nesta semana', 'nenhum'), O('este_mes', 'neste mês', 'nenhum'), O('mes_passado', 'no mês passado', 'nenhum'), O('proximo_mes', 'no próximo mês', 'nenhum'), O('este_ano', 'neste ano', 'nenhum'),
    O('em', 'no dia'), O('antes', 'antes de'), O('depois', 'depois de'), O('entre', 'entre', 'dois'), ...VAZIOS,
  ],
  opcao: [O('um_de', 'é um de', 'lista'), O('nenhum_de', 'não é nenhum de', 'lista'), ...VAZIOS],
  booleano: [O('sim', 'é Sim', 'nenhum'), O('nao', 'é Não', 'nenhum')],
  referencia: [O('um_de', 'é um de', 'lista'), O('nenhum_de', 'não é nenhum de', 'lista'), O('sou_eu', 'sou eu', 'nenhum'), O('minhas_equipes', 'é das minhas equipes', 'nenhum'), ...VAZIOS],
}

export const operadorInfo = (tipo: TipoCampo, op: Operador) => OPERADORES[tipo].find((o) => o.id === op) ?? OPERADORES[tipo][0]

export interface Contexto {
  banco: Banco
  usuario: Membro
  campo: (c: CampoId) => AcessoCampo
  nivel: (t: TabelaId, p: Privilegio) => Nivel
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filtrar: (t: TabelaId, lista: any[]) => any[]
}

// Na lista de escolha de um filtro só entra o registro que a pessoa pode ver
const LISTA_DA_REF: Partial<Record<TabelaRef, [TabelaId, keyof Banco]>> = {
  contas: ['contas', 'contas'], agentes: ['agentes', 'agentes'], oportunidades: ['oportunidades', 'oportunidades'], problemas: ['problemas', 'problemas'],
  campanhas: ['campanhas', 'campanhas'], projetos: ['campanhas', 'projetos'], anuncios: ['campanhas', 'anuncios'], publicos: ['campanhas', 'publicos'], criativos: ['criativos', 'criativos'],
}
export function opcoesVisiveis(ctx: Contexto, c: CampoMeta): Opcao[] {
  const [acesso, lista] = (c.ref && LISTA_DA_REF[c.ref]) ?? []
  if (!acesso || !lista) return opcoesCampo(ctx.banco, c)
  const pode = new Set(ctx.filtrar(acesso, ctx.banco[lista] as { id: string }[]).map((x) => x.id))
  return opcoesCampo(ctx.banco, c).filter((o) => pode.has(o.valor))
}

export const podeLerCampo = (ctx: Contexto, c: CampoMeta) => !c.sensivel || ctx.campo(c.sensivel) >= 2
export const campoVisivel = (ctx: Contexto, c: CampoMeta) => !c.sensivel || ctx.campo(c.sensivel) >= 1

// ---------- Datas ----------
const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const paraData = (v: unknown) => (typeof v === 'string' && v ? new Date(v.length === 10 ? v + 'T12:00:00' : v) : null)
const DIA = 86400000

function testarData(op: Operador, v: Date | null, a?: string | number, b?: string | number): boolean {
  if (op === 'vazio') return !v
  if (op === 'preenchido') return !!v
  if (!v) return false
  const hoje = inicioDia(new Date())
  const d = inicioDia(v)
  const dif = Math.round((d.getTime() - hoje.getTime()) / DIA)
  const n = Number(a ?? 0)
  switch (op) {
    case 'hoje': return dif === 0
    case 'ontem': return dif === -1
    case 'amanha': return dif === 1
    case 'ultimos_dias': return dif <= 0 && dif >= -n
    case 'proximos_dias': return dif >= 0 && dif <= n
    case 'mais_de_dias': return dif < -n
    case 'esta_semana': { const ini = new Date(hoje); ini.setDate(hoje.getDate() - hoje.getDay()); const fim = new Date(ini); fim.setDate(ini.getDate() + 6); return d >= ini && d <= fim }
    case 'este_mes': return d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear()
    case 'mes_passado': { const m = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear() }
    case 'proximo_mes': { const m = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear() }
    case 'este_ano': return d.getFullYear() === hoje.getFullYear()
    case 'em': { const x = paraData(String(a)); return !!x && inicioDia(x).getTime() === d.getTime() }
    case 'antes': { const x = paraData(String(a)); return !!x && d < inicioDia(x) }
    case 'depois': { const x = paraData(String(a)); return !!x && d > inicioDia(x) }
    case 'entre': { const x = paraData(String(a)); const y = paraData(String(b)); return !!x && !!y && d >= inicioDia(x) && d <= inicioDia(y) }
    default: return true
  }
}

function testar(c: Condicao, meta: CampoMeta, r: unknown, ctx: Contexto): boolean {
  const v = meta.ler(r, ctx.banco)
  const vazio = v === undefined || v === null || v === ''
  if (c.operador === 'vazio' && meta.tipo !== 'data') return vazio
  if (c.operador === 'preenchido' && meta.tipo !== 'data') return !vazio
  switch (meta.tipo) {
    case 'texto': {
      const s = String(v ?? '').toLowerCase()
      const q = String(c.valor ?? '').toLowerCase()
      switch (c.operador) {
        case 'contem': return s.includes(q)
        case 'nao_contem': return !s.includes(q)
        case 'igual': return s === q
        case 'diferente': return s !== q
        case 'comeca': return s.startsWith(q)
        case 'termina': return s.endsWith(q)
      }
      return true
    }
    case 'numero':
    case 'moeda': {
      if (vazio) return c.operador === 'diferente'
      const n = Number(v)
      const a = Number(c.valor)
      switch (c.operador) {
        case 'igual': return n === a
        case 'diferente': return n !== a
        case 'maior': return n > a
        case 'maior_igual': return n >= a
        case 'menor': return n < a
        case 'menor_igual': return n <= a
        case 'entre': return n >= a && n <= Number(c.valor2)
      }
      return true
    }
    case 'data': return testarData(c.operador, paraData(v), c.valor as string | number, c.valor2)
    case 'booleano': return c.operador === 'sim' ? v === true : v !== true
    case 'opcao':
    case 'referencia': {
      const lista = Array.isArray(c.valor) ? c.valor : []
      const s = vazio ? '' : String(v)
      switch (c.operador) {
        case 'um_de': return lista.length === 0 || lista.includes(s)
        case 'nenhum_de': return !lista.includes(s)
        case 'sou_eu': return s === ctx.usuario.id
        case 'minhas_equipes': {
          if (meta.ref === 'equipes') return ctx.usuario.equipes.includes(s)
          const m = ctx.banco.membros.find((x) => x.id === s)
          return !!m && m.equipes.some((e) => ctx.usuario.equipes.includes(e))
        }
      }
      return true
    }
  }
}

// Avalia um grupo (E / OU). Condições sobre campos restritos são ignoradas.
export function avaliar(g: GrupoFiltro, t: TabelaMeta, r: unknown, ctx: Contexto): boolean {
  const itens = g.itens.filter((i) => i.tipo === 'grupo' || (campoMeta(t, i.campo) && podeLerCampo(ctx, campoMeta(t, i.campo)!)))
  if (itens.length === 0) return true
  const res = (i: Condicao | GrupoFiltro) => (i.tipo === 'grupo' ? avaliar(i, t, r, ctx) : testar(i, campoMeta(t, i.campo)!, r, ctx))
  return g.juncao === 'e' ? itens.every(res) : itens.some(res)
}

export function condicoesIgnoradas(g: GrupoFiltro, t: TabelaMeta, ctx: Contexto): number {
  return g.itens.reduce((s, i) => s + (i.tipo === 'grupo' ? condicoesIgnoradas(i, t, ctx) : campoMeta(t, i.campo) && podeLerCampo(ctx, campoMeta(t, i.campo)!) ? 0 : 1), 0)
}

export function contarCondicoes(g: GrupoFiltro): number {
  return g.itens.reduce((s, i) => s + (i.tipo === 'grupo' ? contarCondicoes(i) : 1), 0)
}

export interface Resultado {
  tabela: TabelaMeta
  linhas: unknown[]
  semAcesso: boolean
  ignoradas: number
}

export function executar(ex: Pick<Exibicao, 'tabela' | 'filtro' | 'ordem'>, ctx: Contexto): Resultado {
  const t = tabelaMeta(ex.tabela)
  if (!t) return { tabela: { id: ex.tabela, nome: '?', plural: '?', campos: [], linhas: () => [], titulo: () => '', descricao: '', acesso: 'contas', app: 'vendas' }, linhas: [], semAcesso: true, ignoradas: 0 }
  if (ctx.nivel(t.acesso, 'ler') === 0) return { tabela: t, linhas: [], semAcesso: true, ignoradas: 0 }
  let linhas = ctx.filtrar(t.acesso, t.linhas(ctx.banco)).filter((r) => avaliar(ex.filtro, t, r, ctx))
  const ord = ex.ordem && campoMeta(t, ex.ordem.campo)
  if (ord && podeLerCampo(ctx, ord)) {
    const dir = ex.ordem!.direcao === 'asc' ? 1 : -1
    linhas = [...linhas].sort((a, b) => {
      const x = ord.ler(a, ctx.banco) as string | number | undefined
      const y = ord.ler(b, ctx.banco) as string | number | undefined
      if (x === y) return 0
      if (x === undefined || x === null || x === '') return 1
      if (y === undefined || y === null || y === '') return -1
      return (x > y ? 1 : -1) * dir
    })
  }
  return { tabela: t, linhas, semAcesso: false, ignoradas: condicoesIgnoradas(ex.filtro, t, ctx) }
}

// ---------- Formatação de valores ----------
export function rotular(ctx: Contexto, c: CampoMeta, v: unknown): string {
  if (v === undefined || v === null || v === '') return '—'
  switch (c.tipo) {
    case 'moeda': return reais(Number(v))
    case 'numero': return numero(Number(v))
    case 'data': return fData(String(v))
    case 'booleano': return v ? 'Sim' : 'Não'
    case 'opcao':
    case 'referencia': return opcoesCampo(ctx.banco, c).find((o) => o.valor === String(v))?.nome ?? String(v)
    default: return String(v)
  }
}

export function valorCelula(ctx: Contexto, c: CampoMeta, r: unknown): string {
  if (c.sensivel) {
    const n = ctx.campo(c.sensivel)
    if (n === 0) return 'Restrito'
    if (n === 1) return '••••'
  }
  return rotular(ctx, c, c.ler(r, ctx.banco))
}

// ---------- Agrupar e somar (para os gráficos) ----------
export function agregar(linhas: unknown[], ag: Agregacao, campo: CampoMeta | undefined, ctx: Contexto): number | null {
  if (ag === 'contagem' || !campo) return linhas.length
  if (!podeLerCampo(ctx, campo)) return null
  const vals = linhas.map((r) => Number(campo.ler(r, ctx.banco))).filter((n) => !isNaN(n))
  if (!vals.length) return 0
  switch (ag) {
    case 'soma': return vals.reduce((s, n) => s + n, 0)
    case 'media': return vals.reduce((s, n) => s + n, 0) / vals.length
    case 'minimo': return Math.min(...vals)
    case 'maximo': return Math.max(...vals)
  }
}

const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function chaveData(v: unknown, periodo: 'dia' | 'semana' | 'mes'): { chave: string; rotulo: string } | null {
  const d = paraData(v)
  if (!d) return null
  if (periodo === 'mes') return { chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, rotulo: `${NOMES_MES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}` }
  if (periodo === 'semana') { const ini = inicioDia(d); ini.setDate(ini.getDate() - ini.getDay()); return { chave: isoLocal(ini), rotulo: `sem. ${ini.getDate()}/${ini.getMonth() + 1}` } }
  return { chave: isoLocal(d), rotulo: `${d.getDate()}/${d.getMonth() + 1}` }
}

export interface Grupo { chave: string; rotulo: string; linhas: unknown[] }

export function agrupar(linhas: unknown[], campo: CampoMeta, ctx: Contexto, periodo: 'dia' | 'semana' | 'mes' = 'mes'): Grupo[] {
  const mapa = new Map<string, Grupo>()
  for (const r of linhas) {
    const v = campo.ler(r, ctx.banco)
    let chave: string
    let rotulo: string
    if (campo.tipo === 'data') {
      const k = chaveData(v, periodo)
      chave = k?.chave ?? '~'
      rotulo = k?.rotulo ?? '(sem data)'
    } else {
      chave = v === undefined || v === null || v === '' ? '~' : String(v)
      rotulo = chave === '~' ? '(vazio)' : rotular(ctx, campo, v)
    }
    if (!mapa.has(chave)) mapa.set(chave, { chave, rotulo, linhas: [] })
    mapa.get(chave)!.linhas.push(r)
  }
  const grupos = [...mapa.values()]
  if (campo.tipo === 'data') return grupos.sort((a, b) => a.chave.localeCompare(b.chave))
  if (campo.opcoes) return grupos.sort((a, b) => campo.opcoes!.findIndex((o) => o.valor === a.chave) - campo.opcoes!.findIndex((o) => o.valor === b.chave))
  return grupos.sort((a, b) => b.linhas.length - a.linhas.length)
}

export const NOME_AGREGACAO: Record<Agregacao, string> = { contagem: 'Quantidade', soma: 'Soma', media: 'Média', minimo: 'Menor', maximo: 'Maior' }

export function formatarMedida(v: number | null, campo: CampoMeta | undefined, ag: Agregacao) {
  if (v === null) return 'Restrito'
  if (ag !== 'contagem' && campo?.tipo === 'moeda') return reais(v)
  return ag === 'media' && Math.abs(v) < 100 ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : numero(v)
}

export const filtroVazio = (): GrupoFiltro => ({ tipo: 'grupo', id: 'raiz', juncao: 'e', itens: [] })

// Frase legível de um filtro, para mostrar na lista de exibições
export function descreverFiltro(g: GrupoFiltro, t: TabelaMeta | undefined, ctx: Pick<Contexto, 'banco'>): string {
  if (!t || g.itens.length === 0) return 'Todos os registros'
  const partes = g.itens.map((i) => {
    if (i.tipo === 'grupo') return `(${descreverFiltro(i, t, ctx)})`
    const c = campoMeta(t, i.campo)
    if (!c) return '?'
    const o = operadorInfo(c.tipo, i.operador)
    let v = ''
    if (o.valor === 'lista') v = (Array.isArray(i.valor) ? i.valor : []).map((x) => opcoesCampo(ctx.banco, c).find((y) => y.valor === x)?.nome ?? x).join(', ')
    else if (o.valor === 'dias') v = ''
    else if (o.valor === 'dois') v = `${i.valor ?? ''} e ${i.valor2 ?? ''}`
    else if (o.valor === 'um') v = c.tipo === 'data' && i.valor ? fData(String(i.valor)) : String(i.valor ?? '')
    const nomeOp = o.valor === 'dias' ? o.nome.replace('…', String(i.valor ?? '?')) : o.nome
    return `${c.nome} ${nomeOp}${v ? ' ' + v : ''}`
  })
  return partes.join(g.juncao === 'e' ? ' e ' : ' ou ')
}
