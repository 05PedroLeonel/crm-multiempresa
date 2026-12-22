import type { Banco, Conta, StatusChamado, TipoConta } from '../types'
import { META, planoPorId } from '../data/seed'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brlFino = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 })
const num = new Intl.NumberFormat('pt-BR')

export const reais = (v: number) => brl.format(v)
export const reaisFino = (v: number) => brlFino.format(v)
export const numero = (v: number) => num.format(Math.round(v))
export const tokensCurto = (v: number) =>
  v >= 1e9 ? `${(v / 1e9).toFixed(1)} bi` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} mi` : v >= 1e3 ? `${(v / 1e3).toFixed(1)} mil` : `${v}`
export const data = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR')
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export const NOME_TIPO: Record<TipoConta, string> = {
  principal: 'LN (empresa principal)',
  parceiro: 'Parceiro',
  cliente: 'Cliente',
  direto: 'Usuário final direto',
}

export const NOME_STATUS_CHAMADO: Record<StatusChamado, string> = {
  triagem: 'Na fila',
  proposta: 'Proposta enviada',
  aprovado: 'Aprovado',
  desenvolvimento: 'Em andamento',
  entregue: 'Resolvido',
  recusado: 'Recusado',
}

export const FLUXO_CHAMADO: StatusChamado[] = ['triagem', 'proposta', 'aprovado', 'desenvolvimento', 'entregue']
// Projeto sob medida passa por proposta e aprovação. Suporte e ocorrência interna vão direto.
export const fluxoDe = (c: { tipo: string }): StatusChamado[] => (c.tipo === 'sob_medida' ? FLUXO_CHAMADO : ['triagem', 'desenvolvimento', 'entregue'])
// Assumir um pedido simples já coloca em andamento
export const aoAssumir = (c: { tipo: string; status: StatusChamado }): StatusChamado => (c.status === 'triagem' && c.tipo !== 'sob_medida' ? 'desenvolvimento' : c.status)

// Receita: contratos assinados, já com desconto
export function receitaConta(b: Banco, contaId: string) {
  return b.contratos
    .filter((c) => c.contaId === contaId && c.status === 'assinado')
    .reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0)
}

export function precoCheioConta(b: Banco, contaId: string) {
  return b.contratos.filter((c) => c.contaId === contaId && c.status === 'assinado').reduce((s, c) => s + c.valorMensal, 0)
}

// Custo dos últimos 30 dias: IA + WhatsApp + parte da plataforma + impostos sobre o que foi cobrado
export function custoConta(b: Banco, conta: Conta) {
  const consumo = b.consumo.filter((c) => c.contaId === conta.id)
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
