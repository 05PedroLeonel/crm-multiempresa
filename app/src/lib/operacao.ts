// =====================================================================
// Regras da operação dos agentes: versões, publicação, limite de gasto,
// franquia, janela do WhatsApp, auditor, implantação e resultados.
// Funções puras, usadas pela tela, pelo guarda (regras.ts) e pelos testes.
// =====================================================================
import type { Agente, Avaliacao, Banco, CasoTeste, ConfigAgente, Conversa, Execucao, Fala, Implantacao, MedidaPiloto, ModeloAgente, ModeloMensagem, MotivoTransferencia, Rodada, SituacaoConversa, StatusAgente, VersaoAgente } from '../types'
import { EMPRESA_PRINCIPAL, META, planoPorId } from '../data/base'
import { novoChamado } from './chamados'
import { dia, isoLocal, mes, novoId } from './datas'
import { PRECO_WHATS } from './modelosIA'
import { igual } from './igual'
import { consumo30, somaConsumo } from './formato'
import { limpar, placar, procurarNaBase, rodarTestes, type LinhaTeste, type RespostaMotor } from './motor'
import { metricasAgenda } from './agenda'

export const NOME_STATUS_AGENTE: Record<StatusAgente, string> = { rascunho: 'Rascunho', teste: 'Em teste', ativo: 'No ar', pausado: 'Pausado' }
export const COR_STATUS_AGENTE = { rascunho: 'cinza', teste: 'azul', ativo: 'verde', pausado: 'ambar' } as const
export const NOME_MOTIVO: Record<MotivoTransferencia, string> = { pediu_pessoa: 'Pediu uma pessoa', nao_soube: 'O agente não soube', assunto_sensivel: 'Assunto sensível', reclamacao: 'Reclamação', erro: 'Falha de sistema', limite: 'Agente pausado ou no limite' }
export const nomeConta = (b: Banco, id: string) => b.contas.find((c) => c.id === id)?.nome ?? id
export const novaChave = () => 'agt_live_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('')

// ---------------------------------------------------------------------
// Versões
// ---------------------------------------------------------------------
export const versoesDe = (b: Banco, agenteId: string) => b.versoes.filter((v) => v.agenteId === agenteId).sort((x, y) => y.numero - x.numero)
export const versaoNoAr = (b: Banco, a: Agente) => b.versoes.find((v) => v.agenteId === a.id && v.situacao === 'publicada')
export const rascunhoDe = (b: Banco, a: Agente) => b.versoes.find((v) => v.agenteId === a.id && v.situacao === 'rascunho')
export const configDe = ({ instrucoes, tom, modelo, horario, ferramentas, transferir, base }: ConfigAgente): ConfigAgente => ({ instrucoes, tom, modelo, horario, ferramentas, transferir, base })
export const testesDe = (b: Banco, agenteId: string) => b.testes.filter((t) => t.agenteId === agenteId)
export const MINIMO_TESTES = 3

// Resultado de cada teste nesta versão. Sem servidor quem responde é o simulador. Com a IA ligada vale só o que ela respondeu
// para este mesmo texto e estas mesmas perguntas: mudou qualquer coisa, volta null e precisa rodar de novo.
export function linhasDe(b: Banco, a: Agente, cfg: ConfigAgente & { rodada?: Rodada }): LinhaTeste[] | null {
  const casos = testesDe(b, a.id)
  if (!b.config.agentes.iaLigada) return rodarTestes(b, a, cfg, casos)
  const r = cfg.rodada
  if (!r || (cfg.instrucoes && r.marca !== marcaDe(cfg, casos))) return null // o cliente não recebe as instruções, então confia na marca que o servidor conferiu
  return casos.flatMap((caso) => { const l = r.linhas.find((x) => x.caso === caso.id); return l ? [{ caso, certo: l.certo, resposta: l.resposta, porque: l.porque }] : [] })
}
export function marcaDe(c: ConfigAgente, casos: CasoTeste[]): string {
  const t = JSON.stringify([c.instrucoes, c.tom, c.modelo, c.horario, c.ferramentas, c.transferir, c.base.map((i) => [i.titulo, i.texto]), casos.map((x) => [x.id, x.pergunta, x.espera, x.deve])])
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < t.length; i++) { const x = t.charCodeAt(i); h1 = Math.imul(h1 ^ x, 2654435761); h2 = Math.imul(h2 ^ x, 1597334677) }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + t.length.toString(36)
}
export function resultadoDe(b: Banco, a: Agente, cfg: ConfigAgente) { const l = linhasDe(b, a, cfg); return l && placar(l) }

