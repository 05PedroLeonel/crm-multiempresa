// O caixa de uma empresa: lançamentos anotados pelo agente ou à mão. Quem soma é sempre este código.
import type { Banco, FormaPagamento, LancamentoCaixa, Membro } from '../types'
import { dia, novoId } from './datas'

export const FORMAS_PAGAMENTO: Record<FormaPagamento, string> = { pix: 'Pix', debito: 'débito', credito: 'crédito', dinheiro: 'dinheiro', boleto: 'boleto', outra: 'outra forma' }
export const CATEGORIAS_CAIXA = { entrada: ['Clientes', 'Investimento', 'Outros'], gasto: ['Ferramentas', 'Marketing', 'Impostos', 'Equipe', 'Escritório', 'Internet', 'Transporte', 'Alimentação', 'Outros'] }

export const vivos = (b: Banco, contaId: string) => b.caixa.filter((x) => x.contaId === contaId && !x.apagadoEm)
export const mesDe = (d: string) => d.slice(0, 7)

export interface ResumoCaixa { entradas: number; gastos: number; saldo: number; categorias: { nome: string; centavos: number }[]; itens: LancamentoCaixa[] }
export function resumirCaixa(l: LancamentoCaixa[], mes: string): ResumoCaixa {
  const itens = l.filter((x) => mesDe(x.dia) === mes).sort((a, b) => b.dia.localeCompare(a.dia) || b.numero - a.numero)
  const soma = (t: LancamentoCaixa['tipo']) => itens.filter((x) => x.tipo === t).reduce((s, x) => s + x.centavos, 0)
  const cats = new Map<string, number>()
  for (const x of itens) if (x.tipo === 'gasto') cats.set(x.categoria, (cats.get(x.categoria) ?? 0) + x.centavos)
  const entradas = soma('entrada'), gastos = soma('gasto')
  return { entradas, gastos, saldo: entradas - gastos, itens, categorias: [...cats].map(([nome, centavos]) => ({ nome, centavos })).sort((a, b) => b.centavos - a.centavos) }
}

/** "1.234,56", "45" ou "45.90" em centavos. null quando não dá para entender. */
export function lerValor(t: string): number | null {
  const s = t.trim().replace(/^R\$\s*/i, ''), br = /,\d{1,2}$/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s)
  const n = Number(br ? s.replace(/\./g, '').replace(',', '.') : s)
  return s && Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 100) : null
}

export interface DadosLancamento { contaId: string; tipo: LancamentoCaixa['tipo']; centavos: number; categoria: string; descricao: string; forma: FormaPagamento; dia: string }
/** Lançamento escrito à mão. Devolve o banco igual quando falta alguma coisa. */
export function lancar(b: Banco, d: DadosLancamento, eu: Membro): Banco {
  const ok = Number.isInteger(d.centavos) && d.centavos > 0 && d.centavos < 1e11 && ['entrada', 'gasto'].includes(d.tipo) && Object.hasOwn(FORMAS_PAGAMENTO, d.forma) && /^\d{4}-\d{2}-\d{2}$/.test(d.dia) && d.dia <= dia(0) && !!d.categoria.trim() && b.contas.some((c) => c.id === d.contaId)
  if (!ok) return b
  const numero = Math.max(0, ...b.caixa.filter((x) => x.contaId === d.contaId).map((x) => x.numero)) + 1
  const agenteId = b.agentes.find((a) => a.contaId === d.contaId && b.versoes.some((v) => v.agenteId === a.id && v.ferramentas.includes('lancar_financeiro')))?.id ?? '' // assim ele também aparece no extrato que o agente mostra
  return { ...b, caixa: [...b.caixa, { id: novoId('cx'), numero, contaId: d.contaId, agenteId, tipo: d.tipo, centavos: d.centavos, categoria: d.categoria.trim().slice(0, 40), descricao: d.descricao.trim().slice(0, 120), forma: d.forma, dia: d.dia, quem: eu.nome, criadoEm: new Date().toISOString() }] }
}
