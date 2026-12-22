// =====================================================================
// O ciclo de vida de um chamado (cliente) ou ocorrência (interna) e dos
// problemas, num lugar só: prazo, pausa, assumir, passar adiante, resolver.
// Cada função devolve só o que muda; quem grava é a tela, pelo alterar().
//
//   Aguardando atendimento → Em atendimento ⇄ Aguardando solicitante → Resolvido
//   (projeto sob medida: … Em atendimento → Proposta enviada → Aprovado → Resolvido)
// =====================================================================
import type { Banco, Chamado, Configuracoes, Membro, Problema, StatusChamado, StatusProblema } from '../types'
import { dia, novoId } from './datas'
import { ASSUNTO_ACESSO, EQUIPE_N1, EQUIPE_N2, proximoNumero } from './areas'

const HORA = 3600 * 1000
const agoraIso = () => new Date().toISOString()
const instante = (iso: string, h = '09') => new Date(iso.length === 10 ? `${iso}T${h}:00:00` : iso).getTime()

// Pedido de acesso (cadastro novo ou de quem já trabalha na LN): quem atende entrega o acesso ali mesmo
export const pedeAcesso = (c: Pick<Chamado, 'origem' | 'categoria'>) => c.origem === 'interno' && c.categoria === ASSUNTO_ACESSO
export const emAberto = (c: Pick<Chamado, 'status'>) => !['entregue', 'recusado'].includes(c.status)
// Nestas situações a bola está com quem pediu
export const COM_SOLICITANTE: StatusChamado[] = ['aguardando', 'proposta']

export const FLUXO_SOB_MEDIDA: StatusChamado[] = ['triagem', 'desenvolvimento', 'proposta', 'aprovado', 'entregue']
export const COLUNAS_QUADRO: StatusChamado[] = ['triagem', 'desenvolvimento', 'aguardando', 'proposta', 'aprovado', 'entregue', 'recusado']
// Só projeto sob medida tem passo intermediário (proposta e aprovação)
export function proximoPasso(c: Pick<Chamado, 'tipo' | 'status'>): StatusChamado | null {
  if (c.tipo !== 'sob_medida') return null
  return c.status === 'desenvolvimento' ? 'proposta' : c.status === 'proposta' ? 'aprovado' : null
}

// ---------------------------------------------------------------------
// Prazo (SLA). O relógio para enquanto espera o solicitante.
// ---------------------------------------------------------------------
export type SituacaoSla = 'ok' | 'risco' | 'estourado' | 'cumprido' | 'perdido'

export const pausaTotal = (c: Chamado, agora = Date.now()) => (c.pausaMs ?? 0) + (c.status === 'aguardando' && c.pausadoEm ? Math.max(0, agora - instante(c.pausadoEm)) : 0)

export function sla(c: Chamado, cfg: Configuracoes, agora = Date.now()) {
  const regra = cfg.sla[c.prioridade]
  const inicio = instante(c.criadoEm)
  const pausa = pausaTotal(c, agora)
  const limResp = inicio + regra.resposta * HORA
  // Projeto sob medida segue o prazo combinado na proposta, não o prazo de suporte
  const limSol = (c.tipo === 'sob_medida' && c.prazo ? instante(c.prazo, '18') : inicio + regra.solucao * HORA) + pausa
  const resp = c.primeiraRespostaEm ? instante(c.primeiraRespostaEm, '10') : null
  const sol = c.resolvidoEm ? instante(c.resolvidoEm, '17') : null
  const situacao = (limite: number, feito: number | null, total: number): SituacaoSla => {
    if (feito !== null) return feito <= limite ? 'cumprido' : 'perdido'
    if (agora > limite) return 'estourado'
    return limite - agora < total * HORA * 0.25 ? 'risco' : 'ok'
  }
  return {
    resposta: situacao(limResp, resp, regra.resposta),
    solucao: c.status === 'recusado' ? ('cumprido' as SituacaoSla) : situacao(limSol, sol, Math.max(1, (limSol - inicio) / HORA)),
    limResp,
    limSol,
  }
}

export const passouDoPrazo = (c: Chamado, cfg: Configuracoes) => { const s = sla(c, cfg); return s.resposta === 'estourado' || s.solucao === 'estourado' }
export const pertoDoPrazo = (c: Chamado, cfg: Configuracoes) => { const s = sla(c, cfg); return !passouDoPrazo(c, cfg) && (s.resposta === 'risco' || s.solucao === 'risco') }

const curta = (ms: number, comHora = true) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', ...(comHora ? { hour: '2-digit', minute: '2-digit' } : {}) }).replace(',', '')