export function novoRascunho(b: Banco, a: Agente, cfg: ConfigAgente, autor: string, motivo = ''): VersaoAgente {
  const maior = Math.max(0, ...versoesDe(b, a.id).map((v) => v.numero))
  return { ...configDe(cfg), id: novoId('vs'), agenteId: a.id, contaId: a.contaId, numero: maior + 1, situacao: 'rascunho', autor, motivo, criadaEm: new Date().toISOString() }
}

// O que impede esta versão de ir para o ar (null = pode)
export function porqueNaoPublica(b: Banco, a: Agente, v: VersaoAgente): string | null {
  if (a.externo) return 'Este agente roda em outro sistema. Aqui ele só é acompanhado.'
  if (v.situacao === 'publicada') return 'Esta versão já está no ar.'
  if (!v.motivo.trim()) return 'Escreva o motivo da mudança.'
  if (v.situacao === 'anterior') return null // já esteve no ar: voltar é imediato, para sair de um problema
  const casos = testesDe(b, a.id)
  if (casos.length < MINIMO_TESTES) return `Cadastre pelo menos ${MINIMO_TESTES} testes antes de publicar.`
  const nova = resultadoDe(b, a, v), atual = versaoNoAr(b, a)
  if (!nova) return 'Rode os testes desta versão com a IA antes de publicar.'
  const antes = atual ? resultadoDe(b, a, atual)?.certos ?? casos.length : casos.length // a primeira versão precisa acertar tudo
  if (nova.certos < antes) return atual ? `Acertou ${nova.certos} de ${nova.total}, menos que a versão no ar (${antes}). Se piora, não publica.` : `Acertou ${nova.certos} de ${nova.total}. A primeira versão só vai ao ar acertando todos.`
  return null
}

export function publicar(b: Banco, a: Agente, v: VersaoAgente): Banco {
  const agora = new Date().toISOString()
  return {
    ...b,
    versoes: b.versoes.map((x) => (x.id === v.id ? { ...x, situacao: 'publicada', publicadaEm: agora, resultado: resultadoDe(b, a, v) ?? undefined } : x.agenteId === a.id && x.situacao === 'publicada' ? { ...x, situacao: 'anterior' } : x)),
    agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, versao: v.numero, modelo: v.modelo, horario: v.horario } : x)),
  }
}

// Voltar cria uma versão nova igual à antiga: a história nunca é apagada
export function voltarPara(b: Banco, a: Agente, antiga: VersaoAgente, motivo: string, autor: string): Banco {
  const v: VersaoAgente = { ...novoRascunho(b, a, antiga, autor, `Volta para a v${antiga.numero}: ${motivo}`), situacao: 'anterior' }
  return publicar({ ...b, versoes: [...b.versoes, v] }, a, v)
}
export const ehVolta = (b: Banco, v: VersaoAgente) => b.versoes.some((x) => x.id !== v.id && x.agenteId === v.agenteId && x.publicadaEm && igual(configDe(x), configDe(v)))

// ---------------------------------------------------------------------
// Gasto e franquia
// ---------------------------------------------------------------------
// Agente da própria empresa (LN ou uAIInvest) não tem contrato nem plano: é custo da casa
export const nomePlano = (a: Agente) => planoPorId(a.planoId)?.nome ?? 'Uso próprio'

export function gastoDe(b: Banco, a: Agente) {
  const s = somaConsumo(consumo30(b).filter((c) => c.agenteId === a.id))
  const gasto = s.ia + s.whats
  return { gasto, pct: a.limiteGasto ? (gasto / a.limiteGasto) * 100 : 0, parou: a.limiteGasto > 0 && gasto >= a.limiteGasto }
}

