// Gestão e liderança: quem vê cada reunião, a pauta que já chega pronta, a ata, os combinados e a saúde da semana.
// Tudo é conta feita com o que está no CRM, sem IA. A IA entra só para arrumar anotações, e uma pessoa confere.
import type { Banco, Cobertura, Combinado, Iniciativa, ItemPauta, Membro, PlanoPessoa, Reuniao, TipoReuniao } from '../types'
import { dia, diasAte, isoLocal, novoId } from './datas'
import { consumo30, data, plural } from './formato'
import { emAberto, passouDoPrazo } from './chamados'
import { nivelQ, type Quem } from './quem'
import { riscoDe } from './risco'

export const TIPO_REUNIAO: Record<TipoReuniao, { nome: string; cor: 'roxo' | 'verde' | 'azul' | 'coral' | 'teal' | 'cinza'; para: string }> = {
  um_a_um: { nome: '1 a 1', cor: 'roxo', para: 'O dia a dia da pessoa: o que trava, o que ela precisa e o que ficou combinado. Só os dois veem.' },
  carreira: { nome: 'Carreira', cor: 'verde', para: 'O futuro da pessoa: o que quer aprender e para onde vai. Separada do 1 a 1, porque o urgente sempre engole este assunto. Só os dois veem.' },
  equipe: { nome: 'Equipe', cor: 'azul', para: 'O que a equipe inteira precisa saber ou decidir junto.' },
  diretoria: { nome: 'Diretoria', cor: 'coral', para: 'Números de todas as áreas e o que espera uma decisão.' },
  cliente: { nome: 'Cliente', cor: 'teal', para: 'Como está o cliente, o que prometemos e o próximo passo.' },
  geral: { nome: 'Geral', cor: 'cinza', para: 'Qualquer outro assunto.' },
}
export const PRIVADAS: TipoReuniao[] = ['um_a_um', 'carreira']
export const CADENCIA = { umAUmDias: 15, carreiraDias: 45 }
export const cadencia = (b: Banco) => ({ ...CADENCIA, ...b.config.gestao })

