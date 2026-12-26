// =====================================================================
// Cliente que pode sair: junta uso caindo, reclamação, atraso e contrato
// acabando. É uma regra simples com o que já está no CRM, sem IA e sem
// custo. Aparece para quem lê a conta e diz só o fato, nunca o valor nem o
// conteúdo: é o mesmo que o resumo da conta já mostra.
// =====================================================================
import type { Banco, Conta } from '../types'
import { EMPRESA_PRINCIPAL } from '../data/base'
import { dia, diasAte } from './datas'
import { emAberto, passouDoPrazo } from './chamados'
import { somaUso } from './operacao'

export interface Risco { nivel: 'alto' | 'atencao'; sinais: string[] }
export const NOME_RISCO = { alto: 'Pode sair', atencao: 'Fique de olho' } as const
export const COR_RISCO = { alto: 'vermelho', atencao: 'ambar' } as const

export function riscoDe(b: Banco, c: Conta): Risco | null {
  if (c.status !== 'ativa' || c.id === EMPRESA_PRINCIPAL || c.desconto >= 1) return null // parceiro não paga mensalidade
  const sinais: { texto: string; peso: number }[] = []
  const sinal = (texto: string | false | undefined, peso: number) => { if (texto) sinais.push({ texto, peso }) }

  const uso = (de: number, ate: number) => somaUso(b, (x) => x.contaId === c.id && x.data > dia(de) && x.data <= dia(ate)).respostas
  const antes = uso(14, 7), agora = uso(7, 0)
  sinal(antes >= 30 && agora <= antes * 0.6 && `usou ${Math.round((1 - agora / antes) * 100)}% menos nesta semana`, 2)
  sinal(b.faturas.some((f) => f.contaId === c.id && f.status === 'vencida') && 'tem fatura vencida', 2)
  sinal(b.agentes.some((a) => a.contaId === c.id && a.status === 'pausado' && a.pausadoPor === 'cliente') && 'pausou o agente', 2)
  sinal(b.incidentes.some((i) => i.contaId === c.id && !i.resolvido) && 'tem falha aberta no agente', 1)
  const chamados = b.chamados.filter((x) => x.contaId === c.id && x.origem === 'externo')
  sinal(chamados.some((x) => x.avaliacao && x.avaliacao <= 2 && x.criadoEm.slice(0, 10) >= dia(60)) && 'deu nota baixa no atendimento', 2)
  sinal(chamados.some((x) => emAberto(x) && passouDoPrazo(x, b.config)) && 'tem chamado fora do prazo', 1)
  const fim = Math.min(...b.contratos.filter((x) => x.contaId === c.id && x.status === 'assinado' && x.fim && !x.renovacaoAutomatica).map((x) => diasAte(x.fim) ?? 999))
  sinal(fim <= 45 && (fim < 0 ? 'está com contrato vencido' : `tem contrato que termina em ${fim} dias`), 1)

  const peso = sinais.reduce((s, x) => s + x.peso, 0)
  return peso >= 2 ? { nivel: peso >= 3 ? 'alto' : 'atencao', sinais: sinais.map((x) => x.texto) } : null
}