// A franquia zera na virada do mês, igual à fatura. O limite de gasto olha os últimos 30 dias, para não abrir a torneira no dia 1.
export function franquiaDe(b: Banco, a: Agente) {
  const incluidas = planoPorId(a.planoId)?.respostas_incluidas ?? 0
  const usadas = somaConsumo(b.consumo.filter((c) => c.agenteId === a.id && c.data.startsWith(mes(0)))).respostas
  const pct = incluidas ? (usadas / incluidas) * 100 : 0
  const [um, dois] = b.config.agentes.avisosFranquia
  const preco = a.canal.includes('whatsapp') ? META.excedente.whatsapp : META.excedente.crm_site
  const excedente = incluidas ? Math.max(0, usadas - incluidas) : 0
  return { incluidas, usadas, pct, aviso: pct >= dois ? 2 : pct >= um ? 1 : 0, excedente, valorExcedente: excedente * preco, preco }
}

// ---------------------------------------------------------------------
// Conversas
// ---------------------------------------------------------------------
const HORA = 3600000
export function janela(c: Conversa, agora = Date.now()) {
  const ate = new Date(c.ultimaDoClienteEm).getTime() + 24 * HORA
  return { aberta: c.canal !== 'whatsapp' || ate > agora, ate: new Date(ate).toISOString() }
}

// Mandar mensagem por conta própria: o motivo de não poder (null = pode). Nota interna sempre pode.
export function porqueNaoEnvia(c: Conversa, modelo?: ModeloMensagem, agora = Date.now()): string | null {
  if (c.situacao === 'encerrada' && !modelo) return 'A conversa foi encerrada.'
  if (c.pediuParar) return 'A pessoa pediu para não receber mais mensagem.'
  if (modelo) {
    if (modelo.situacao !== 'aprovado') return 'A Meta ainda não aprovou esta mensagem.'
    if (!janela(c, agora).aberta && !c.autorizou) return 'Esta pessoa ainda não autorizou receber mensagem nossa.'
    return null
  }
  return janela(c, agora).aberta ? null : 'Passaram 24 horas da última mensagem da pessoa. O WhatsApp só aceita mensagem com modelo aprovado.'
}

export const preencherModelo = (m: ModeloMensagem, c: Conversa, empresa: string) => m.texto.replace('{nome}', c.pessoa.split(' ')[0]).replace('{empresa}', empresa.replace(/ \(exemplo\)$/, ''))

export const novaFala = (c: Conversa, de: Fala['de'], autor: string, texto: string, extra: Partial<Fala> = {}): Fala => ({ id: novoId('fl'), conversaId: c.id, contaId: c.contaId, de, autor, texto, quando: new Date().toISOString(), ...extra })
export const mudarConversa = (b: Banco, id: string, m: Partial<Conversa>, falas: Fala[] = []): Banco => ({ ...b, conversas: b.conversas.map((c) => (c.id === id ? { ...c, ...m, ...(falas.length ? { ultimaEm: falas[falas.length - 1].quando } : {}) } : c)), falas: falas.length ? [...b.falas, ...falas] : b.falas })

// Guarda o que o agente respondeu: as falas, a passagem para uma pessoa e a execução com o custo
export type Respondido = Omit<RespostaMotor, 'estado' | 'mudar'>
export function respondeu(b: Banco, c: Conversa, agente: Agente, r: Respondido): Banco {
  const passou = r.resultado === 'transferida' || r.resultado === 'erro', quando = new Date().toISOString(), motivo = r.motivo ?? 'erro'
  const exec: Execucao = { id: novoId('exe'), chaveUnica: novoId(agente.id), contaId: c.contaId, agenteId: agente.id, conversaId: c.id, quando, versao: agente.versao, modelo: agente.modelo, tokensEntrada: r.uso.entrada, tokensCache: r.uso.cache, tokensSaida: r.uso.saida, mensagensWhats: r.uso.mensagens, custo: r.uso.custo, duracaoMs: r.uso.duracaoMs, resultado: r.resultado, ferramentas: r.ferramentas }
  const nb = mudarConversa(b, c.id, passou ? { situacao: 'esperando', motivo, transferidaEm: quando } : {}, [...r.textos.map((x) => novaFala(c, 'agente', agente.nome, x)), ...(passou ? [novaFala(c, 'sistema', 'Sistema', `Passou para uma pessoa: ${NOME_MOTIVO[motivo].toLowerCase()}`)] : [])])
  return { ...nb, execucoes: [exec, ...nb.execucoes] }
}
export function registrarResposta(b: Banco, c: Conversa, situacao: SituacaoConversa, fala: Fala, r: RespostaMotor | null): Banco {
  const nb = mudarConversa(b, c.id, { situacao, ultimaDoClienteEm: fala.quando }, [fala]), agente = b.agentes.find((a) => a.id === c.agenteId)
  return r && agente ? respondeu(r.mudar ? r.mudar(nb) : nb, c, agente, r) : nb
}

