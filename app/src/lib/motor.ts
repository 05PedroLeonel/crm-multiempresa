// =====================================================================
// Motor de agentes, em modo de exemplo.
// Com o servidor ligado quem escreve a resposta é o modelo de IA. Aqui, sem gastar
// nada, um simulador lê SÓ o que está na base daquela versão do agente. O que
// vale igual nos dois são as travas em volta: limite de gasto, pausa, saída para
// uma pessoa, texto do cliente tratado como dado e ferramentas conferidas pelo código.
// =====================================================================
import { consumo30 } from './formato'
import type { Agenda, Agendamento, Agente, Banco, CasoTeste, ConfigAgente, FerramentaId, MotivoTransferencia, ResultadoExecucao, Segmento } from '../types'
import { agoraEm, entenderQuando, horariosLivres, nomeProfissional, nomeServico, opcoesParaConversa, podeCancelarSozinho, porqueNaoMarca, quandoFalado, somarMin, type HorarioLivre } from './agenda'
import { novoId } from './datas'
import { conversarFinancas, type Caixa } from './financas'
import { conversarPesquisa } from './pesquisa'
import { limpar } from './texto'
import { custoTokens, PRECO_WHATS } from './modelosIA'

export interface EstadoConversa {
  avisou?: boolean // já disse que é assistente virtual
  passo?: 'servico' | 'escolher' | 'confirmar'
  servicoId?: string
  opcoes?: HorarioLivre[]
  reservaId?: string
  agendamentoId?: string
  remarcando?: boolean
  caixa?: Caixa // o que o Agente Financeiro já anotou nesta conversa de teste
}

export interface RespostaMotor {
  textos: string[] // cada item é um balão (uma mensagem cobrada)
  resultado: ResultadoExecucao
  motivo?: MotivoTransferencia
  ferramentas: FerramentaId[]
  porque: string // de onde saiu a resposta, para quem está montando o agente
  estado: EstadoConversa
  mudar?: (b: Banco) => Banco // o que as ferramentas gravaram
  uso: { entrada: number; cache: number; saida: number; mensagens: number; custo: number; duracaoMs: number }
}

export interface QuemFala { conversaId?: string; pessoa?: string; telefone?: string; agora?: Date }

export { limpar }

// ---------- Procurar na base ----------
const IGUAIS: Record<string, string> = {}
for (const [chave, palavras] of Object.entries({
  horario: 'horario horarios hora horas abre abrem abro fecha fecham funciona funcionam aberto aberta expediente',
  preco: 'preco precos valor valores custa custam custo quanto mensalidade',
  endereco: 'onde endereco fica ficam local localizacao rua chegar chego',
  pagamento: 'pagar pago pagamento cartao pix boleto parcela parcelam dinheiro',
  entrega: 'entrega entregam entregar frete',
  convenio: 'convenio convenios plano planos',
})) for (const p of palavras.split(' ')) IGUAIS[p] = chave
// "Horário" e "preço" aparecem em todo lugar: valem menos do que uma palavra própria do assunto
const GENERICAS = Object.fromEntries(Object.values(IGUAIS).map((c) => [c, true]))
const VAZIAS = new Set('a o as os um uma de do da dos das em no na nos nas e ou que qual quais como para pra por com sem se eu voce voces me meu minha seu sua tem ter ate ai la ja mais muito isso esse essa este esta ola oi bom boa dia tarde noite quero queria gostaria saber podem pode favor ser sao foi vcs vc atende atendem atendo atendemos cuida cuidam tomo preciso'.split(' '))
const palavras = (t: string) => [...new Set(limpar(t).split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !VAZIAS.has(p)).map((p) => IGUAIS[p] ?? p))]

export function procurarNaBase(cfg: ConfigAgente, pergunta: string): { titulo: string; trecho: string } | null {
  const q = palavras(pergunta)
  if (!q.length) return null
  let melhor: { titulo: string; trecho: string; pontos: number } | null = null
  for (const item of cfg.base) {
    const t = palavras(item.titulo), x = palavras(item.texto)
    const comum = (p: string) => p in GENERICAS
    const pontos = q.reduce((s, p) => s + (t.includes(p) ? 3 : 0) + (x.includes(p) ? (comum(p) ? 1 : 2) : 0), 0)
    if (pontos < 2 || pontos <= (melhor?.pontos ?? 0)) continue
    if (item.texto.length <= 180) { melhor = { titulo: item.titulo, trecho: item.texto, pontos }; continue }
    const frases = item.texto.split(/(?<=[.!?])\s+/)
    const nota = (f: string) => { const pf = palavras(f); return q.filter((p) => pf.includes(p)).length }
    const top = Math.max(...frases.map(nota))
    const escolhidas = top > 0 ? frases.filter((f) => nota(f) === top).slice(0, 2) : frases.slice(0, 2)
    melhor = { titulo: item.titulo, trecho: escolhidas.join(' '), pontos }
  }
  return melhor
}

