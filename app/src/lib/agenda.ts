// =====================================================================
// Agenda: quem calcula horário livre é este código, nunca a IA.
//  • Tudo no relógio do cliente ("2026-12-29T14:30"), sem converter fuso.
//  • Reservar segura o horário por alguns minutos; ao confirmar, confere de novo.
//  • Duas pessoas nunca ficam no mesmo horário do mesmo profissional.
// Com o servidor ligado, cada reserva passa por ele, uma de cada vez: dois pedidos juntos não pegam o mesmo horário.
// Funções puras: a tela, o agente de teste e o guarda usam as mesmas.
// =====================================================================
import type { Agenda, Agendamento, EsperaAgenda, ProfissionalAgenda } from '../types'

// ---------- Relógio ----------
export function agoraEm(fuso: string, instante = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: fuso, dateStyle: 'short', timeStyle: 'short' }).format(instante).replace(' ', 'T')
}
const emMin = (w: string) => Date.UTC(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10), +(w.slice(11, 13) || 0), +(w.slice(14, 16) || 0)) / 60000
const deMin = (n: number) => new Date(n * 60000).toISOString().slice(0, 16)
export const somarMin = (w: string, min: number) => deMin(emMin(w) + min)
export const somarDias = (d: string, n: number) => deMin(emMin(d.slice(0, 10) + 'T00:00') + n * 1440).slice(0, 10)
export const diaDaSemana = (d: string) => new Date(d.slice(0, 10) + 'T00:00:00Z').getUTCDay()

export const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const horaCurta = (w: string) => { const [h, m] = w.slice(11, 16).split(':'); return `${Number(h)}h${m === '00' ? '' : m}` }
export const dataFalada = (d: string) => `${SEMANA[diaDaSemana(d)]}, ${Number(d.slice(8, 10))} de ${MESES[+d.slice(5, 7) - 1]} de ${d.slice(0, 4)}`
export const diaCurto = (d: string) => `${SEMANA[diaDaSemana(d)].slice(0, 3)}, ${d.slice(8, 10)}/${d.slice(5, 7)}`
export const quandoFalado = (w: string) => `${dataFalada(w)}, às ${horaCurta(w)}`

// ---------- Ocupação ----------
export const ocupa = (a: Agendamento, agora: string) => ['marcado', 'confirmado', 'atendido', 'faltou'].includes(a.status) || (a.status === 'reservado' && (a.seguraAte ?? '') > agora)

export function conflito(lista: Agendamento[], x: Pick<Agendamento, 'id' | 'contaId' | 'profissionalId' | 'inicio' | 'fim'>, folgaMin: number, agora: string): Agendamento | undefined {
  const de = somarMin(x.inicio, -folgaMin), ate = somarMin(x.fim, folgaMin)
  return lista.find((a) => a.id !== x.id && a.contaId === x.contaId && a.profissionalId === x.profissionalId && ocupa(a, agora) && a.inicio < ate && a.fim > de)
}

// ---------- Horários livres ----------
export interface HorarioLivre { inicio: string; fim: string; profissionalId: string }
export interface Pedido { servicoId: string; de?: string; ate?: string; profissionalId?: string; periodo?: 'manha' | 'tarde' | 'qualquer'; ignorar?: string }

const noPeriodo = (w: string, p: Pedido['periodo']) => !p || p === 'qualquer' || (p === 'manha' ? w.slice(11) < '12:00' : w.slice(11) >= '12:00')

export function horariosLivres(ag: Agenda, lista: Agendamento[], p: Pedido, agora: string, limite = 400): HorarioLivre[] {
  const servico = ag.servicos.find((s) => s.id === p.servicoId)
  if (!servico || ag.foraDoAr) return []
  const minimo = somarMin(agora, ag.antecedenciaHoras * 60)
  const ultimo = somarDias(agora, ag.ateDias)
  const de = p.de && p.de > agora.slice(0, 10) ? p.de.slice(0, 10) : agora.slice(0, 10)
  const ate = p.ate && p.ate < ultimo ? p.ate.slice(0, 10) : ultimo
  const quem = ag.profissionais.filter((x) => x.servicos.includes(servico.id) && (!p.profissionalId || x.id === p.profissionalId))
  const deles = lista.filter((a) => a.contaId === ag.contaId && a.id !== p.ignorar)
  const r: HorarioLivre[] = []
  for (let d = de; d <= ate && r.length < limite; d = somarDias(d, 1)) {
    if (ag.feriados.some((f) => f.data === d)) continue
    const doDia: HorarioLivre[] = []
    for (const prof of quem) for (const bloco of prof.horarios.filter((h) => h.dia === diaDaSemana(d))) {
      for (let i = `${d}T${bloco.de}`; somarMin(i, servico.duracaoMin) <= `${d}T${bloco.ate}`; i = somarMin(i, ag.passoMin)) {
        const x = { id: '', contaId: ag.contaId, profissionalId: prof.id, inicio: i, fim: somarMin(i, servico.duracaoMin) }
        if (i >= minimo && noPeriodo(i, p.periodo) && !conflito(deles, x, ag.folgaMin, agora)) doDia.push({ inicio: x.inicio, fim: x.fim, profissionalId: prof.id })
      }
    }
    r.push(...doDia.sort((a, b) => a.inicio.localeCompare(b.inicio)))
  }
  return r.slice(0, limite)
}