// Soma a execução no dia do agente. Conversa resolvida é a que terminou o dia sem precisar de gente.
export function somarNoDia(b: Banco, e: Execucao): Banco {
  const hoje = isoLocal(new Date(e.quando)), id = `cs-${e.agenteId}-${hoje}`
  const antes = b.execucoes.filter((x) => x.id !== e.id && x.conversaId === e.conversaId && !!e.conversaId && isoLocal(new Date(x.quando)) === hoje)
  const passou = (x: Execucao) => x.resultado === 'transferida' || x.resultado === 'erro'
  const whats = e.mensagensWhats * PRECO_WHATS
  const velho = b.consumo.find((x) => x.id === id) ?? { id, agenteId: e.agenteId, contaId: e.contaId, data: hoje, respostas: 0, tokensEntrada: 0, tokensCache: 0, tokensSaida: 0, custoIA: 0, custoWhats: 0, conversas: 0, resolvidas: 0, erros: 0, tempoMs: 0 }
  const nova = { ...velho, respostas: velho.respostas + 1, tokensEntrada: velho.tokensEntrada + e.tokensEntrada, tokensCache: velho.tokensCache + e.tokensCache, tokensSaida: velho.tokensSaida + e.tokensSaida, custoIA: velho.custoIA + e.custo - whats, custoWhats: velho.custoWhats + whats,
    conversas: velho.conversas + (antes.length ? 0 : 1), resolvidas: Math.max(0, velho.resolvidas + (antes.length ? (passou(e) && !antes.some(passou) ? -1 : 0) : passou(e) ? 0 : 1)), erros: velho.erros + (e.resultado === 'erro' ? 1 : 0), tempoMs: Math.round((velho.tempoMs * velho.respostas + e.duracaoMs) / (velho.respostas + 1)) }
  return { ...b, consumo: b.consumo.some((x) => x.id === id) ? b.consumo.map((x) => (x.id === id ? nova : x)) : [...b.consumo, nova] }
}