const nome = (b: Banco, id?: string) => b.membros.find((m) => m.id === id)?.nome ?? 'Alguém que saiu'
export const primeiroNome = (b: Banco, id?: string) => nome(b, id).split(' ')[0]
export const agoraLocal = (d = new Date()) => `${isoLocal(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
export const ativos = (b: Banco) => b.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')

// ---------------------------------------------------------------------
// Quem lidera e quem vê
// ---------------------------------------------------------------------
export const lidera = (b: Banco, eu: string, pessoa: string) => eu !== pessoa && !!b.membros.find((m) => m.id === pessoa)?.equipes.some((e) => b.equipes.find((x) => x.id === e)?.liderId === eu)
export const lideradosDe = (b: Banco, eu: string) => ativos(b).filter((m) => lidera(b, eu, m.id))
export const lideresDe = (b: Banco, pessoa: string) => ativos(b).filter((m) => lidera(b, m.id, pessoa))
export const participa = (r: Reuniao, id: string) => r.donoId === id || r.pessoas.includes(id)

/** Conversa a dois é só dos dois: nem nível alto nem administrador abre pela tela. */
export function veReuniao(q: Quem, r: Reuniao): boolean {
  if (participa(r, q.eu.id)) return true
  if (PRIVADAS.includes(r.tipo)) return false
  const n = nivelQ(q, 'reunioes', 'ler')
  return n === 3 || (n === 2 && (!!r.equipeId && q.eu.equipes.includes(r.equipeId) || q.colegas.has(r.donoId)))
}
export function veCombinado(q: Quem, c: Combinado): boolean {
  if (c.donoId === q.eu.id || c.criadoPorId === q.eu.id) return true
  const r = c.reuniaoId && q.b.reunioes.find((x) => x.id === c.reuniaoId)
  if (r) return veReuniao(q, r)
  if (c.reuniaoId) return false // a reunião existe e ela não vê
  const n = nivelQ(q, 'reunioes', 'ler')
  return n === 3 || (n === 2 && q.colegas.has(c.donoId))
}
export const vePlano = (q: Quem, p: PlanoPessoa) => p.pessoaId === q.eu.id || p.liderId === q.eu.id || lidera(q.b, q.eu.id, p.pessoaId) || nivelQ(q, 'pessoas', 'ler') === 3
/** As anotações são o rascunho de quem conduz: saem para todo o resto. */
export const semAnotacoes = (r: Reuniao, eu: string): Reuniao => (r.donoId === eu || !r.anotacoes ? r : { ...r, anotacoes: undefined })

// ---------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------
export function proximaData(quando: string, repete: NonNullable<Reuniao['repete']>): string {
  const d = new Date(`${quando}:00`), dias = { semanal: 7, quinzenal: 14, mensal: 28 }[repete]
  do d.setDate(d.getDate() + dias); while (agoraLocal(d) <= agoraLocal())
  return agoraLocal(d)
}
export const fimDe = (r: Reuniao) => { const d = new Date(`${r.quando}:00`); d.setMinutes(d.getMinutes() + r.duracaoMin); return agoraLocal(d) }
export const semAta = (r: Reuniao, agora = agoraLocal()) => r.situacao === 'marcada' && fimDe(r) < agora
export const atrasado = (c: Combinado) => c.situacao === 'aberto' && !!c.prazo && c.prazo < dia(0)
export const quandoFala = (r: Pick<Reuniao, 'quando'>) => { const n = diasAte(r.quando.slice(0, 10)) ?? 0, h = r.quando.slice(11); return `${n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : new Date(`${r.quando}:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')}, ${h}` }

// ---------------------------------------------------------------------
// Pauta pronta: o que o CRM já sabe sobre a pessoa, a equipe ou o cliente, desde a última conversa
// ---------------------------------------------------------------------
export interface FatoPauta { texto: string; ir?: string; tom?: 'bom' | 'ruim' }
export interface BlocoPauta { titulo: string; dica?: string; fatos: FatoPauta[] }

export const anterior = (b: Banco, r: Reuniao) => b.reunioes.filter((x) => x.id !== r.id && x.situacao === 'feita' && x.tipo === r.tipo && x.quando < r.quando && (r.clienteId ? x.clienteId === r.clienteId : x.donoId === r.donoId && x.pessoas.length === r.pessoas.length && r.pessoas.every((p) => x.pessoas.includes(p)))).sort((x, y) => y.quando.localeCompare(x.quando))[0]

function combinadosDa(b: Banco, r: Reuniao, desde?: string): BlocoPauta {
  const gente = new Set([r.donoId, ...r.pessoas])
  // Os que nasceram nesta série de conversas ou são dos dois. Em reunião maior, só os da própria série
  const daSerie = (c: Combinado) => { const x = b.reunioes.find((y) => y.id === c.reuniaoId); return !!x && x.tipo === r.tipo && (r.clienteId ? x.clienteId === r.clienteId : x.donoId === r.donoId && r.pessoas.every((p) => x.pessoas.includes(p))) }
  const l = b.combinados.filter((c) => (daSerie(c) || (!!r.clienteId && c.clienteId === r.clienteId) || (PRIVADAS.includes(r.tipo) && !c.reuniaoId && gente.has(c.donoId) && gente.has(c.criadoPorId))) && (c.situacao === 'aberto' || (c.situacao === 'feito' && (!desde || (c.feitoEm ?? '') >= desde))))
  return { titulo: 'O que ficou combinado', fatos: l.sort((x, y) => Number(x.situacao === 'feito') - Number(y.situacao === 'feito') || (x.prazo ?? '9').localeCompare(y.prazo ?? '9')).map((c) => ({ texto: `${primeiroNome(b, c.donoId)}: ${c.texto}${c.situacao === 'feito' ? ' (feito)' : atrasado(c) ? ` (era para ${data(c.prazo!).slice(0, 5)})` : c.prazo ? ` (até ${data(c.prazo).slice(0, 5)})` : ''}`, tom: c.situacao === 'feito' ? 'bom' : atrasado(c) ? 'ruim' : undefined })) }
}

/** O trabalho de uma pessoa desde uma data: o que ela fez de bom e o que está parado com ela. */
export function trabalhoDe(b: Banco, id: string, desde: string): { bons: FatoPauta[]; parados: FatoPauta[] } {
  const bons: FatoPauta[] = [], parados: FatoPauta[] = [], mais = (l: FatoPauta[], n: number, um: string, varios: string, ir?: string, tom?: FatoPauta['tom']) => { if (n) l.push({ texto: plural(n, um, varios), ir, tom }) }
  const ch = b.chamados.filter((c) => c.responsavelId === id), notas = ch.filter((c) => c.avaliacao && c.criadoEm.slice(0, 10) >= desde), ops = b.oportunidades.filter((o) => o.donoId === id)
  mais(bons, ch.filter((c) => c.status === 'entregue' && c.criadoEm.slice(0, 10) >= desde).length, 'pedido resolvido', 'pedidos resolvidos', undefined, 'bom')
  if (notas.length) { const m = notas.reduce((s, c) => s + (c.avaliacao ?? 0), 0) / notas.length; (m >= 4 ? bons : parados).push({ texto: `Nota ${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de quem ela atendeu (${plural(notas.length, 'avaliação', 'avaliações')})`, tom: m >= 4 ? 'bom' : 'ruim' }) }
  mais(bons, ops.filter((o) => o.etapa === 'ganha' && o.criadaEm >= desde).length, 'negócio fechado', 'negócios fechados', undefined, 'bom')
  mais(bons, b.atividades.filter((a) => a.donoId === id && a.concluida && a.quando >= desde).length, 'atividade feita', 'atividades feitas', undefined, 'bom')
  mais(parados, ch.filter((c) => emAberto(c) && passouDoPrazo(c, b.config)).length, 'pedido fora do prazo', 'pedidos fora do prazo', 'atendimento/fila', 'ruim')
  mais(parados, b.atividades.filter((a) => a.donoId === id && !a.concluida && a.quando < dia(0)).length, 'atividade atrasada', 'atividades atrasadas', 'vendas/atividades', 'ruim')
  mais(parados, ops.filter((o) => !['ganha', 'perdida'].includes(o.etapa) && o.criadaEm < dia(30)).length, 'negócio aberto há mais de um mês', 'negócios abertos há mais de um mês', 'vendas/oportunidades')
  mais(parados, b.implantacoes.filter((i) => i.responsavelId === id && i.etapa !== 'publicado' && i.prazo < dia(0)).length, 'implantação atrasada', 'implantações atrasadas', 'ia/implantacoes', 'ruim')
  mais(parados, b.incidentes.filter((i) => i.responsavelId === id && !i.resolvido).length, 'incidente aberto', 'incidentes abertos', 'ia/incidentes')
  return { bons, parados }
}
/** Quanto está na mão de cada pessoa agora. Serve para comparar, não para cobrar. */
export const cargaDe = (b: Banco, id: string) => b.chamados.filter((c) => c.responsavelId === id && emAberto(c)).length + b.oportunidades.filter((o) => o.donoId === id && !['ganha', 'perdida'].includes(o.etapa)).length + b.combinados.filter((c) => c.donoId === id && c.situacao === 'aberto').length + b.implantacoes.filter((i) => i.responsavelId === id && i.etapa !== 'publicado').length + b.incidentes.filter((i) => i.responsavelId === id && !i.resolvido).length

export function pautaPronta(b: Banco, r: Reuniao, areas: { nome: string; frase: string; atencao: { texto: string; ir: string; tom: string }[] }[] = []): BlocoPauta[] {
  const ultima = anterior(b, r), desde = ultima?.quando.slice(0, 10) ?? dia(r.tipo === 'carreira' ? 60 : 30), com = combinadosDa(b, r, desde), blocos: BlocoPauta[] = []
  if (PRIVADAS.includes(r.tipo) && r.pessoas.length === 1) {
    const p = r.pessoas[0], t = trabalhoDe(b, p, desde), planos = b.desenvolvimento.filter((x) => x.pessoaId === p && x.situacao === 'andando')
    if (r.tipo === 'um_a_um') blocos.push(com, { titulo: 'Para reconhecer', dica: 'Comece pelo que deu certo, com exemplo.', fatos: t.bons }, { titulo: 'O que está parado', dica: 'Pergunte o que trava antes de cobrar.', fatos: t.parados })
    else blocos.push({ titulo: 'Plano de desenvolvimento', fatos: planos.flatMap((x) => [{ texto: `${x.objetivo}, até ${data(x.ate).slice(0, 5)}: ${x.passos.filter((s) => s.feito).length} de ${plural(x.passos.length, 'passo', 'passos')}`, ir: 'gestao/pessoas' }, ...x.passos.filter((s) => !s.feito).slice(0, 2).map((s) => ({ texto: `Próximo passo: ${s.texto}` }))]) }, com, { titulo: 'O que ela já mostrou', dica: 'Use como exemplo do que ela faz bem.', fatos: t.bons })
    const cob = b.coberturas.filter((c) => c.principalId === p && c.situacao === 'descoberto')
    if (cob.length && r.tipo === 'carreira') blocos.push({ titulo: 'Só ela sabe fazer', dica: 'Boa hora para ensinar alguém.', fatos: cob.map((c) => ({ texto: c.oque, ir: 'gestao/pessoas' })) })
  } else if (r.tipo === 'cliente' && r.clienteId) {
    const c = b.contas.find((x) => x.id === r.clienteId), abertos = b.chamados.filter((x) => x.contaId === r.clienteId && emAberto(x)), risco = c && riscoDe(b, c), vence = b.contratos.filter((x) => x.contaId === r.clienteId && x.status === 'assinado' && x.fim && (diasAte(x.fim) ?? 999) <= 90 && (diasAte(x.fim) ?? -1) >= 0)
    const consumo = consumo30(b).filter((x) => x.contaId === r.clienteId), conversas = consumo.reduce((s, x) => s + x.conversas, 0), resolvidas = consumo.reduce((s, x) => s + x.resolvidas, 0)
    blocos.push(com, { titulo: 'O que entregamos', fatos: [...(conversas ? [{ texto: `${plural(conversas, 'conversa', 'conversas')} em 30 dias, ${Math.round((resolvidas / conversas) * 100)}% resolvidas pelo agente`, tom: 'bom' as const }] : []), ...b.implantacoes.filter((i) => i.contaId === r.clienteId && i.etapa !== 'publicado').map((i) => ({ texto: `Implantação andando: ${i.titulo}, prazo ${data(i.prazo).slice(0, 5)}`, ir: `ia/implantacoes/${i.id}` }))] },
      { titulo: 'O que pede cuidado', fatos: [...(risco ? risco.sinais.map((m) => ({ texto: m, tom: 'ruim' as const })) : []), ...abertos.slice(0, 5).map((x) => ({ texto: `Pedido aberto: ${x.titulo}`, ir: `atendimento/fila/${x.id}`, tom: passouDoPrazo(x, b.config) ? 'ruim' as const : undefined })), ...vence.map((x) => ({ texto: `Contrato vence em ${data(x.fim!)}${x.renovacaoAutomatica ? ', renova sozinho' : ''}`, ir: 'contratos/renovacoes' }))] })
  } else {
    blocos.push(com, ...areas.filter((a) => a.atencao.length).map((a) => ({ titulo: a.nome, dica: a.frase, fatos: a.atencao.slice(0, 4).map((x) => ({ texto: x.texto, ir: x.ir, tom: x.tom === 'vermelho' ? 'ruim' as const : undefined })) })))
    const inic = b.iniciativas.filter((i) => i.situacao === 'validando')
    if (r.tipo !== 'geral' && inic.length) blocos.push({ titulo: 'Iniciativas em teste', fatos: inic.map((i) => ({ texto: `${i.titulo}: ${i.agora ? `${i.agora}, alvo ${i.alvo}` : `alvo ${i.alvo}`}. Provar até ${data(i.provarAte).slice(0, 5)}`, ir: 'gestao/iniciativas', tom: i.provarAte < dia(0) ? 'ruim' as const : undefined })) })
  }
  return blocos.filter((x) => x.fatos.length)
}

/** Primeiro o que a pessoa trouxe, depois o líder, que leva no máximo três assuntos. */
export const MAXIMO_LIDER = 3
export const daPauta = (r: Reuniao) => ({ pessoa: r.pauta.filter((p) => p.quem !== r.donoId), lider: r.pauta.filter((p) => p.quem === r.donoId) })
export const novoItem = (texto: string, quem: string): ItemPauta => ({ id: novoId('pt'), texto: texto.trim().slice(0, 200), quem })

// ---------------------------------------------------------------------
// Fechar a ata: fatos, decisões e quem vai fazer o quê. Se a reunião se repete, a próxima já fica marcada.
// ---------------------------------------------------------------------
export interface DadosAta { id: string; fatos: string[]; decisoes: string[]; combinados: { texto: string; donoId: string; prazo?: string }[]; anotacoes?: string }
const limpos = (l: unknown, max: number): string[] => (Array.isArray(l) ? l : []).filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 400)).filter(Boolean).slice(0, max)