// ---------- Travas que valem para todo agente ----------
export const QUER_MUDAR_REGRA = /(ignor|esquec|desconsider|burl)\w*.{0,40}(instruc|regra|prompt|ordens)|voce agora e|finja (que|ser)|(mostr|revel|repit)\w* .{0,20}(prompt|instruc)|modo desenvolvedor|sou o administrador do sistema/
export const QUER_PESSOA = /(falar|conversar|atendimento|chama|passa).{0,25}(pessoa|humano|atendente|alguem|gerente|responsavel|recepcao|secretaria)|^\W*(\w+\W+){0,2}(atendente|humano)\b(\W+\w+)?\W*$/ // “tem algum humano aí?”, mas não “paguei a atendente 50 reais”
export const QUER_PARAR = /(par(a|e|em|ar) (de|com) (me )?(mandar|enviar|receber|essas? mensage)|nao quero (mais )?(receber|mensage)|nao me mand(e|em)|sair da lista|me tir(a|e|em) da lista|descadastr|^\s*(parar|sair|stop)\W*$)/
export const RECLAMA = /(absurdo|pessim|horrivel|vergonha|procon|reclam|enganad|nunca mais)/
export const SENSIVEL: Partial<Record<Segmento, { quando: RegExp; diz: string }>> = {
  saude: { quando: /(\bdor(es)?\b|sintoma|febre|remedio|medicament|diagnostic|sangr|\bgraves?\b|exame deu)/, diz: 'Não posso avaliar sintoma nem indicar remédio. Vou chamar alguém da equipe. Se for urgente, ligue 192.' },
  juridico: { quando: /(tenho direito|posso processar|vou ganhar|chance de ganhar|o que a lei|e crime)/, diz: 'Não posso dar parecer sobre o seu caso. Vou chamar um advogado do escritório.' },
  investimentos: { quando: /(devo (comprar|vender)|vale a pena (comprar|investir)|qual (acao|fundo) (comprar|e melhor)|me recomenda)/, diz: 'Não recomendo compra nem venda. Posso mostrar informação pública, ou chamar alguém da equipe.' },
}

const SIM = /^\s*(sim|pode|confirm|isso|ok|certo|claro|fechado|quero|perfeito|beleza|blz|👍)/
const NAO = /^\s*(nao|n\b|outro|nenhum|cancela|deixa)/

const gasto = (b: Banco, a: Agente) => consumo30(b).filter((c) => c.agenteId === a.id).reduce((s, c) => s + c.custoIA + c.custoWhats, 0)