// Poucas opções e espalhadas: é o que o agente recebe para conversar
export function opcoesParaConversa(livres: HorarioLivre[], quantas = 3): HorarioLivre[] {
  const r: HorarioLivre[] = []
  for (const h of livres) {
    if (r.some((x) => x.inicio === h.inicio)) continue
    const ultimo = r[r.length - 1]
    if (ultimo && ultimo.inicio.slice(0, 10) === h.inicio.slice(0, 10) && emMin(h.inicio) - emMin(ultimo.inicio) < 90) continue
    r.push(h)
    if (r.length === quantas) break
  }
  return r
}

// ---------- Regras de gravação: devolvem o motivo de NÃO poder (null = pode) ----------
export function porqueNaoMarca(ag: Agenda, lista: Agendamento[], x: Agendamento, agora: string, porPessoa = false): string | null {
  const servico = ag.servicos.find((s) => s.id === x.servicoId)
  const prof = ag.profissionais.find((p) => p.id === x.profissionalId)
  if (!servico || !prof?.servicos.includes(x.servicoId)) return 'Esse profissional não faz esse serviço.'
  if (somarMin(x.inicio, servico.duracaoMin) !== x.fim) return 'A duração não bate com a do serviço.'
  const c = conflito(lista, x, porPessoa ? 0 : ag.folgaMin, agora)
  if (c) return `${prof.nome} já tem alguém nesse horário (${horaCurta(c.inicio)}).`
  const d = x.inicio.slice(0, 10)
  if (ag.feriados.some((f) => f.data === d)) return 'É feriado nessa data.'
  if (!prof.horarios.some((h) => h.dia === diaDaSemana(d) && `${d}T${h.de}` <= x.inicio && x.fim <= `${d}T${h.ate}`)) return `${prof.nome} não atende nesse horário.`
  if (x.inicio < agora) return 'Esse horário já passou.'
  if (porPessoa) return null // a equipe marca em cima da hora e com a agenda externa fora do ar; o agente, não
  if (ag.foraDoAr) return 'A agenda está fora do ar. Anote o pedido e chame uma pessoa.'
  if (x.inicio < somarMin(agora, ag.antecedenciaHoras * 60)) return `Só dá para marcar com ${ag.antecedenciaHoras} hora${ag.antecedenciaHoras === 1 ? '' : 's'} de antecedência.`
  return null
}

export const podeCancelarSozinho = (ag: Agenda, a: Agendamento, agora: string) => a.inicio >= somarMin(agora, ag.cancelarHoras * 60)

// Vaga que abriu: quem espera há mais tempo pelo mesmo serviço, profissional e período
export function quemEspera(ag: Agenda, esperas: EsperaAgenda[], vaga: Pick<Agendamento, 'servicoId' | 'profissionalId' | 'inicio' | 'fim'>): EsperaAgenda | undefined {
  const tempo = emMin(vaga.fim) - emMin(vaga.inicio)
  return esperas
    .filter((e) => e.contaId === ag.contaId && e.situacao === 'esperando' && (!e.profissionalId || e.profissionalId === vaga.profissionalId) && noPeriodo(vaga.inicio, e.periodo)
      && ag.profissionais.find((p) => p.id === vaga.profissionalId)?.servicos.includes(e.servicoId) && (ag.servicos.find((s) => s.id === e.servicoId)?.duracaoMin ?? 999) <= tempo)
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))[0]
}

export interface MetricasAgenda { marcados: number; peloAgente: number; faltas: number; atendidos: number; remarcados: number; recuperadas: number; confirmados: number; cancelados: number }
export function metricasAgenda(lista: Agendamento[]): MetricasAgenda {
  const vale = lista.filter((a) => a.status !== 'reservado')
  const q = (f: (a: Agendamento) => boolean) => vale.filter(f).length
  return {
    marcados: q((a) => a.status !== 'cancelado'), peloAgente: q((a) => a.origem === 'agente' && a.status !== 'cancelado'), faltas: q((a) => a.status === 'faltou'), atendidos: q((a) => a.status === 'atendido'),
    remarcados: vale.reduce((s, a) => s + a.remarcacoes, 0), recuperadas: q((a) => !!a.daEspera && a.status !== 'cancelado'), confirmados: q((a) => ['confirmado', 'atendido'].includes(a.status)), cancelados: q((a) => a.status === 'cancelado'),
  }
}

// ---------- Entender data falada ("amanhã às 14h", "sexta de manhã", "dia 29") ----------
const limpar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const DIAS_FALA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
export interface QuandoEntendido { data?: string; hora?: string; periodo?: 'manha' | 'tarde' }