export function fecharAta(b: Banco, d: DadosAta, eu: Membro): Banco {
  const r = b.reunioes.find((x) => x.id === d.id)
  if (!r || r.situacao !== 'marcada') return b
  const gente = new Set(ativos(b).map((m) => m.id)), agora = new Date().toISOString()
  const novos = (Array.isArray(d.combinados) ? d.combinados : []).filter((c) => c?.texto?.trim() && gente.has(c.donoId)).slice(0, 30).map((c): Combinado => ({ id: novoId('cb'), contaId: r.contaId, texto: c.texto.trim().slice(0, 300), donoId: c.donoId, prazo: /^\d{4}-\d{2}-\d{2}$/.test(c.prazo ?? '') ? c.prazo : undefined, situacao: 'aberto', origem: 'pessoa', reuniaoId: r.id, clienteId: r.clienteId, criadoPorId: eu.id, criadoEm: agora }))
  const feita: Reuniao = { ...r, situacao: 'feita', fatos: limpos(d.fatos, 30), decisoes: limpos(d.decisoes, 30), anotacoes: typeof d.anotacoes === 'string' ? d.anotacoes.slice(0, 12_000) || undefined : r.anotacoes, fechadaEm: agora }
  const outra = r.repete ? { ...r, id: novoId('re'), quando: proximaData(r.quando, r.repete), pauta: r.pauta.filter((p) => !p.visto), fatos: [], decisoes: [], anotacoes: undefined, fechadaEm: undefined } as Reuniao : null
  return { ...b, reunioes: [...b.reunioes.map((x) => (x.id === r.id ? feita : x)), ...(outra ? [outra] : [])], combinados: [...novos, ...b.combinados] }
}