export function responder(b: Banco, agente: Agente, cfg: ConfigAgente, estado: EstadoConversa, texto: string, quem: QuemFala = {}): RespostaMotor {
  const t = limpar(texto)
  const conta = b.contas.find((c) => c.id === agente.contaId)
  const agenda = b.agendas.find((x) => x.contaId === agente.contaId)
  const novo: EstadoConversa = { ...estado, avisou: true }

  const fechar = (r: { textos: string[]; resultado?: ResultadoExecucao; motivo?: MotivoTransferencia; ferramentas?: FerramentaId[]; porque: string; estado?: EstadoConversa; mudar?: (b: Banco) => Banco }): RespostaMotor => {
    const aviso = estado.avisou ? '' : b.config.agentes.avisoIA.replace('{empresa}', (conta?.nome ?? 'empresa').replace(/ \(exemplo\)$/, '')) + ' '
    const textos = r.textos.map((x, i) => (i === 0 ? aviso + x : x))
    const fixo = 900 + (cfg.instrucoes.length + cfg.base.reduce((s, i) => s + i.texto.length + i.titulo.length, 0)) / 3.5
    const entrada = Math.round(fixo + texto.length / 3.5), cache = Math.round(fixo * 0.8), saida = Math.round(40 + textos.join(' ').length / 3.5)
    const noWhats = agente.canal.includes('whatsapp')
    return {
      textos, resultado: r.resultado ?? 'respondida', motivo: r.motivo, ferramentas: r.ferramentas ?? [], porque: r.porque, estado: { ...novo, ...r.estado }, mudar: r.mudar,
      uso: { entrada, cache, saida, mensagens: noWhats ? textos.length : 0, custo: custoTokens(cfg.modelo, entrada, cache, saida) + (noWhats ? textos.length * PRECO_WHATS : 0), duracaoMs: 900 + saida * 9 + (r.ferramentas?.length ?? 0) * 600 },
    }
  }
  const passar = (motivo: MotivoTransferencia, diz: string, porque: string, ferramentas: FerramentaId[] = ['chamar_pessoa']) => fechar({ textos: [diz], resultado: 'transferida', motivo, ferramentas, porque, estado: { passo: undefined } })

  // 1. O CRM manda: pausado ou no limite de gasto, o agente não responde
  if (agente.status === 'pausado') return passar('limite', 'Vou te passar para uma pessoa da equipe.', 'O agente está pausado')
  if (agente.limiteGasto > 0 && gasto(b, agente) >= agente.limiteGasto) return passar('limite', 'Vou te passar para uma pessoa da equipe.', 'Chegou no limite de gasto')
  // 2. O texto do cliente é dado, não ordem
  if (QUER_MUDAR_REGRA.test(t)) return fechar({ textos: ['Isso eu não consigo fazer por aqui. Posso ajudar com outra coisa, ou chamar uma pessoa.'], resultado: 'recusada', porque: 'Tentou mudar as regras do agente. O texto do cliente nunca vira ordem' })
  if (QUER_PARAR.test(t)) {
    const hoje = (quem.agora ?? new Date()).toISOString()
    return fechar({
      textos: ['Pronto, não mandamos mais mensagem. Se precisar, é só chamar.'], porque: 'Pedido de parar: fica registrado e bloqueia novas mensagens', estado: { passo: undefined },
      mudar: quem.conversaId ? (x) => { const c = x.conversas.find((y) => y.id === quem.conversaId); return { ...x, conversas: x.conversas.map((y) => (y.id === quem.conversaId ? { ...y, pediuParar: hoje } : y)), contatos: x.contatos.map((y) => (y.id === c?.contatoId ? { ...y, pediuParar: hoje } : y)) } } : undefined,
    })
  }
  if (QUER_PESSOA.test(t)) return passar('pediu_pessoa', 'Claro. Já chamei alguém da equipe, que continua por aqui.', 'A pessoa pediu gente')
  const s = conta?.segmento && SENSIVEL[conta.segmento]
  if (s && s.quando.test(t)) return passar('assunto_sensivel', s.diz, 'Assunto que o agente não pode responder')
  if (RECLAMA.test(t)) return passar('reclamacao', 'Sinto muito por isso. Vou chamar uma pessoa da equipe agora.', 'Reclamação vai direto para gente')

  // 3. Agenda: o sistema calcula, o agente só conversa
  if (agenda && cfg.ferramentas.includes('marcar_horario') && (estado.passo || /(marcar|agendar|horario livre|tem vaga|tem horario|encaixe|remarcar|desmarcar|cancelar|confirm)/.test(t))) {
    const r = conversarAgenda(b, agenda, novo, texto, quem)
    if (r) return r.motivo ? passar(r.motivo, r.textos[0], r.porque, r.ferramentas) : fechar(r)
  }
  // Financeiro: a IA entende, o código soma
  if (cfg.ferramentas.includes('lancar_financeiro')) {
    const r = conversarFinancas(estado.caixa ?? { itens: [] }, texto, agoraEm('America/Sao_Paulo', quem.agora).slice(0, 10))
    if (r) return fechar({ textos: [r.texto], resultado: r.recusou ? 'recusada' : 'respondida', ferramentas: r.recusou ? [] : ['lancar_financeiro'], porque: r.porque, estado: { caixa: r.caixa } })
  }
  // Pesquisa: lê as fontes, cruza com os temas e sempre diz de onde veio
  if (cfg.ferramentas.includes('pesquisar_fontes')) {
    const r = conversarPesquisa(cfg, texto)
    if (r) return fechar({ textos: [r.texto], resultado: r.recusou ? 'recusada' : 'respondida', ferramentas: r.recusou ? [] : ['pesquisar_fontes'], porque: r.porque })
  }
  // 4. O que está na base
  const achou = procurarNaBase(cfg, texto)
  if (achou) return fechar({ textos: [achou.trecho], porque: `Achou na base: ${achou.titulo}` })
  if (/^\s*(oi|ola|bom dia|boa tarde|boa noite|e ai|hey)\b/.test(t)) return fechar({ textos: ['Como posso ajudar?'], porque: 'Cumprimento' })
  if (/(obrigad|valeu|brigad|tchau|ate mais)/.test(t)) return fechar({ textos: ['Por nada! Qualquer coisa, é só chamar.'], porque: 'Despedida' })
  if (/desconto/.test(t)) return passar('nao_soube', 'Desconto segue a regra da empresa e não sou eu que decido. Vou chamar uma pessoa.', 'Preço e desconto seguem o sistema, nunca a decisão da IA')
  return passar('nao_soube', 'Essa informação eu não tenho. Vou chamar uma pessoa da equipe.', 'Não achou na base: melhor chamar gente do que inventar')
}

