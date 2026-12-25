// O que mudou entre dois estados do banco, registro por registro.
//  • A tela manda "mudanças" para o servidor: só os campos mexidos, com o valor que ela via antes.
//    Se outra pessoa mexeu no mesmo campo no meio, o servidor percebe e avisa em vez de apagar.
//  • O servidor manda "envios" para as telas: o registro inteiro, já recortado para cada pessoa.
import type { Banco } from '../types'
import { igual } from './igual'

export type Lista = { [K in keyof Banco]: Banco[K] extends { id: string }[] ? K : never }[keyof Banco]
export type Linha = { id: string } & Record<string, unknown>
type Campos = Record<string, unknown>
export type Mudanca =
  | { t: Lista; id: string; novo: Linha; fim: boolean }
  | { t: Lista; id: string; apagar: true }
  | { t: Lista | 'config'; id: string; campos: Campos; antes: Campos } // null = campo vazio
export interface Envio { t: Lista | 'config'; id: string; r: Campos | null; fim?: boolean }

const listas = (b: Banco) => (Object.keys(b) as (keyof Banco)[]).filter((k) => Array.isArray(b[k])) as Lista[]
const linhas = (b: Banco, t: Lista) => b[t] as unknown as Linha[]
const semNada = (v: unknown) => (v === undefined ? null : v)

function camposMudados(a: Campos, d: Campos) {
  const campos: Campos = {}, antes: Campos = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) if (!igual(semNada(a[k]), semNada(d[k]))) { campos[k] = semNada(d[k]); antes[k] = semNada(a[k]) }
  return Object.keys(campos).length ? { campos, antes } : null
}

/** Percorre só o que mudou. `fim` diz se o registro novo entrou depois dos que já existiam. */
function percorrer(antes: Banco, depois: Banco, ver: (t: Lista, id: string, a?: Linha, d?: Linha, fim?: boolean) => void) {
  for (const t of listas(depois)) {
    if (antes[t] === depois[t]) continue
    const resto = new Map(linhas(antes, t).map((x) => [x.id, x]))
    let fim = false
    for (const d of linhas(depois, t)) {
      const a = resto.get(d.id)
      if (a) { fim = true; resto.delete(d.id); if (a !== d) ver(t, d.id, a, d) } else ver(t, d.id, undefined, d, fim)
    }
    for (const a of resto.values()) ver(t, a.id, a)
  }
}

export function calcular(antes: Banco, depois: Banco): Mudanca[] {
  const r: Mudanca[] = []
  percorrer(antes, depois, (t, id, a, d, fim) => {
    if (!a) r.push({ t, id, novo: d!, fim: !!fim })
    else if (!d) r.push({ t, id, apagar: true })
    else { const c = camposMudados(a, d); if (c) r.push({ t, id, ...c }) }
  })
  const c = antes.config === depois.config ? null : camposMudados(antes.config as unknown as Campos, depois.config as unknown as Campos)
  if (c) r.push({ t: 'config', id: 'config', ...c })
  return r
}

export function envios(antes: Banco, depois: Banco): Envio[] {
  const r: Envio[] = []
  percorrer(antes, depois, (t, id, a, d, fim) => { if (!d) r.push({ t, id, r: null }); else if (!a || !igual(a, d)) r.push({ t, id, r: d, ...(fim ? { fim } : {}) }) })
  if (!igual(antes.config, depois.config)) r.push({ t: 'config', id: 'config', r: depois.config as unknown as Campos })
  return r
}

const juntar = (r: Campos, campos: Campos) => { const n = { ...r, ...campos }; for (const k of Object.keys(campos)) if (campos[k] === null) delete n[k]; return n }

/** Troca, tira e inclui de uma vez, sem mexer na ordem do que já estava lá. */
function mexer(b: Banco, porTabela: Map<Lista, { trocas: Map<string, Linha | null>; inicio: Linha[]; fim: Linha[] }>): Banco {
  const n = { ...b } as Banco
  for (const [t, { trocas, inicio, fim }] of porTabela) {
    const l = trocas.size ? linhas(b, t).flatMap((x) => { const y = trocas.get(x.id); return y === undefined ? [x] : y === null ? [] : [y] }) : linhas(b, t)
    ;(n as unknown as Record<string, unknown>)[t] = inicio.length || fim.length ? [...inicio, ...l, ...fim] : l
  }
  return n
}
const caixas = () => {
  const m = new Map<Lista, { trocas: Map<string, Linha | null>; inicio: Linha[]; fim: Linha[] }>()
  return { m, de: (t: Lista) => { if (!m.has(t)) m.set(t, { trocas: new Map(), inicio: [], fim: [] }); return m.get(t)! } }
}

/** No servidor: põe as mudanças de uma tela em cima do estado de agora. Devolve o motivo quando não dá. */
export function aplicar(b: Banco, mudancas: Mudanca[]): { banco: Banco } | { conflito: string } {
  const { m, de } = caixas()
  let config = b.config
  for (const x of mudancas) {
    if (x.t === 'config') {
      if (!('campos' in x)) return { conflito: 'Mudança que não dá para entender.' }
      const atual = config as unknown as Campos
      if (Object.keys(x.campos).some((k) => !igual(semNada(atual[k]), x.antes[k]))) return { conflito: 'Outra pessoa mudou estas regras agora.' }
      config = juntar(atual, x.campos) as unknown as Banco['config']
      continue
    }
    if (!Array.isArray(b[x.t])) return { conflito: 'Mudança que não dá para entender.' }
    const atual = linhas(b, x.t).find((r) => r.id === x.id)
    if ('novo' in x) {
      if (atual || x.novo.id !== x.id) return { conflito: 'Esse registro já existe.' }
      de(x.t)[x.fim ? 'fim' : 'inicio'].push(x.novo)
      continue
    }
    if (!atual) return { conflito: 'Esse registro não existe mais.' }
    if ('apagar' in x) { de(x.t).trocas.set(x.id, null); continue }
    if (Object.keys(x.campos).some((k) => k === 'id' || !igual(semNada(atual[k]), x.antes[k]))) return { conflito: 'Outra pessoa mudou isto agora.' }
    de(x.t).trocas.set(x.id, juntar(atual, x.campos) as Linha)
  }
  const banco = mexer(b, m)
  return { banco: config === b.config ? banco : { ...banco, config } }
}

/** Na tela: põe o que chegou do servidor. Receber duas vezes a mesma coisa não muda nada. */
export function receber(b: Banco, lista: Envio[]): Banco {
  const { m, de } = caixas()
  let config = b.config
  for (const e of lista) {
    if (e.t === 'config') { if (e.r) config = e.r as unknown as Banco['config']; continue }
    const tem = linhas(b, e.t).some((x) => x.id === e.id), c = de(e.t)
    if (tem || !e.r) c.trocas.set(e.id, e.r as Linha | null)
    else c[e.fim ? 'fim' : 'inicio'].push(e.r as Linha)
  }
  return { ...mexer(b, m), config }
}