// O próximo prazo, em palavras e em data (para ordenar)
export function prazoDe(c: Chamado, cfg: Configuracoes): { texto: string; vence?: string } {
  if (!emAberto(c)) return { texto: c.resolvidoEm ? `${c.status === 'recusado' ? 'Recusado' : 'Resolvido'} em ${curta(instante(c.resolvidoEm, '17'), false)}` : '' }
  const s = sla(c, cfg)
  if (c.status === 'aguardando') return { texto: c.pausadoEm ? `Pausado desde ${curta(instante(c.pausadoEm), false)}` : 'Prazo pausado', vence: new Date(s.limSol).toISOString() }
  if (!c.primeiraRespostaEm) return { texto: `Responder até ${curta(s.limResp)}`, vence: new Date(s.limResp).toISOString() }
  return { texto: c.tipo === 'sob_medida' ? `Entregar até ${curta(s.limSol, false)}` : `Resolver até ${curta(s.limSol)}`, vence: new Date(s.limSol).toISOString() }
}

// ---------------------------------------------------------------------
// Mudanças de situação
// ---------------------------------------------------------------------
type Muda = Partial<Chamado>
const comAlguem = (s: StatusChamado): StatusChamado => (s === 'triagem' ? 'desenvolvimento' : s)
const semNinguem = (s: StatusChamado): StatusChamado => (s === 'desenvolvimento' ? 'triagem' : s)

export const assumir = (c: Chamado, eu: Membro): Muda => ({ responsavelId: eu.id, status: comAlguem(c.status) })
export const trocarResponsavel = (c: Chamado, id?: string): Muda => ({ responsavelId: id, status: id ? comAlguem(c.status) : semNinguem(c.status) })

// Passa para outra equipe. A equipe que passou continua acompanhando, sem mexer.
export function passarPara(b: Banco, c: Chamado, equipeId: string): Muda {
  if (equipeId === c.equipeId) return {}
  const ficaCom = b.membros.find((m) => m.id === c.responsavelId)?.equipes.includes(equipeId)
  return {
    equipeId,
    ...(ficaCom ? {} : { responsavelId: undefined, status: semNinguem(c.status) }),
    nivel: equipeId === EQUIPE_N2 ? 2 : equipeId === EQUIPE_N1 ? 1 : c.nivel,
    passouPor: [...new Set([...(c.passouPor ?? []), ...(c.equipeId ? [c.equipeId] : [])])].filter((e) => e !== equipeId),
  }
}

export const aguardarSolicitante = (c: Chamado): Muda => ({ status: 'aguardando', pausadoEm: agoraIso(), primeiraRespostaEm: c.primeiraRespostaEm ?? agoraIso() })
const fimDaPausa = (c: Chamado): Muda => (c.status === 'aguardando' ? { pausadoEm: undefined, pausaMs: pausaTotal(c) } : {})
export const retomar = (c: Chamado): Muda => ({ status: c.responsavelId ? 'desenvolvimento' : 'triagem', ...fimDaPausa(c) })
export const resolver = (c: Chamado): Muda => ({ status: 'entregue', resolvidoEm: agoraIso(), primeiraRespostaEm: c.primeiraRespostaEm ?? agoraIso(), ...fimDaPausa(c) })
export const recusar = (c: Chamado): Muda => ({ status: 'recusado', resolvidoEm: agoraIso(), ...fimDaPausa(c) })

export const mudarChamado = (b: Banco, id: string, m: Muda): Banco => ({ ...b, chamados: b.chamados.map((x) => (x.id === id ? { ...x, ...m } : x)) })

// Quem pediu escreveu: a mensagem entra na conversa e o prazo volta a correr
export function responderComoSolicitante(b: Banco, c: Chamado, quem: Membro, texto: string): Banco {
  const nb = { ...b, mensagens: [...b.mensagens, { id: novoId('ms'), chamadoId: c.id, autor: quem.nome, tipo: 'cliente' as const, texto, quando: agoraIso() }] }
  return c.status === 'aguardando' ? mudarChamado(nb, c.id, retomar(c)) : nb
}

// A última palavra foi de quem pediu?
export function solicitanteRespondeu(b: Banco, c: Chamado) {
  const ultima = b.mensagens.filter((m) => m.chamadoId === c.id && m.tipo !== 'nota').sort((x, y) => x.quando.localeCompare(y.quando)).pop()
  return !!ultima && ultima.tipo === 'cliente' && !!c.primeiraRespostaEm
}