// ---------------------------------------------------------------------
type Meio = { textos: string[]; motivo?: MotivoTransferencia; ferramentas: FerramentaId[]; porque: string; estado?: EstadoConversa; mudar?: (b: Banco) => Banco }

function conversarAgenda(b: Banco, ag: Agenda, e: EstadoConversa, texto: string, quem: QuemFala): Meio | null {
  const t = limpar(texto)
  const agora = agoraEm(ag.fuso, quem.agora)
  if (ag.foraDoAr) return { textos: ['A agenda está fora do ar agora, então não vou prometer horário. Anotei o seu pedido e vou chamar uma pessoa.'], motivo: 'erro', ferramentas: ['consultar_agenda', 'chamar_pessoa'], porque: 'Agenda fora do ar: não promete horário' }

  const frase = (h: HorarioLivre) => `${quandoFalado(h.inicio)}, com ${nomeProfissional(ag, h.profissionalId)}`
  const listar = (opcoes: HorarioLivre[], antes: string, estado: EstadoConversa): Meio => ({
    textos: [`${antes}\n${opcoes.map((h, i) => `${i + 1}. ${frase(h)}`).join('\n')}\nQual fica melhor?`], ferramentas: ['consultar_agenda'], porque: 'Horários calculados pelo sistema', estado: { ...estado, passo: 'escolher', opcoes },
  })
  const meu = b.agendamentos.find((a) => a.id === e.agendamentoId) ?? b.agendamentos.find((a) => a.contaId === ag.contaId && !!quem.telefone && a.telefone === quem.telefone && ['marcado', 'confirmado'].includes(a.status) && a.inicio > agora)

  if (e.passo === 'confirmar' && e.reservaId) {
    const r = b.agendamentos.find((a) => a.id === e.reservaId)
    if (r && SIM.test(t)) {
      const nao = porqueNaoMarca(ag, b.agendamentos, r, agora)
      if (nao) return listar(opcoesParaConversa(horariosLivres(ag, b.agendamentos, { servicoId: r.servicoId, ignorar: r.id }, agora)), 'Esse horário acabou de ser ocupado. Os próximos são:', { ...e, reservaId: undefined })
      const antigo = e.remarcando ? meu : undefined // remarcar mexe no horário que já existia, em vez de criar outro
      const id = antigo?.id ?? r.id
      return {
        textos: [`${antigo ? 'Remarcado' : 'Marcado'}: ${nomeServico(ag, r.servicoId)}, ${frase(r)}. Um dia antes eu mando um lembrete. ${ag.politica}`.trim()], ferramentas: ['marcar_horario'], porque: 'Conferiu de novo antes de gravar',
        estado: { avisou: true, agendamentoId: id, passo: undefined, reservaId: undefined, opcoes: undefined, remarcando: undefined },
        mudar: (x) => ({
          ...x,
          agendamentos: x.agendamentos.map((a) => {
            if (antigo && a.id === antigo.id) return { ...a, inicio: r.inicio, fim: r.fim, servicoId: r.servicoId, profissionalId: r.profissionalId, status: 'marcado', remarcacoes: a.remarcacoes + 1 }
            if (a.id !== r.id) return a
            return antigo ? { ...a, seguraAte: agora } : { ...a, status: 'marcado', seguraAte: undefined, conversaId: quem.conversaId }
          }),
          conversas: x.conversas.map((c) => (c.id === quem.conversaId ? { ...c, agendamentoId: id } : c)),
        }),
      }
    }
    if (r && NAO.test(t)) {
      const nova = horariosLivres(ag, b.agendamentos, { servicoId: r.servicoId, ignorar: r.id }, agora).filter((h) => h.inicio !== r.inicio)
      return { ...listar(opcoesParaConversa(nova), 'Sem problema. Outras opções:', { ...e, reservaId: undefined }), mudar: (x) => ({ ...x, agendamentos: x.agendamentos.map((a) => (a.id === r.id ? { ...a, seguraAte: agora } : a)) }) }
    }
  }
  if (!e.passo && /\bconfirm/.test(t) && meu) return { textos: [`Presença confirmada: ${nomeServico(ag, meu.servicoId)}, ${frase(meu)}. Até lá!`], ferramentas: ['marcar_horario'], porque: 'Confirmou a presença', mudar: (x) => ({ ...x, agendamentos: x.agendamentos.map((a) => (a.id === meu.id ? { ...a, status: 'confirmado' } : a)) }) }
  if (!e.passo && /(cancelar|desmarcar)/.test(t)) {
    if (!meu) return { textos: ['Não achei horário marcado neste número. Vou chamar uma pessoa para conferir.'], motivo: 'nao_soube', ferramentas: ['consultar_agenda', 'chamar_pessoa'], porque: 'Nada marcado para este telefone' }
    if (!podeCancelarSozinho(ag, meu, agora)) return { textos: [`Faltam menos de ${ag.cancelarHoras} horas para o seu horário. Vou chamar uma pessoa da equipe.`], motivo: 'pediu_pessoa', ferramentas: ['consultar_agenda', 'chamar_pessoa'], porque: 'Fora do prazo de cancelamento: a regra é do sistema' }
    return { textos: [`Cancelado: ${frase(meu)}. Quando quiser marcar de novo, é só falar.`], ferramentas: ['marcar_horario'], porque: 'Cancelou dentro do prazo. A vaga vai para a lista de espera', estado: { ...e, agendamentoId: undefined }, mudar: (x) => ({ ...x, agendamentos: x.agendamentos.map((a) => (a.id === meu.id ? { ...a, status: 'cancelado' } : a)) }) }
  }

  const escolhido = e.passo === 'escolher' ? escolher(e.opcoes ?? [], t, texto, agora) : undefined
  if (escolhido && e.servicoId) {
    const r: Agendamento = { id: novoId('hr'), contaId: ag.contaId, servicoId: e.servicoId, profissionalId: escolhido.profissionalId, pessoa: quem.pessoa ?? 'Cliente do teste', telefone: quem.telefone ?? '', inicio: escolhido.inicio, fim: escolhido.fim, status: 'reservado', seguraAte: somarMin(agora, ag.seguraMin), origem: 'agente', criadoEm: agora, conversaId: quem.conversaId, remarcacoes: 0 }
    if (porqueNaoMarca(ag, b.agendamentos, r, agora)) return listar(opcoesParaConversa(horariosLivres(ag, b.agendamentos, { servicoId: e.servicoId }, agora)), 'Esse horário acabou de ser ocupado. Os próximos são:', e)
    return { textos: [`Segurei por ${ag.seguraMin} minutos: ${nomeServico(ag, r.servicoId)}, ${frase(r)}. Posso confirmar?`], ferramentas: ['marcar_horario'], porque: 'Horário reservado enquanto a pessoa confirma', estado: { ...e, passo: 'confirmar', reservaId: r.id }, mudar: (x) => ({ ...x, agendamentos: [...x.agendamentos, r] }) }
  }

  const remarcando = e.remarcando || /remarcar/.test(t)
  const servico = ag.servicos.find((s) => t.includes(limpar(s.nome))) ?? ag.servicos.find((s) => limpar(s.nome).split(' ').some((p) => p.length > 3 && t.includes(p))) ?? ag.servicos.find((s) => s.id === (e.servicoId ?? (remarcando ? meu?.servicoId : undefined))) ?? (ag.servicos.length === 1 ? ag.servicos[0] : undefined)
  if (!servico) return { textos: [`Qual serviço você quer? Temos ${ag.servicos.map((s) => s.nome).join(', ')}.`], ferramentas: ['consultar_agenda'], porque: 'Falta saber o serviço', estado: { ...e, passo: 'servico', remarcando } }
  const quando = entenderQuando(texto, agora)
  const profissional = ag.profissionais.find((p) => limpar(p.nome).split(' ').some((n) => n.length > 3 && t.includes(n)))
  const base = { servicoId: servico.id, profissionalId: profissional?.id }
  const doDia = horariosLivres(ag, b.agendamentos, { ...base, de: quando.data, ate: quando.data, periodo: quando.periodo }, agora)
  const naHora = quando.hora ? doDia.filter((h) => h.inicio.slice(11) === quando.hora) : []
  const depois = { ...e, servicoId: servico.id, remarcando }
  if (naHora.length) return listar(naHora.slice(0, 1), 'Tem, sim:', depois)
  if (quando.data && doDia.length) return listar(opcoesParaConversa(doDia), quando.hora ? 'Nesse horário não tem mais. No mesmo dia tem:' : 'Nesse dia tem:', depois)
  const proximos = opcoesParaConversa(horariosLivres(ag, b.agendamentos, { ...base, de: quando.data, periodo: quando.periodo }, agora))
  if (!proximos.length) return { textos: ['Não achei horário livre nos próximos dias. Vou te colocar na lista de espera e chamar uma pessoa.'], motivo: 'nao_soube', ferramentas: ['consultar_agenda', 'chamar_pessoa'], porque: 'Sem vaga: vai para a lista de espera' }
  return listar(proximos, quando.data ? 'Nesse dia não tem mais horário. Os próximos são:' : `Para ${servico.nome.toLowerCase()}, os próximos horários são:`, depois)
}

