import type { Banco, Conta, StatusChamado, TipoConta } from '../types'
import { META, planoPorId } from '../data/base'
import { UAI } from '../data/edicao'
import { dia } from './datas'
import { privado, VALOR_ESCONDIDO } from './privado'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brlFino = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 })
const num = new Intl.NumberFormat('pt-BR')

export const reais = (v: number) => (privado() ? VALOR_ESCONDIDO : brl.format(v))
export const reaisFino = (v: number) => (privado() ? VALOR_ESCONDIDO : brlFino.format(v))
export const numero = (v: number) => num.format(Math.round(v))
export const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`
const umaCasa = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const tokensCurto = (v: number) =>
  v >= 1e9 ? `${umaCasa(v / 1e9)} bi` : v >= 1e6 ? `${umaCasa(v / 1e6)} mi` : v >= 1e3 ? `${umaCasa(v / 1e3)} mil` : `${v}`
export const data = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR')
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export const NOME_TIPO: Record<TipoConta, string> = {
  principal: 'LN (empresa principal)',
  parceiro: 'Parceiro',
  cliente: 'Cliente',
  direto: UAI ? 'Assinante' : 'Usuário final direto',
}

export const NOME_STATUS_CHAMADO: Record<StatusChamado, string> = {
  triagem: 'Aguardando atendimento',
  desenvolvimento: 'Em atendimento',
  aguardando: 'Aguardando solicitante',
  proposta: 'Proposta enviada',
  aprovado: 'Aprovado',
  entregue: 'Resolvido',
  recusado: 'Recusado',
}

// Receita: contratos assinados, já com desconto
export function receitaConta(b: Banco, contaId: string) {
  return b.contratos
    .filter((c) => c.contaId === contaId && c.status === 'assinado')
    .reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0)
}

// O que a conta assina hoje, para mostrar em uma linha
export const assinaturaDe = (b: Banco, contaId: string) => b.contratos.filter((c) => c.contaId === contaId && c.tipo === 'anexo' && c.status === 'assinado').map((c) => planoPorId(c.planoId ?? '')?.nome ?? c.titulo).join(' + ')

export function precoCheioConta(b: Banco, contaId: string) {
  return b.contratos.filter((c) => c.contaId === contaId && c.status === 'assinado').reduce((s, c) => s + c.valorMensal, 0)
}

// O consumo guarda meses, por causa das faturas. Toda conta "em 30 dias" usa só isto, contando hoje.
export const consumo30 = (b: Pick<Banco, 'consumo'>) => { const de = dia(29); return b.consumo.filter((c) => c.data >= de) }
// Os dias de um gráfico de uso: do primeiro registro até hoje, no mínimo 14. Dia parado aparece vazio.
export function diasDoUso(linhas: { data: string }[]) {
  const primeiro = linhas.reduce((m, c) => (c.data < m ? c.data : m), dia(13))
  return Array.from({ length: 30 }, (_, i) => dia(29 - i)).filter((d) => d >= primeiro)
}

// Custo dos últimos 30 dias: IA + WhatsApp + parte da plataforma + impostos sobre o que foi cobrado
export function custoConta(b: Banco, conta: Conta) {
  const consumo = consumo30(b).filter((c) => c.contaId === conta.id)
  const ia = consumo.reduce((s, c) => s + c.custoIA, 0)
  const whats = consumo.reduce((s, c) => s + c.custoWhats, 0)
  const rateio = b.contratos
    .filter((c) => c.contaId === conta.id && c.status === 'assinado' && c.planoId)
    .reduce((s, c) => s + (planoPorId(c.planoId!)?.rateio_plataforma ?? 0), 0)
  const impostos = receitaConta(b, conta.id) * META.imposto_taxas
  return { ia, whats, rateio, impostos, total: ia + whats + rateio + impostos }
}

export function somaConsumo(linhas: Banco['consumo']) {
  return linhas.reduce(
    (s, c) => ({
      respostas: s.respostas + c.respostas,
      entrada: s.entrada + c.tokensEntrada,
      cache: s.cache + c.tokensCache,
      saida: s.saida + c.tokensSaida,
      ia: s.ia + c.custoIA,
      whats: s.whats + c.custoWhats,
    }),
    { respostas: 0, entrada: 0, cache: 0, saida: 0, ia: 0, whats: 0 },
  )
}

export const ETAPAS_OPORTUNIDADE: { id: import('../types').EtapaOportunidade; nome: string; chance: number }[] = [
  { id: 'lead', nome: 'Lead', chance: 0.1 },
  { id: 'qualificacao', nome: 'Qualificação', chance: 0.25 },
  { id: 'proposta', nome: 'Proposta', chance: 0.5 },
  { id: 'negociacao', nome: 'Negociação', chance: 0.75 },
  { id: 'ganha', nome: 'Ganha', chance: 1 },
  { id: 'perdida', nome: 'Perdida', chance: 0 },
]

export const NOME_PRIORIDADE = { baixa: 'Baixa', media: 'Média', alta: 'Alta' } as const

export const mesAno = (comp: string) => {
  const [a, m] = comp.split('-').map(Number)
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

export const COR_EQUIPE_HEX: Record<string, string> = {
  roxo: '#534AB7', azul: '#185FA5', teal: '#0F6E56', verde: '#3B6D11', ambar: '#BA7517', coral: '#D85A30', rosa: '#D4537E', cinza: '#5E5E5E',
}