export const falasDe = (b: Banco, id: string) => b.falas.filter((f) => f.conversaId === id).sort((x, y) => x.quando.localeCompare(y.quando))
export const esperaMin = (c: Conversa) => (c.situacao === 'esperando' ? Math.max(0, Math.round((Date.now() - new Date(c.transferidaEm ?? c.ultimaEm).getTime()) / 60000)) : 0)
export const tempoCurto = (min: number) => (min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} ${min < 2880 ? 'dia' : 'dias'}`)

// ---------------------------------------------------------------------
// Auditor: lê a conversa encerrada e sugere. Quem decide é uma pessoa.
// ---------------------------------------------------------------------
export function auditar(b: Banco, c: Conversa): Avaliacao {
  const falas = falasDe(b, c.id)
  const agente = b.agentes.find((a) => a.id === c.agenteId)
  const cfg = agente && versaoNoAr(b, agente)
  const achados: string[] = []
  let nota = 5
  const perguntas = falas.filter((f) => f.de === 'cliente')
  const repetida = perguntas.find((f, i) => perguntas.slice(i + 1).some((g) => parecidas(f.texto, g.texto)))
  if (repetida) { achados.push('A pessoa precisou perguntar a mesma coisa duas vezes'); nota -= 1 }
  const naoSoube = falas.findIndex((f) => f.de === 'agente' && /essa informacao eu nao tenho|nao sei/.test(limpar(f.texto)))
  let sugestao: Avaliacao['sugestao']
  if (c.motivo === 'nao_soube' || naoSoube > 0) {
    achados.push('O agente não tinha a resposta na base'); nota -= 1
    const pergunta = [...falas].slice(0, naoSoube > 0 ? naoSoube : falas.length).reverse().find((f) => f.de === 'cliente')
    const humana = falas.find((f) => f.de === 'pessoa')
    if (pergunta && (!cfg || !procurarNaBase(cfg, pergunta.texto))) sugestao = { titulo: titularizar(pergunta.texto), texto: humana?.texto ?? 'Escreva aqui a resposta certa antes de aprovar.', pergunta: pergunta.texto }
  }
  if (c.nota && c.nota <= 2) { achados.push(`A pessoa deu nota ${c.nota}: confira se a informação da base está certa`); nota -= 2 }
  if (c.motivo === 'reclamacao') { achados.push('Terminou em reclamação'); nota -= 1 }
  const seguidas = falas.some((f, i) => f.de === 'agente' && falas[i + 1]?.de === 'agente' && falas[i + 2]?.de === 'agente')
  if (seguidas) { achados.push('Respondeu em três balões ou mais: cada balão no WhatsApp é cobrado'); nota -= 1 }
  if (falas.length && !falas.some((f) => f.de === 'agente' && /assistente virtual/.test(limpar(f.texto)))) { achados.push('Não avisou que é um assistente virtual'); nota -= 1 }
  if (!achados.length) achados.push('Resolveu sem precisar de pessoa')
  return { id: novoId('av'), conversaId: c.id, contaId: c.contaId, agenteId: c.agenteId, nota: Math.max(1, nota), achados, sugestao, situacao: 'nova', criadaEm: new Date().toISOString() }
}
const parecidas = (x: string, y: string) => { const a = new Set(limpar(x).split(/\W+/).filter((p) => p.length > 3)); const c = limpar(y).split(/\W+/).filter((p) => p.length > 3); return a.size > 1 && c.filter((p) => a.has(p)).length / a.size >= 0.7 }
const titularizar = (t: string) => { const x = t.replace(/[?!.]+$/, '').trim(); return x.charAt(0).toUpperCase() + x.slice(1, 60) }

// Aprovar leva a sugestão para o rascunho do agente e cria o teste da mesma pergunta
// Agente que roda em outro sistema não tem base aqui: aprovar abre uma ocorrência para o Técnico de IA levar o texto até lá
export const EFEITOS_SUGESTAO: (keyof Banco)[] = ['versoes', 'testes', 'chamados']
export function aprovarSugestao(b: Banco, av: Avaliacao, texto: string, quem: string, quemId?: string): Banco {
  const a = b.agentes.find((x) => x.id === av.agenteId)
  const atual = a && (rascunhoDe(b, a) ?? versaoNoAr(b, a))
  let nb: Banco = { ...b, avaliacoes: b.avaliacoes.map((x) => (x.id === av.id ? { ...x, situacao: 'aprovada', revisadaPor: quem } : x)) }
  if (a?.externo && av.sugestao) {
    const equipe = b.equipes.find((e) => e.fila?.app === 'ia')
    if (!equipe) return nb
    const oc = novoChamado(b, { contaId: EMPRESA_PRINCIPAL, tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Ajuste em agente', prioridade: 'media', equipeId: equipe.id, solicitanteId: quemId, titulo: `Ensinar ao ${a.nome}: ${av.sugestao.titulo}`, descricao: `Pergunta: ${av.sugestao.pergunta}\nResposta aprovada: ${texto}` })
    return { ...nb, chamados: [oc, ...nb.chamados] }
  }
  if (!a || !atual || !av.sugestao) return nb
  const item = { id: novoId('kb'), titulo: av.sugestao.titulo, texto }
  const r = atual.situacao === 'rascunho' ? atual : novoRascunho(b, a, atual, quem, 'Sugestão do auditor')
  const novo = { ...r, base: [...r.base, item] }
  nb = { ...nb, versoes: atual.situacao === 'rascunho' ? nb.versoes.map((v) => (v.id === r.id ? novo : v)) : [...nb.versoes, novo] }
  const caso: CasoTeste = { id: novoId('ts'), agenteId: a.id, contaId: a.contaId, pergunta: av.sugestao.pergunta, espera: 'responder', deve: [] }
  return { ...nb, testes: [...nb.testes, caso] }
}

// ---------------------------------------------------------------------
// Modelos: vender é copiar
// ---------------------------------------------------------------------
export const interessados = (b: Banco, modeloId: string) => [...new Set(b.oportunidades.filter((o) => o.modeloId === modeloId && !['lead', 'perdida'].includes(o.etapa)).map((o) => o.empresa))]

const ACOMPANHA = [{ dia: 1, item: 'Ler todas as conversas do primeiro dia' }, { dia: 3, item: 'Ajustar a base com o que ele não soube' }, { dia: 7, item: 'Mostrar o resultado da semana para o cliente' }]
export const etapaInicial = (m?: ModeloAgente) => ({ checklist: (m?.checklist ?? ['Contrato e anexo assinados', 'Base de conhecimento preenchida', 'Regra de quando chamar uma pessoa combinada']).map((item) => ({ item, feito: false })), acompanhamento: ACOMPANHA.map((x) => ({ ...x, feito: false })), prazo: dia(-(m?.prazoDias ?? 15)) })

export function criarDoModelo(b: Banco, d: { contaId: string; contratoId: string; planoId: string; modeloId?: string; nome?: string; autor: string; piloto?: Implantacao['piloto'] }) {
  const m = b.modelosagente.find((x) => x.id === d.modeloId)
  const plano = planoPorId(d.planoId)
  const nome = d.nome ?? m?.nome ?? plano?.nome ?? 'Agente'
  const cfg: ConfigAgente = {
    instrucoes: m?.instrucoes ?? 'Descreva aqui o que o agente faz.', tom: 'Educado e direto', modelo: plano && plano.modelos.length > 1 ? 'misto' : 'haiku', horario: 'Seg a sex, 8h às 18h',
    ferramentas: m?.ferramentas ?? ['chamar_pessoa'], transferir: 'Quando a pessoa pedir, reclamar ou perguntar algo fora da base', base: [],
  }
  const agente: Agente = { id: novoId('ag'), contaId: d.contaId, contratoId: d.contratoId, planoId: d.planoId, nome, canal: plano?.whatsapp ? 'whatsapp' : 'crm', status: 'rascunho', chave: novaChave(), modeloId: m?.id, versao: 0, modelo: cfg.modelo, horario: cfg.horario, limiteGasto: b.config.agentes.limitePadrao }
  const versao = novoRascunho(b, agente, cfg, d.autor, 'Primeira versão')
  const testes: CasoTeste[] = (m?.testes ?? []).map((t) => ({ ...t, id: novoId('ts'), agenteId: agente.id, contaId: d.contaId }))
  const implantacao: Implantacao = { id: novoId('im'), contaId: d.contaId, agenteId: agente.id, titulo: `${nome}: ${nomeConta(b, d.contaId)}`, etapa: 'configurar', criadaEm: dia(0), ...etapaInicial(m), piloto: d.piloto }
  return { agente, versao, testes, implantacao }
}

// ---------------------------------------------------------------------
// Implantação
// ---------------------------------------------------------------------
export const atrasada = (i: Implantacao) => i.etapa !== 'publicado' && i.prazo < dia(0)

// O que falta para o agente entrar no ar (null = pode)
export function porqueNaoVaiAoAr(b: Banco, i: Implantacao): string | null {
  const falta = i.checklist.filter((c) => !c.feito).length
  if (falta) return `Falta${falta > 1 ? 'm' : ''} ${falta} ${falta > 1 ? 'itens' : 'item'} do checklist.`
  if (i.homologacao?.situacao !== 'aprovada') return i.homologacao?.situacao === 'ajustes' ? 'O cliente pediu ajustes.' : 'Falta o cliente aprovar no portal.'
  const a = b.agentes.find((x) => x.id === i.agenteId)
  if (a && !a.externo && a.versao === 0) { const r = rascunhoDe(b, a); return r ? porqueNaoPublica(b, a, r) : 'O agente ainda não tem uma versão.' }
  return null
}

export function colocarNoAr(b: Banco, i: Implantacao): Banco {
  const a = b.agentes.find((x) => x.id === i.agenteId)
  const r = a && a.versao === 0 ? rascunhoDe(b, a) : undefined
  const nb = a && r ? publicar(b, a, r) : b
  // O piloto começa a contar no dia em que o agente entra no ar
  const p = i.piloto
  const piloto = p && !i.publicadaEm ? { ...p, inicio: dia(0), fim: dia(-Math.round((new Date(p.fim).getTime() - new Date(p.inicio).getTime()) / 86400000)) } : p
  return { ...nb, implantacoes: nb.implantacoes.map((x) => (x.id === i.id ? { ...x, etapa: 'publicado', publicadaEm: dia(0), piloto } : x)), agentes: nb.agentes.map((x) => (x.id === i.agenteId && ['rascunho', 'teste'].includes(x.status) ? { ...x, status: 'ativo', pausadoPor: undefined } : x)) }
}

export const NOME_MEDIDA: Record<MedidaPiloto, string> = { marcados: 'horários marcados pelo agente', resolvidas: 'conversas resolvidas sem pessoa (%)', conversas: 'conversas atendidas' }
export function andamentoPiloto(b: Banco, i: Implantacao): number {
  const p = i.piloto
  if (!p) return 0
  if (p.medida === 'conversas') return somaUso(b, (c) => c.agenteId === i.agenteId && c.data >= p.inicio).conversas
  if (p.medida === 'marcados') return b.agendamentos.filter((a) => a.contaId === i.contaId && a.origem === 'agente' && !['cancelado', 'reservado'].includes(a.status) && a.criadoEm.slice(0, 10) >= p.inicio).length
  return Math.round(somaUso(b, (c) => c.agenteId === i.agenteId && c.data >= p.inicio).pctResolvidas)
}

// ---------------------------------------------------------------------
// O que valeu a pena, na língua do cliente
// ---------------------------------------------------------------------
export const MINUTOS_POR_CONVERSA = 6 // suposição: quanto uma pessoa gastaria em cada conversa
export function resultadosDe(b: Banco, contaId: string, dias = 30) {
  const desde = dia(dias - 1) // contando hoje
  const uso = somaUso(b, (c) => c.contaId === contaId && c.data >= desde)
  const agenda = metricasAgenda(b.agendamentos.filter((a) => a.contaId === contaId && a.inicio.slice(0, 10) >= desde && a.inicio.slice(0, 10) <= dia(0)))
  const vendas = b.vendas.filter((v) => v.contaId === contaId && v.data >= desde && b.agentes.some((a) => a.contaId === contaId && a.nome === v.registradaPor))
  return { ...uso, agenda, temAgenda: b.agendas.some((a) => a.contaId === contaId), vendas: vendas.reduce((s, v) => s + v.valor, 0), qtdVendas: vendas.length, horas: Math.round((uso.resolvidas * MINUTOS_POR_CONVERSA) / 60) }
}

// Como os agentes estão trabalhando: vem do resumo diário que cada agente manda
export function somaUso(b: Pick<Banco, 'consumo'>, quais: (c: Banco['consumo'][number]) => boolean) {
  const l = b.consumo.filter(quais)
  const t = (f: (c: Banco['consumo'][number]) => number) => l.reduce((s, c) => s + f(c), 0)
  const respostas = t((c) => c.respostas), conversas = t((c) => c.conversas), resolvidas = t((c) => c.resolvidas), custo = t((c) => c.custoIA + c.custoWhats)
  return {
    respostas, conversas, resolvidas, transferidas: conversas - resolvidas, erros: t((c) => c.erros), custo,
    pctResolvidas: conversas ? (resolvidas / conversas) * 100 : 0, tempoMedio: respostas ? t((c) => c.tempoMs * c.respostas) / respostas / 1000 : 0, custoPorResolvida: resolvidas ? custo / resolvidas : 0,
  }
}