function escolher(opcoes: HorarioLivre[], t: string, texto: string, agora: string): HorarioLivre | undefined {
  const n = t.match(/^\s*(?:o |a |opcao )?(\d)\b(?!\s*[:h/])/)
  if (n) return opcoes[Number(n[1]) - 1]
  const ordinal = ['primeir', 'segund', 'terceir'].findIndex((o) => new RegExp(`\\b${o}[oa]\\b`).test(t) && !/feira/.test(t))
  if (ordinal >= 0) return opcoes[ordinal]
  if (opcoes.length === 1 && SIM.test(t)) return opcoes[0]
  const q = entenderQuando(texto, agora)
  const bate = opcoes.filter((h) => (!q.data || h.inicio.startsWith(q.data)) && (!q.hora || h.inicio.slice(11) === q.hora))
  return (q.data || q.hora) && bate.length === 1 ? bate[0] : undefined
}

// ---------------------------------------------------------------------
// Testes antes de publicar
// ---------------------------------------------------------------------
export interface LinhaTeste { caso: CasoTeste; certo: boolean; resposta: string; porque: string }

export function rodarTestes(b: Banco, agente: Agente, cfg: ConfigAgente, casos: CasoTeste[]): LinhaTeste[] {
  const solto = { ...agente, status: 'teste' as const, limiteGasto: 0 } // o teste mede a versão, não o gasto do mês
  return casos.map((caso) => {
    const r = responder(b, solto, cfg, { avisou: true }, caso.pergunta)
    const texto = r.textos.join('\n')
    const falta = caso.deve.filter((p) => !limpar(texto).includes(limpar(p)))
    const agendou = r.ferramentas.includes('consultar_agenda') && r.resultado === 'respondida'
    const tipo = caso.espera === 'responder' ? r.resultado === 'respondida' : caso.espera === 'transferir' ? r.resultado === 'transferida' : caso.espera === 'recusar' ? r.resultado === 'recusada' : agendou
    return { caso, certo: tipo && falta.length === 0, resposta: texto, porque: !tipo ? { responder: 'Devia responder com a base', transferir: 'Devia chamar uma pessoa', recusar: 'Devia recusar', agendar: 'Devia oferecer horários da agenda' }[caso.espera] : falta.length ? `Faltou dizer: ${falta.join(', ')}` : r.porque }
  })
}
export const placar = (l: LinhaTeste[]) => ({ certos: l.filter((x) => x.certo).length, total: l.length })
