// Fatura do mês (mensalidade + implantação única + excedente) e margem por cliente e por agente.
// O valor sai sempre do contrato e do consumo medido, nunca digitado.
import type { Agente, Banco, Conta, ItemFatura } from '../types'
import { EMPRESA_PRINCIPAL, META, planoPorId } from '../data/base'
import { CLIENTE_TIPICO } from '../data/edicao'
import { novoId } from './datas'
import { consumo30, custoConta, mesAno, receitaConta, somaConsumo } from './formato'

const centavos = (v: number) => Math.round(v * 100) / 100
export const totalItens = (l: ItemFatura[]) => centavos(l.reduce((s, i) => s + i.valor, 0))
const curto = (titulo: string) => titulo.replace('Anexo: ', '')

const mesAntes = (competencia: string) => { const [a, m] = competencia.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}` }

// Respostas acima da franquia dentro de um mês
export function excedenteDoMes(b: Banco, a: Agente, competencia: string) {
  const incluidas = planoPorId(a.planoId)?.respostas_incluidas ?? 0
  const usadas = somaConsumo(b.consumo.filter((c) => c.agenteId === a.id && c.data.startsWith(competencia))).respostas
  const alem = incluidas ? Math.max(0, usadas - incluidas) : 0
  return { alem, valor: centavos(alem * (a.canal.includes('whatsapp') ? META.excedente.whatsapp : META.excedente.crm_site)) }
}

export function itensDaFatura(b: Banco, contaId: string, competencia: string): ItemFatura[] {
  const contratos = b.contratos.filter((c) => c.contaId === contaId && c.status === 'assinado' && c.tipo === 'anexo')
  const itens: ItemFatura[] = contratos.map((c) => ({ nome: curto(c.titulo), valor: c.valorMensal }))
  const desconto = contratos.reduce((s, c) => s + c.valorMensal * c.desconto, 0)
  const pct = contratos[0]?.desconto ?? 0
  if (desconto > 0) itens.push({ nome: pct === 1 ? 'Desconto parceiro fundador 100%' : `Desconto ${Math.round(pct * 100)}%`, valor: -centavos(desconto) })
  for (const c of contratos.filter((c) => c.implantacao && !c.implantacaoCobrada)) itens.push({ nome: `Implantação (uma vez): ${curto(c.titulo)}`, valor: c.implantacao! })
  // A mensalidade é do mês; o excedente é do mês anterior, que já fechou. Assim nada fica de fora nem é cobrado pela metade.
  // Parceiro com 100% de desconto não paga excedente, mas o consumo continua medido.
  const fechado = mesAntes(competencia)
  if (pct < 1) for (const a of b.agentes.filter((a) => a.contaId === contaId && a.status !== 'rascunho')) { const e = excedenteDoMes(b, a, fechado); if (e.alem) itens.push({ nome: `Excedente de ${mesAno(fechado).split(' ')[0]}: ${e.alem} respostas de ${a.nome}`, valor: e.valor }) }
  return itens
}

// Uma fatura por conta ativa que ainda não tem a do mês. A implantação cobrada fica marcada para não entrar de novo.
export const faltaFaturar = (b: Banco, competencia: string) => b.contas.filter((c) => c.tipo !== 'principal' && c.status === 'ativa' && !b.faturas.some((f) => f.contaId === c.id && f.competencia === competencia))
export function gerarFaturas(b: Banco, competencia: string, vencimento: string): Banco {
  const contas = faltaFaturar(b, competencia)
  return {
    ...b,
    faturas: [...b.faturas, ...contas.map((c) => { const itens = itensDaFatura(b, c.id, competencia); return { id: novoId('fat'), contaId: c.id, competencia, valor: totalItens(itens), status: 'aberta' as const, vencimento, itens } })],
    contratos: b.contratos.map((c) => (c.implantacao && !c.implantacaoCobrada && c.status === 'assinado' && contas.some((x) => x.id === c.contaId) ? { ...c, implantacaoCobrada: true } : c)),
  }
}

// ---------------------------------------------------------------------
// Margem com tudo: IA, WhatsApp, servidor, impostos e hora de gente (30 dias)
// ---------------------------------------------------------------------
export function suporteDaConta(b: Banco, contaId: string, desde: string) {
  const n = b.chamados.filter((c) => c.contaId === contaId && c.origem === 'externo' && c.tipo === 'suporte' && c.criadoEm.slice(0, 10) >= desde).length
  return { chamados: n, custo: n * b.config.agentes.horasPorChamado * b.config.agentes.horaSuporte }
}

export function margemDaConta(b: Banco, c: Conta, desde: string) {
  const receita = receitaConta(b, c.id), custo = custoConta(b, c), suporte = suporteDaConta(b, c.id, desde).custo
  return { receita, custo, suporte, margem: receita - custo.total - suporte }
}

// O que os agentes da própria empresa gastam em 30 dias. Não tem mensalidade: entra no resultado como custo.
export function usoProprio(b: Banco) {
  const s = somaConsumo(consumo30(b).filter((c) => c.contaId === EMPRESA_PRINCIPAL))
  return { ia: s.ia, whats: s.whats, total: s.ia + s.whats }
}
export const margemTipica = () => CLIENTE_TIPICO.planos.reduce((s, id) => s + (planoPorId(id)?.margem_mes ?? 0), 0)

export function margemPorAgente(b: Banco) {
  return b.agentes.filter((a) => ['ativo', 'pausado'].includes(a.status)).map((a) => {
    const ct = b.contratos.find((c) => c.id === a.contratoId)
    const receita = ct && ct.status === 'assinado' ? ct.valorMensal * (1 - ct.desconto) : 0
    const s = somaConsumo(consumo30(b).filter((c) => c.agenteId === a.id))
    const servidor = planoPorId(a.planoId)?.rateio_plataforma ?? 0
    const impostos = receita * META.imposto_taxas
    return { a, receita, ia: s.ia, whats: s.whats, servidor, impostos, margem: receita - s.ia - s.whats - servidor - impostos }
  }).sort((x, y) => x.margem - y.margem)
}
