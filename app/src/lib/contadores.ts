// Os números ao lado de cada área, na lateral: quanto espera alguém ali agora. Zero não aparece.
import type { Banco, Membro } from '../types'
import type { AppId } from './acessos'
import { emAberto, passouDoPrazo, pedidosDeAcesso } from './chamados'
import { dia, diasAte } from './datas'
import { atrasado, participa, semAta } from './gestao'
import { atrasada } from './operacao'
import type { Quem } from './regras'
import { equipesDoApp, pode } from './regras'

export interface Contador { n: number; urgente?: boolean }
type Conta = (b: Banco, eu: Membro, q: Quem) => Contador
const n = (quantos: number, urgente = false): Contador => ({ n: quantos, urgente: urgente && quantos > 0 })
const minhasFilas = (q: Quem, app: AppId) => new Set(equipesDoApp(q, app).filter((e) => q.eu.admin || q.eu.equipes.includes(e.id)).map((e) => e.id))
const naFila = (app: AppId): Conta => (b, _, q) => { const f = minhasFilas(q, app), l = b.chamados.filter((c) => emAberto(c) && !!c.equipeId && f.has(c.equipeId)); return n(l.filter((c) => !c.responsavelId).length, l.some((c) => !c.responsavelId && passouDoPrazo(c, b.config))) }

const CONTAS: Partial<Record<`${AppId}/${string}`, Conta>> = {
  'gestao/reunioes': (b, eu) => n(b.reunioes.filter((r) => participa(r, eu.id) && r.donoId === eu.id && semAta(r)).length),
  'gestao/combinados': (b, eu) => { const l = b.combinados.filter((c) => c.donoId === eu.id && c.situacao === 'aberto' && c.prazo && c.prazo <= dia(0)); return n(l.length, l.some(atrasado)) },
  'gestao/iniciativas': (b, eu) => n(b.iniciativas.filter((i) => i.donoId === eu.id && i.situacao === 'validando' && i.provarAte < dia(0)).length),
  'vendas/atividades': (b, eu) => { const l = b.atividades.filter((a) => a.donoId === eu.id && !a.concluida && a.quando <= dia(0)); return n(l.length, l.some((a) => a.quando < dia(0))) },
  'vendas/oportunidades': (b, _, q) => n(b.oportunidades.filter((o) => !o.donoId && !['ganha', 'perdida'].includes(o.etapa) && pode(q, 'oportunidades', 'ler', o)).length),
  'vendas/propostas': (b, _, q) => n(b.propostas.filter((p) => p.status === 'enviada' && (diasAte(p.validade) ?? 99) <= 3 && pode(q, 'propostas', 'ler', p)).length),
  'marketing/leads': (b) => n(b.leadsmkt.filter((l) => l.status === 'novo').length), 'marketing/campanhas': (b) => n(b.campanhas.filter((c) => c.status === 'aprovacao').length),
  'atendimento/fila': naFila('atendimento'),
  'atendimento/problemas': (b, _, q) => { const f = minhasFilas(q, 'atendimento'); return n(b.problemas.filter((p) => p.status !== 'resolvido' && !p.responsavelId && !!p.equipeId && f.has(p.equipeId)).length) },
  'contratos/contratos': (b) => n(b.contratos.filter((c) => c.status === 'enviado').length), 'contratos/lgpd': (b) => { const l = b.lgpd.filter((x) => !['concluida', 'negada'].includes(x.status)); return n(l.length, l.some((x) => (diasAte(x.prazo) ?? 99) <= 5)) },
  'contratos/renovacoes': (b) => n(b.contratos.filter((c) => c.status === 'assinado' && !c.renovacaoAutomatica && c.fim && (diasAte(c.fim) ?? 999) <= 30 && (diasAte(c.fim) ?? -1) >= 0).length, true),
  'financeiro/inadimplencia': (b) => n(b.faturas.filter((f) => f.status === 'vencida').length, true),
  'ia/incidentes': (b) => n(b.incidentes.filter((i) => !i.resolvido).length, true), 'ia/execucoes': (b) => n(b.eventos.filter((e) => e.situacao === 'parado').length, true),
  'ia/auditor': (b) => n(b.avaliacoes.filter((a) => a.situacao === 'nova' && a.sugestao).length), 'ia/implantacoes': (b) => { const l = b.implantacoes.filter((i) => i.etapa !== 'publicado'); return n(l.length, l.some(atrasada)) },
  'acessos/solicitacoes': (b) => n(pedidosDeAcesso(b).length),
}
export const contar = (b: Banco, q: Quem, app: AppId, area: string): Contador | null => { const x = CONTAS[`${app}/${area}`]?.(b, q.eu, q); return x?.n ? x : null }
