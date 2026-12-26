// Sentinelas: rondas que olham a empresa inteira de tempos em tempos. A conta é do sistema e não gasta nada.
// Só quando aparece coisa nova é que a IA é chamada, para escrever o aviso em poucas linhas.
import type { Banco, PontoRonda, Ronda } from '../types'
import type { AppId } from './acessos'
import { dia } from './datas'
import { data, plural } from './formato'
import { AREAS, LEITOR_TOTAL, NOME_AREA, resumirArea, type AppArea } from './resumos'
import { ativos, cadencia, primeiroNome, saudeDaSemana } from './gestao'
import { EMPRESA_PRINCIPAL } from '../data/base'

export interface InfoSentinela { id: string; nome: string; olha: string; app: AppId; minutos: number }
const OLHA: Record<AppArea, string> = {
  marketing: 'verba do mês, custo por contato e lead sem resposta', vendas: 'cliente que pode sair, lead sem dono e proposta vencendo', contratos: 'assinatura que falta, contrato vencendo e pedido de LGPD',
  ia: 'incidente sem dono, erro parado, limite de gasto e franquia', atendimento: 'pedido fora do prazo e sem responsável', financeiro: 'mês no vermelho e cliente que dá prejuízo', acessos: 'cadastro esperando liberação',
}
export const SENTINELAS: InfoSentinela[] = [
  ...AREAS.map((a): InfoSentinela => ({ id: a, nome: NOME_AREA[a], olha: OLHA[a], app: a, minutos: a === 'atendimento' || a === 'ia' ? 30 : 120 })),
  { id: 'gestao', nome: 'Gestão', olha: 'combinado atrasado, reunião sem ata, 1 a 1 que não acontece e iniciativa sem resultado', app: 'gestao', minutos: 240 },
]
export const sentinelaPorId = (id: string) => SENTINELAS.find((s) => s.id === id)
export const ajuste = (b: Banco, id: string) => b.config.agentes.sentinelas?.[id] ?? { ligada: true, ia: true }

const quantos = (t: string) => Number(t.match(/\d+/)?.[0] ?? 1)

/** O que esta sentinela vê agora. */
export function olhar(b: Banco, id: string): PontoRonda[] {
  if (id !== 'gestao') return resumirArea(b, LEITOR_TOTAL, id as AppArea).atencao.map((a) => ({ chave: a.id, texto: a.texto, detalhe: a.detalhe, ir: a.ir, tom: a.tom, n: quantos(a.texto) }))
  const l: PontoRonda[] = [], ponto = (chave: string, n: number, texto: string, detalhe: string, ir: string, tom: PontoRonda['tom']) => { if (n) l.push({ chave, n, texto, detalhe, ir, tom }) }
  const atr = b.combinados.filter((c) => c.situacao === 'aberto' && c.prazo && c.prazo < dia(0)), donos = [...new Set(atr.map((c) => primeiroNome(b, c.donoId)))]
  ponto('g-combinados', atr.length, `${plural(atr.length, 'combinado passou', 'combinados passaram')} do prazo`, `com ${donos.slice(0, 3).join(', ')}${donos.length > 3 ? ` e mais ${donos.length - 3}` : ''}`, 'gestao/combinados', 'vermelho')
  // Só quantidades e nomes de quem lidera. O assunto de uma conversa a dois nunca aparece aqui
  const lideres = ativos(b).map((m) => ({ m, s: saudeDaSemana(b, m.id) })), semConversa = lideres.flatMap((x) => x.s.pessoas.filter((p) => p.dias1a1 !== null && p.dias1a1 > cadencia(b).umAUmDias * 2))
  ponto('g-1a1', semConversa.length, `${plural(semConversa.length, 'pessoa está', 'pessoas estão')} há mais de ${cadencia(b).umAUmDias * 2} dias sem 1 a 1`, semConversa.map((p) => p.m.nome.split(' ')[0]).slice(0, 4).join(', '), 'gestao/saude', 'ambar')
  const semAta = lideres.reduce((s, x) => s + x.s.semAta, 0)
  ponto('g-ata', semAta, `${plural(semAta, 'reunião aconteceu', 'reuniões aconteceram')} e não ${semAta === 1 ? 'tem' : 'têm'} ata`, 'o que foi combinado pode se perder', 'gestao/reunioes', 'ambar')
  const prova = b.iniciativas.filter((i) => i.situacao === 'validando' && i.provarAte < dia(0))
  ponto('g-iniciativas', prova.length, `${plural(prova.length, 'iniciativa passou', 'iniciativas passaram')} do prazo para provar valor`, prova.map((i) => `${i.titulo} (${data(i.provarAte).slice(0, 5)})`).slice(0, 2).join(', '), 'gestao/iniciativas', 'ambar')
  const so = b.coberturas.filter((c) => c.situacao === 'descoberto')
  ponto('g-cobertura', so.length, `${plural(so.length, 'tarefa depende', 'tarefas dependem')} de uma pessoa só`, so.map((c) => c.oque).slice(0, 2).join(', '), 'gestao/pessoas', 'ambar')
  return l
}

/** Novo é o que não existia na ronda anterior ou aumentou. Diminuir é boa notícia, então não avisa. */
export const novosDe = (agora: PontoRonda[], antes?: Ronda) => agora.filter((p) => { const x = antes?.pontos.find((y) => y.chave === p.chave); return !x || p.n > x.n }).map((p) => p.chave)
export const ultimaRonda = (b: Banco, id: string) => b.rondas.find((r) => r.sentinela === id) // a mais nova fica na frente

const GUARDA = 40 // rondas por sentinela
export function registrarRonda(b: Banco, r: Ronda): Banco {
  let n = 0
  return { ...b, rondas: [r, ...b.rondas.filter((x) => x.sentinela !== r.sentinela || ++n < GUARDA)] }
}
export function rondar(b: Banco, id: string, quando = new Date().toISOString()): Ronda {
  const pontos = olhar(b, id)
  return { id: `rd-${id}-${Date.parse(quando).toString(36)}`, contaId: EMPRESA_PRINCIPAL, sentinela: id, quando, pontos, novos: novosDe(pontos, ultimaRonda(b, id)), custo: 0 }
}
/** Para os exemplos: a ronda de agora e uma anterior, de quando havia menos coisa. */
export function rondasIniciais(b: Banco): Ronda[] {
  const antes = SENTINELAS.map((s, i): Ronda => ({ ...rondar(b, s.id, new Date(Date.now() - (150 + i * 7) * 60_000).toISOString()), novos: [] })).map((r) => ({ ...r, pontos: r.pontos.slice(1) }))
  return [...SENTINELAS.map((s, i) => rondar({ ...b, rondas: antes }, s.id, new Date(Date.now() - (12 + i * 3) * 60_000).toISOString())), ...antes]
}