export function entenderQuando(texto: string, agora: string): QuandoEntendido {
  const t = limpar(texto)
  const hoje = agora.slice(0, 10)
  const r: QuandoEntendido = {}
  const dia = DIAS_FALA.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t))
  const numero = t.match(/\bdia (\d{1,2})(?:\s*(?:\/|de)\s*(\d{1,2}|[a-z]+))?/) ?? t.match(/\b(\d{1,2})\/(\d{1,2})\b/)
  if (/depois de amanha/.test(t)) r.data = somarDias(hoje, 2)
  else if (/\bamanha\b/.test(t)) r.data = somarDias(hoje, 1)
  else if (/\bhoje\b/.test(t)) r.data = hoje
  else if (numero) {
    const nomeMes = numero[2] ? MESES.findIndex((m) => limpar(m) === numero[2]) + 1 : 0
    const mes = nomeMes || Number(numero[2]) || Number(hoje.slice(5, 7))
    const monta = (ano: number, m: number) => `${ano}-${String(m).padStart(2, '0')}-${numero[1].padStart(2, '0')}`
    let d = monta(+hoje.slice(0, 4), mes)
    if (d < hoje) d = numero[2] ? monta(+hoje.slice(0, 4) + 1, mes) : mes === 12 ? monta(+hoje.slice(0, 4) + 1, 1) : monta(+hoje.slice(0, 4), mes + 1)
    if (somarDias(d, 0) === d) r.data = d // 31 de fevereiro não existe
  } else if (dia >= 0) {
    const falta = (dia - diaDaSemana(hoje) + 7) % 7
    r.data = somarDias(hoje, falta || 7)
  }
  const hora = t.match(/\b(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?\b/) ?? t.match(/\bas (\d{1,2})\b()/)
  if (hora) {
    let h = Number(hora[1])
    if (h < 12 && /\b(da|de|a) (tarde|noite)\b/.test(t)) h += 12
    if (h < 24) r.hora = `${String(h).padStart(2, '0')}:${hora[2] || '00'}`
  } else if (/\bmeio[ -]dia\b/.test(t)) r.hora = '12:00'
  if (!r.hora && /\b(de|da|pela|a) ?manha\b|\bmanha\b/.test(t.replace(/amanha/g, ''))) r.periodo = 'manha'
  if (!r.hora && /\btarde\b/.test(t)) r.periodo = 'tarde'
  return r
}

export const nomeProfissional = (ag: Agenda, id: string): string => ag.profissionais.find((p: ProfissionalAgenda) => p.id === id)?.nome ?? '—'
export const nomeServico = (ag: Agenda, id: string): string => ag.servicos.find((s) => s.id === id)?.nome ?? '—'

// Pedaços livres do dia de um profissional, para desenhar a agenda
export function vagasDoDia(ag: Agenda, lista: Agendamento[], profissionalId: string, d: string, agora: string): { inicio: string; fim: string }[] {
  if (ag.feriados.some((f) => f.data === d)) return []
  const p = ag.profissionais.find((x) => x.id === profissionalId)
  const ocupados = lista.filter((a) => a.contaId === ag.contaId && a.profissionalId === profissionalId && a.inicio.startsWith(d) && ocupa(a, agora)).sort((x, y) => x.inicio.localeCompare(y.inicio))
  return (p?.horarios ?? []).filter((h) => h.dia === diaDaSemana(d)).sort((x, y) => x.de.localeCompare(y.de)).flatMap((h) => {
    const r: { inicio: string; fim: string }[] = []
    let de = `${d}T${h.de}`
    if (de < agora) de = agora > `${d}T${h.ate}` ? `${d}T${h.ate}` : agora
    for (const o of ocupados.filter((x) => x.fim > de && x.inicio < `${d}T${h.ate}`)) { if (o.inicio > de) r.push({ inicio: de, fim: o.inicio }); if (o.fim > de) de = o.fim }
    if (de < `${d}T${h.ate}`) r.push({ inicio: de, fim: `${d}T${h.ate}` })
    return r.filter((x) => emMin(x.fim) - emMin(x.inicio) >= 15)
  })
}

// "08:00-12:00, 14:00-18:00" <-> blocos. Devolve null quando não dá para entender.
export const blocosEmTexto = (l: { de: string; ate: string }[]) => [...l].sort((a, b) => a.de.localeCompare(b.de)).map((h) => `${h.de}-${h.ate}`).join(', ')
export function textoEmBlocos(t: string): { de: string; ate: string }[] | null {
  if (!t.trim()) return []
  const r = t.split(',').map((x) => x.trim().match(/^(\d{1,2}):?(\d{2})?\s*(?:-|às|as|a)\s*(\d{1,2}):?(\d{2})?$/))
  if (r.some((m) => !m || +m[1] > 23 || +m[3] > 24)) return null
  const l = r.map((m) => ({ de: `${m![1].padStart(2, '0')}:${m![2] ?? '00'}`, ate: `${m![3].padStart(2, '0')}:${m![4] ?? '00'}` }))
  return l.every((h) => h.de < h.ate) ? l : null
}