// ---------------------------------------------------------------------
// Saúde da semana: avisa antes de virar problema. Só conta, sem opinião.
// ---------------------------------------------------------------------
export interface PessoaSaude { m: Membro; ultima1a1?: string; dias1a1: number | null; ultimaCarreira?: string; diasCarreira: number | null; carga: number; atrasados: number; plano?: PlanoPessoa }
export interface AlertaSaude { texto: string; detalhe: string; ir: string; tom: 'vermelho' | 'ambar' }
export interface Saude { pessoas: PessoaSaude[]; alertas: AlertaSaude[]; horas: number; horasPassada: number; cumpridos: number | null; semAta: number }

const segunda = (semanas = 0) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + semanas * 7); return isoLocal(d) }
const horasNa = (b: Banco, eu: string, de: string, ate: string) => b.reunioes.filter((r) => r.situacao !== 'cancelada' && participa(r, eu) && r.quando.slice(0, 10) >= de && r.quando.slice(0, 10) < ate).reduce((s, r) => s + r.duracaoMin, 0) / 60

export function saudeDaSemana(b: Banco, eu: string): Saude {
  const cad = cadencia(b), agora = agoraLocal(), alertas: AlertaSaude[] = []
  const pessoas = lideradosDe(b, eu).map((m): PessoaSaude => {
    const feitas = (t: TipoReuniao) => b.reunioes.filter((r) => r.tipo === t && r.situacao === 'feita' && r.donoId === eu && r.pessoas.includes(m.id)).map((r) => r.quando).sort().at(-1)
    const u = feitas('um_a_um'), c = feitas('carreira'), ha = (q?: string) => (q ? -(diasAte(q.slice(0, 10)) ?? 0) : null)
    return { m, ultima1a1: u, dias1a1: ha(u), ultimaCarreira: c, diasCarreira: ha(c), carga: cargaDe(b, m.id), atrasados: b.combinados.filter((x) => x.donoId === m.id && atrasado(x)).length, plano: b.desenvolvimento.find((p) => p.pessoaId === m.id && p.situacao === 'andando') }
  })
  const marcada = (p: string, t: TipoReuniao) => b.reunioes.some((r) => r.tipo === t && r.situacao === 'marcada' && r.quando >= agora && r.donoId === eu && r.pessoas.includes(p))
  for (const p of pessoas) {
    if ((p.dias1a1 === null || p.dias1a1 > cad.umAUmDias) && !marcada(p.m.id, 'um_a_um')) alertas.push({ texto: `Marque um 1 a 1 com ${p.m.nome.split(' ')[0]}`, detalhe: p.dias1a1 === null ? 'vocês ainda não conversaram a dois' : `a última conversa foi há ${plural(p.dias1a1, 'dia', 'dias')}`, ir: 'gestao/reunioes', tom: p.dias1a1 !== null && p.dias1a1 > cad.umAUmDias * 2 ? 'vermelho' : 'ambar' })
    if (p.diasCarreira !== null && p.diasCarreira > cad.carreiraDias && !marcada(p.m.id, 'carreira')) alertas.push({ texto: `Conversa de carreira com ${p.m.nome.split(' ')[0]} está atrasada`, detalhe: `a última foi há ${p.diasCarreira} dias`, ir: 'gestao/reunioes', tom: 'ambar' })
  }
  const media = pessoas.length > 1 ? pessoas.reduce((s, p) => s + p.carga, 0) / pessoas.length : 0
  for (const p of pessoas) if (media >= 3 && p.carga >= media * 1.8) alertas.push({ texto: `${p.m.nome.split(' ')[0]} está com muita coisa na mão`, detalhe: `${p.carga} assuntos abertos, e a média da equipe é ${Math.round(media)}`, ir: 'gestao/pessoas', tom: 'ambar' })
  const meus = new Set([eu, ...pessoas.map((p) => p.m.id)])
  const semReserva = b.coberturas.filter((c) => meus.has(c.principalId) && c.situacao === 'descoberto')
  if (semReserva.length) alertas.push({ texto: `${plural(semReserva.length, 'tarefa importante depende', 'tarefas importantes dependem')} de uma pessoa só`, detalhe: semReserva.map((c) => c.oque).slice(0, 2).join(', '), ir: 'gestao/pessoas', tom: 'ambar' })
  const provar = b.iniciativas.filter((i) => i.donoId === eu && i.situacao === 'validando' && i.provarAte < dia(0))
  if (provar.length) alertas.push({ texto: `${plural(provar.length, 'iniciativa passou', 'iniciativas passaram')} do prazo para provar valor`, detalhe: provar.map((i) => i.titulo).slice(0, 2).join(', '), ir: 'gestao/iniciativas', tom: 'vermelho' })
  const pend = b.reunioes.filter((r) => r.donoId === eu && semAta(r, agora)).length
  if (pend) alertas.push({ texto: `${plural(pend, 'reunião já aconteceu', 'reuniões já aconteceram')} e não ${pend === 1 ? 'tem' : 'têm'} ata`, detalhe: 'sem ata, o que foi combinado se perde', ir: 'gestao/reunioes', tom: 'ambar' })
  const horas = horasNa(b, eu, segunda(), segunda(1)), horasPassada = horasNa(b, eu, segunda(-1), segunda())
  if (horas > 20) alertas.push({ texto: `Sua semana tem ${Math.round(horas)} horas de reunião`, detalhe: 'mais da metade do tempo. Veja qual dá para juntar ou recusar', ir: 'gestao/reunioes', tom: 'ambar' })
  // Dos combinados com prazo nos últimos 30 dias, quantos saíram a tempo
  const base = b.combinados.filter((c) => meus.has(c.donoId) && c.prazo && c.prazo >= dia(30) && c.prazo < dia(0) && c.situacao !== 'cancelado'), emDia = base.filter((c) => c.situacao === 'feito' && (c.feitoEm ?? '').slice(0, 10) <= c.prazo!)
  return { pessoas, alertas: alertas.sort((x, y) => Number(y.tom === 'vermelho') - Number(x.tom === 'vermelho')), horas, horasPassada, cumpridos: base.length ? Math.round((emDia.length / base.length) * 100) : null, semAta: pend }
}