type NovoChamado = Pick<Chamado, 'contaId' | 'titulo' | 'descricao' | 'tipo' | 'origem' | 'canal' | 'categoria' | 'prioridade' | 'equipeId'> & Partial<Chamado>
export function novoChamado(b: Banco, d: NovoChamado): Chamado {
  return {
    ...d, id: novoId('ch'), numero: proximoNumero(b, d.origem === 'interno' ? 'OC' : 'CH'), nivel: d.equipeId === EQUIPE_N2 ? 2 : 1,
    status: d.responsavelId ? 'desenvolvimento' : 'triagem', criadoEm: agoraIso(), prazo: dia(-Math.ceil(b.config.sla[d.prioridade].solucao / 24)),
  }
}

// Pedidos de acesso em aberto: a ocorrência e quem vai receber. Entra também o cadastro novo que
// chegou sem nenhuma equipe para receber (ninguém com o assunto "Acesso a sistema" na fila).
export function pedidosDeAcesso(b: Banco): { membro: Membro; chamado?: Chamado }[] {
  const comOcorrencia = b.chamados.filter((c) => emAberto(c) && pedeAcesso(c))
    .sort((x, y) => x.criadoEm.localeCompare(y.criadoEm))
    .flatMap((chamado) => { const membro = b.membros.find((m) => m.id === (chamado.membroId ?? chamado.solicitanteId)); return membro ? [{ membro, chamado }] : [] })
  const soltos = b.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente' && !comOcorrencia.some((x) => x.membro.id === m.id))
  return [...comOcorrencia, ...soltos.map((membro) => ({ membro }))]
}

// ---------------------------------------------------------------------
// Problemas: várias ocorrências com a mesma causa
// ---------------------------------------------------------------------
export const NOME_STATUS_PROBLEMA: Record<StatusProblema, string> = { identificado: 'Identificado', aguardando: 'Aguardando solução', assistida: 'Operação assistida', resolvido: 'Resolvido' }
export const COR_STATUS_PROBLEMA = { identificado: 'ambar', aguardando: 'roxo', assistida: 'azul', resolvido: 'verde' } as const
export const EXPLICA_PROBLEMA: Record<StatusProblema, string> = {
  identificado: 'Já sabemos que existe, falta achar a causa',
  aguardando: 'Causa conhecida, a correção está sendo feita',
  assistida: 'Correção no ar, em observação para ver se não volta',
  resolvido: 'Encerrado. As ocorrências ligadas foram resolvidas junto',
}
// O nome do botão que leva à próxima situação
export const ACAO_PROBLEMA: Record<StatusProblema, string> = { identificado: 'Achei a causa', aguardando: 'Correção no ar', assistida: 'Resolver', resolvido: '' }
const FLUXO_PROBLEMA: StatusProblema[] = ['identificado', 'aguardando', 'assistida', 'resolvido']
export const proximoDoProblema = (p: Pick<Problema, 'status'>): StatusProblema | null => FLUXO_PROBLEMA[FLUXO_PROBLEMA.indexOf(p.status) + 1] ?? null
export const ligadosA = (b: Banco, problemaId: string) => b.chamados.filter((c) => c.problemaId === problemaId)

// Passa o problema para outra equipe. A que passou continua acompanhando.
export function passarProblema(b: Banco, p: Problema, equipeId: string): Partial<Problema> {
  const ficaCom = b.membros.find((m) => m.id === p.responsavelId)?.equipes.includes(equipeId)
  return { equipeId, responsavelId: ficaCom ? p.responsavelId : undefined, passouPor: [...new Set([...(p.passouPor ?? []), p.equipeId])].filter((e) => e !== equipeId) }
}

export const mudarProblema = (b: Banco, id: string, m: Partial<Problema>): Banco => ({ ...b, problemas: b.problemas.map((x) => (x.id === id ? { ...x, ...m } : x)) })

// Muda a situação. Ao resolver, resolve junto as ocorrências ligadas e avisa quem pediu.
export function andarProblema(b: Banco, p: Problema, status: StatusProblema): Banco {
  let nb = mudarProblema(b, p.id, { status, resolvidoEm: status === 'resolvido' ? agoraIso() : undefined })
  if (status !== 'resolvido') return nb
  for (const c of ligadosA(b, p.id).filter(emAberto)) {
    nb = mudarChamado(nb, c.id, resolver(c))
    nb = { ...nb, mensagens: [...nb.mensagens, { id: novoId('ms'), chamadoId: c.id, autor: 'Aviso automático', tipo: 'resposta', texto: `Corrigimos a causa: ${p.titulo}. Se ainda acontecer, é só abrir de novo.`, quando: agoraIso() }] }
  }
  return nb
}