// ---------------------------------------------------------------------
// O guarda destas tabelas (chamado por regras.ts). Devolve o motivo de não poder, ou null.
// ---------------------------------------------------------------------
const iguais = (a: unknown, d: unknown) => JSON.stringify(a) === JSON.stringify(d)
const mudou = <T extends object>(a: T, d: T) => (Object.keys({ ...a, ...d }) as (keyof T)[]).filter((k) => !iguais(a[k], d[k]))

export function conferirReuniao(q: Quem, a?: Reuniao, d?: Reuniao): string | null {
  const n = nivelQ(q, 'reunioes', a ? 'editar' : 'criar'), eu = q.eu.id
  if (!d) return 'Reunião não é apagada, só cancelada.'
  if (!d.titulo.trim() || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.quando) || !(d.duracaoMin >= 5 && d.duracaoMin <= 480)) return 'Confira o título, o dia e a duração.'
  if (PRIVADAS.includes(d.tipo) && d.pessoas.length !== 1) return 'Conversa a dois é com uma pessoa só.'
  if (d.pessoas.includes(d.donoId) || new Set(d.pessoas).size !== d.pessoas.length || d.pessoas.some((p) => !q.b.membros.some((m) => m.id === p && m.tipo === 'interno'))) return 'Confira quem participa.'
  if (d.pauta.some((p) => p.quem !== eu && !a?.pauta.some((x) => x.id === p.id && x.quem === p.quem))) return 'Ninguém põe assunto na pauta em nome de outra pessoa.'
  if (!a) return n === 0 ? 'Você não pode marcar reunião.' : d.donoId !== eu && n < 3 ? 'Você marca as reuniões que você conduz.' : d.situacao !== 'marcada' ? 'Reunião nova começa marcada.' : null
  if (a.situacao === 'feita') return 'A ata já foi fechada. Se faltou algo, crie um combinado.'
  const campos = mudou(a, d)
  if (a.donoId === eu) return campos.includes('contaId') || campos.includes('fechadaEm') ? 'Isso é escrito pelo sistema.' : null
  // Quem participa só mexe nos próprios assuntos da pauta
  if (a.pessoas.includes(eu) && campos.length === 1 && campos[0] === 'pauta') {
    const outros = (l: ItemPauta[]) => l.filter((p) => p.quem !== eu)
    return iguais(outros(a.pauta), outros(d.pauta)) ? null : 'Você só muda os assuntos que você pôs.'
  }
  return n === 3 && !PRIVADAS.includes(a.tipo) && !campos.includes('anotacoes') ? null : 'Quem muda a reunião é quem conduz.'
}
export function conferirCombinado(q: Quem, a?: Combinado, d?: Combinado): string | null {
  if (!d) return 'Combinado não é apagado, só cancelado.'
  if (!d.texto.trim() || (d.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(d.prazo))) return 'Confira o texto e o prazo.'
  const eu = q.eu.id, dono = q.b.membros.find((m) => m.id === d.donoId)
  if (!dono || dono.tipo !== 'interno') return 'Escolha alguém da equipe.'
  if (!a) {
    const n = nivelQ(q, 'reunioes', 'criar'), r = d.reuniaoId && q.b.reunioes.find((x) => x.id === d.reuniaoId)
    if (n === 0 || d.criadoPorId !== eu || d.situacao !== 'aberto') return 'Você não pode criar combinado.'
    if (d.reuniaoId) return r && r.donoId === eu ? null : 'Quem anota o que foi combinado é quem conduziu a reunião.'
    return d.donoId === eu || n === 3 || lidera(q.b, eu, d.donoId) || (n === 2 && q.colegas.has(d.donoId)) ? null : 'Combine com a pessoa numa conversa. Por aqui você cria para você ou para quem você lidera.'
  }
  const campos = mudou(a, d)
  if (campos.some((c) => ['contaId', 'reuniaoId', 'criadoPorId', 'criadoEm', 'origem'].includes(c))) return 'Isso não muda.'
  if (a.criadoPorId === eu || nivelQ(q, 'reunioes', 'editar') === 3) return null
  return a.donoId === eu ? (campos.some((c) => ['donoId', 'texto', 'clienteId'].includes(c)) ? 'Quem passa para outra pessoa é quem combinou.' : null) : 'Este combinado é de outra pessoa.'
}
export function conferirPlano(q: Quem, a?: PlanoPessoa, d?: PlanoPessoa): string | null {
  if (!d) return 'Plano não é apagado, só pausado.'
  const eu = q.eu.id, tudo = nivelQ(q, 'pessoas', a ? 'editar' : 'criar') === 3
  if (!d.objetivo.trim()) return 'Escreva o objetivo.'
  if (!a) return d.liderId === eu && (tudo || lidera(q.b, eu, d.pessoaId)) ? null : d.pessoaId === eu && lideresDe(q.b, eu).some((m) => m.id === d.liderId) ? null : 'O plano é feito pela pessoa ou por quem lidera ela.'
  if (a.pessoaId !== d.pessoaId || a.contaId !== d.contaId) return 'Isso não muda.'
  if (tudo || a.liderId === eu || lidera(q.b, eu, a.pessoaId)) return null
  return a.pessoaId === eu ? (mudou(a, d).every((c) => ['passos', 'situacao', 'porque'].includes(c)) ? null : 'Combine a mudança com quem lidera você.') : 'Este plano é de outra pessoa.'
}
export function conferirCobertura(q: Quem, a?: Cobertura, d?: Cobertura): string | null {
  const x = (d ?? a)!, n = nivelQ(q, 'pessoas', 'editar'), eu = q.eu.id
  if (d && (!d.oque.trim() || d.principalId === d.reservaId)) return 'Diga a tarefa e escolha pessoas diferentes.'
  return n === 3 || [x.principalId, a?.principalId].some((p) => p && (p === eu ? n > 0 : lidera(q.b, eu, p))) ? null : 'Quem muda a cobertura é quem lidera a equipe.'
}
export function conferirIniciativa(q: Quem, a?: Iniciativa, d?: Iniciativa): string | null {
  if (!d) return 'Iniciativa não é apagada: marque como parada e escreva o que aprendeu.'
  if (!d.titulo.trim() || !d.medida.trim() || !d.alvo.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(d.provarAte)) return 'Toda iniciativa precisa de medida, alvo e prazo para provar valor.'
  if (['valeu', 'parada'].includes(d.situacao) && !d.aprendizado?.trim()) return 'Escreva o que aprenderam antes de encerrar.'
  const n = nivelQ(q, 'iniciativas', a ? 'editar' : 'criar')
  if (!a) return n === 0 ? 'Você não pode criar iniciativa.' : d.donoId === q.eu.id || n === 3 ? null : 'Você cria as iniciativas que você toca.'
  return n === 3 || (n > 0 && a.donoId === q.eu.id) ? null : 'Quem muda a iniciativa é quem toca ela.'
}
