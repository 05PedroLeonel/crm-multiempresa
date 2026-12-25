// O que o agente sabe fazer além de conversar. A IA pede; quem confere, calcula e grava é este código.
// Cada ferramenta tem as regras que entram na instrução, as funções que a IA enxerga e `executar`,
// que devolve um texto para a IA ler ou um `Fim`, que encerra a vez do agente.
import type { Agenda, Agendamento, Banco, Conversa, FerramentaId, FormaPagamento, LancamentoCaixa, MotivoTransferencia } from '../../src/types'
import { agoraEm, horariosLivres, ocupa, podeCancelarSozinho, porqueNaoMarca, quandoFalado, somarMin } from '../../src/lib/agenda'
import { novoId } from '../../src/lib/datas'
import { limpar } from '../../src/lib/texto'
import type { Funcao } from './ia'
import type { Mundo } from './mundo'
import { PROMPTS } from './prompts'
import { centavos, numeros } from './travas'

export class Fim {
  texto: string
  motivo?: MotivoTransferencia // preenchido = passou para uma pessoa
  resumo: string
  constructor(texto: string, motivo?: MotivoTransferencia, resumo = '') { this.texto = texto; this.motivo = motivo; this.resumo = resumo }
}
export interface Vez {
  mundo: Mundo
  contaId: string
  agenteId: string
  conversaId?: string
  pessoa: string
  telefone: string
  doCliente: string[] // o que a pessoa escreveu nas últimas mensagens
  agora: Date
}
interface Modulo { regras: string; funcoes(v: Vez): Funcao[]; executar(v: Vez, nome: string, dados: Record<string, unknown>): Promise<string | Fim> }

// Todos os campos são obrigatórios. O que pode faltar aceita null, para a IA dizer que não sabe em vez de inventar.
const funcao = (name: string, description: string, properties: Record<string, unknown>): Funcao => ({ name, description, strict: true, input_schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } })
const texto = (description: string) => ({ type: 'string', description })
const talvez = (description: string) => ({ type: ['string', 'null'], description })
const opcao = (description: string, ...l: string[]) => ({ type: 'string', enum: l, description })
const t = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const FUSO = 'America/Sao_Paulo'
const curta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`

// ---------------------------------------------------------------------
// Passar para uma pessoa. Sempre ligada.
// ---------------------------------------------------------------------
export const DIZ: Partial<Record<MotivoTransferencia, string>> = {
  nao_soube: 'Essa informação eu não tenho. Já chamei uma pessoa da equipe, que continua por aqui.', pediu_pessoa: 'Claro. Já chamei alguém da equipe, que continua por aqui.',
  assunto_sensivel: 'Esse assunto precisa de uma pessoa da equipe. Já chamei alguém.', reclamacao: 'Sinto muito por isso. Já chamei uma pessoa da equipe.',
}
const pessoa: Modulo = {
  regras: '',
  funcoes: () => [funcao('chamar_pessoa', 'Passa a conversa para uma pessoa da equipe e encerra a sua vez. Use quando a resposta não está na base, quando a pessoa pedir ou quando o assunto for sensível.', {
    motivo: opcao('Por que passar', ...Object.keys(DIZ)), resumo: texto('O que a pessoa quer, em uma frase, para quem vai assumir') })],
  executar: async (_, __, d) => { const m = (t(d.motivo) in DIZ ? t(d.motivo) : 'nao_soube') as MotivoTransferencia; return new Fim(DIZ[m]!, m, t(d.resumo).slice(0, 500)) },
}

// ---------------------------------------------------------------------
// Agenda: quem calcula horário livre, segura e marca é o sistema (lib/agenda.ts). A IA nunca vê código interno.
// ---------------------------------------------------------------------
const agendaDe = (b: Banco, contaId: string): Agenda | undefined => b.agendas.find((a) => a.contaId === contaId)
const FORA = 'A agenda está fora do ar agora, então não vou prometer horário. Anotei o seu pedido e já chamei uma pessoa.'
/** O horário que esta pessoa segurou ou marcou: pela conversa ou, no WhatsApp, pelo telefone. */
const meus = (b: Banco, v: Vez, agora: string) => b.agendamentos.filter((a) => a.contaId === v.contaId && a.fim > agora && ocupa(a, agora) && ['reservado', 'marcado', 'confirmado'].includes(a.status) && ((!!v.conversaId && a.conversaId === v.conversaId) || (v.telefone.length >= 8 && a.telefone === v.telefone)))

const agenda: Modulo = {
  regras: PROMPTS.agenda_v1,
  funcoes: (v) => {
    const a = agendaDe(v.mundo.banco(), v.contaId), hoje = agoraEm(a?.fuso ?? FUSO, v.agora).slice(0, 10)
    const servico = opcao('O serviço que a pessoa quer', ...(a?.servicos.length ? a.servicos.map((s) => s.nome) : ['nenhum']))
    return [
      funcao('ver_horarios', 'Horários livres, calculados pelo sistema. Só ofereça o que vier daqui.', { servico, de: talvez(`Primeiro dia, AAAA-MM-DD. Hoje é ${hoje}. null = a partir de hoje`), ate: talvez('Último dia, ou null'), periodo: opcao('Parte do dia', 'manha', 'tarde', 'qualquer'), profissional: talvez('Nome, se a pessoa pediu alguém. null = qualquer um') }),
      funcao('segurar_horario', 'Reserva por alguns minutos o horário que a pessoa escolheu. Depois repita serviço, profissional e data completa e peça para ela confirmar.', { servico, profissional: texto('O nome que veio em ver_horarios'), dia: texto('AAAA-MM-DD'), hora: texto('HH:MM') }),
      funcao('confirmar_horario', 'Confirma o horário que está segurado para esta pessoa. Só depois que ela disser que sim.', {}),
      funcao('cancelar_horario', 'Cancela um horário marcado desta pessoa.', { dia: texto('AAAA-MM-DD'), hora: texto('HH:MM') }),
    ]
  },
  executar: async (v, nome, d) => {
    const b = v.mundo.banco(), a = agendaDe(b, v.contaId)
    if (!a || a.foraDoAr) return new Fim(FORA, 'erro', 'Agenda fora do ar')
    const agora = agoraEm(a.fuso, v.agora), servico = a.servicos.find((s) => s.nome === d.servico)
    const prof = t(d.profissional) ? a.profissionais.find((p) => limpar(p.nome).includes(limpar(t(d.profissional)))) : undefined
    const fala = (x: Pick<Agendamento, 'servicoId' | 'profissionalId' | 'inicio'>) => `${a.servicos.find((s) => s.id === x.servicoId)?.nome}, ${quandoFalado(x.inicio)}, com ${a.profissionais.find((p) => p.id === x.profissionalId)?.nome}`
    const diaHora = () => { const w = `${t(d.dia)}T${t(d.hora).padStart(5, '0')}`; return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(w) ? w : null }
    const dia = (x: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(t(x)) ? t(x) : undefined)

    if (nome === 'ver_horarios') {
      if (!servico) return `Esse serviço não existe. Os que existem: ${a.servicos.map((s) => s.nome).join(', ')}.`
      if (t(d.profissional) && !prof) return `Não há profissional com esse nome. Os que existem: ${a.profissionais.map((p) => p.nome).join(', ')}.`
      const livres = horariosLivres(a, b.agendamentos, { servicoId: servico.id, de: dia(d.de), ate: dia(d.ate), profissionalId: prof?.id, periodo: ['manha', 'tarde'].includes(t(d.periodo)) ? t(d.periodo) as 'manha' : 'qualquer' }, agora, 60)
      if (!livres.length) return 'Nenhum horário livre nesse período. Ofereça procurar em outro dia.'
      // Poucos por dia e espalhados, para a conversa não virar uma tabela
      const porDia = new Map<string, typeof livres>()
      for (const h of livres) { const l = porDia.get(h.inicio.slice(0, 10)) ?? []; if (l.length < 4 && !l.some((y) => y.inicio === h.inicio)) porDia.set(h.inicio.slice(0, 10), [...l, h]) }
      return `Livres:\n${[...porDia.values()].flat().slice(0, 12).map((h) => `- ${quandoFalado(h.inicio)}, com ${a.profissionais.find((p) => p.id === h.profissionalId)?.nome} (dia ${h.inicio.slice(0, 10)}, hora ${h.inicio.slice(11)})`).join('\n')}`
    }
    if (nome === 'segurar_horario') {
      const inicio = diaHora()
      if (!servico || !prof || !inicio) return 'Diga o serviço, o nome do profissional, o dia e a hora como vieram em ver_horarios.'
      const x: Agendamento = { id: novoId('hr'), contaId: v.contaId, servicoId: servico.id, profissionalId: prof.id, pessoa: v.pessoa, telefone: v.telefone, inicio, fim: somarMin(inicio, servico.duracaoMin), status: 'reservado', seguraAte: somarMin(agora, a.seguraMin), origem: 'agente', criadoEm: agora, conversaId: v.conversaId ?? 'ensaio', remarcacoes: 0 }
      const nao = await v.mundo.gravar((y) => {
        // Uma pessoa segura um horário por vez: o anterior volta a ficar livre
        const soltos = y.agendamentos.map((h) => (h.status === 'reservado' && h.conversaId === x.conversaId ? { ...h, seguraAte: agora } : h))
        const porque = porqueNaoMarca(agendaDe(y, v.contaId)!, soltos, x, agora)
        return porque ? { banco: y, resposta: porque } : { banco: { ...y, agendamentos: [...soltos, x] }, resposta: null }
      })
      return nao ? `Não segurou: ${nao} Consulte os horários de novo e ofereça outro.` : `Segurado até ${x.seguraAte!.slice(11)}: ${fala(x)}. Repita estes dados e pergunte se pode confirmar.`
    }
    const minha: Vez = { ...v, conversaId: v.conversaId ?? 'ensaio' }
    if (nome === 'confirmar_horario') {
      return v.mundo.gravar((y) => {
        const h = meus(y, minha, agora).find((x) => x.status === 'reservado')
        if (!h) return { banco: y, resposta: 'Não há horário segurado para esta pessoa. Consulte os horários de novo.' }
        const porque = porqueNaoMarca(agendaDe(y, v.contaId)!, y.agendamentos, h, agora)
        if (porque) return { banco: y, resposta: `Não marcou: ${porque} Ofereça outro.` }
        return { banco: { ...y, agendamentos: y.agendamentos.map((x) => (x.id === h.id ? { ...x, status: 'marcado', seguraAte: undefined } : x)), conversas: y.conversas.map((c) => (c.id === v.conversaId ? { ...c, agendamentoId: h.id } : c)) }, resposta: `Marcado: ${fala(h)}. ${a.politica}`.trim() }
      })
    }
    if (nome === 'cancelar_horario') {
      const w = diaHora()
      return v.mundo.gravar<string | Fim>((y) => {
        const l = meus(y, minha, agora).filter((x) => x.status !== 'reservado'), h = l.find((x) => x.inicio === w)
        if (!h) return { banco: y, resposta: `Esta pessoa não tem horário marcado nesse dia e hora. Os dela: ${l.map(fala).join('; ') || 'nenhum'}.` }
        if (!podeCancelarSozinho(a, h, agora)) return { banco: y, resposta: new Fim('Já passou o prazo para cancelar por aqui. Chamei uma pessoa da equipe para ver isso com você.', 'pediu_pessoa', `Quer cancelar fora do prazo: ${fala(h)}`) }
        return { banco: { ...y, agendamentos: y.agendamentos.map((x) => (x.id === h.id ? { ...x, status: 'cancelado' } : x)) }, resposta: `Cancelado: ${fala(h)}.` }
      })
    }
    return 'Essa ferramenta não existe.'
  },
}

// ---------------------------------------------------------------------
// Financeiro: a IA entende a frase, o código confere e soma. Se a pessoa não disse o valor, o dia ou a forma, ele pergunta.
// ---------------------------------------------------------------------
const FORMAS: Record<FormaPagamento, { nome: string; disse: RegExp }> = {
  pix: { nome: 'Pix', disse: /\bpix\b/ }, debito: { nome: 'débito', disse: /debito/ }, credito: { nome: 'crédito', disse: /credito|cartao/ }, dinheiro: { nome: 'dinheiro', disse: /dinheiro|especie/ },
  boleto: { nome: 'boleto', disse: /boleto/ }, outra: { nome: 'outra forma', disse: /transferencia|\bted\b|cheque|vale|deposito/ },
}
export const NOME_FORMA = (f: FormaPagamento) => FORMAS[f].nome
const DISSE_O_DIA = /\b(hoje|ontem|anteontem|agora|dia \d{1,2}|\d{1,2}\/\d{1,2}|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/
const reais = (c: number) => `${c < 0 ? '-' : ''}${(Math.abs(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')}`
const linha = (x: LancamentoCaixa) => `nº ${x.numero}: ${x.tipo} de ${reais(x.centavos)} em ${x.categoria}, ${FORMAS[x.forma].nome}, ${curta(x.dia)}${x.descricao ? ` (${x.descricao})` : ''}`
const vivos = (b: Banco, v: Vez) => b.caixa.filter((x) => x.contaId === v.contaId && x.agenteId === v.agenteId && !x.apagadoEm)
function resumo(l: LancamentoCaixa[], de: string, ate: string, categoria?: string) {
  const dentro = l.filter((x) => x.dia >= de && x.dia <= ate && (!categoria || limpar(x.categoria) === limpar(categoria)))
  const soma = (tipo: LancamentoCaixa['tipo']) => dentro.filter((x) => x.tipo === tipo).reduce((s, x) => s + x.centavos, 0)
  const cats = new Map<string, number>()
  for (const x of dentro) if (x.tipo === 'gasto') cats.set(x.categoria, (cats.get(x.categoria) ?? 0) + x.centavos)
  const lista = [...cats].sort((x, y) => y[1] - x[1]).map(([c, n]) => `${c} ${reais(n)}`).join('; ')
  return { dentro, texto: `De ${curta(de).slice(0, 5)} a ${curta(ate).slice(0, 5)}: entradas ${reais(soma('entrada'))}, gastos ${reais(soma('gasto'))}, saldo ${reais(soma('entrada') - soma('gasto'))}.${lista ? ` Gastos por categoria: ${lista}.` : ''}` }
}
const caixa: Modulo = {
  regras: PROMPTS.caixa_v1,
  funcoes: (v) => {
    const dia = `AAAA-MM-DD. Hoje é ${agoraEm(FUSO, v.agora).slice(0, 10)}`, numero = { type: 'integer', description: 'O número do lançamento, que aparece no extrato' }
    const nulo = (...l: string[]) => ({ type: ['string', 'null'], enum: [...l, null] })
    return [
      funcao('anotar', 'Anota entradas ou gastos que a pessoa contou. Só chame com valor, dia e forma ditos por ela. Se faltar algum, pergunte antes.', {
        itens: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['tipo', 'valor', 'categoria', 'descricao', 'forma', 'dia'], properties: { tipo: opcao('Entrou ou saiu dinheiro', 'entrada', 'gasto'), valor: texto('Em reais, com ponto: 45.90'), categoria: texto('Ex.: Mercado, Aluguel, Transporte, Vendas'), descricao: texto('Curta. Pode ficar vazia'), forma: opcao('Como foi pago', ...Object.keys(FORMAS)), dia: texto(dia) } } },
        e_outro: { type: 'boolean', description: 'true só se a pessoa confirmou que não é o mesmo lançamento já anotado' } }),
      funcao('ver_extrato', 'Entradas, gastos e saldo de um período, somados pelo sistema.', { de: talvez(`${dia}. null = começo do mês`), ate: talvez(`${dia}. null = hoje`), categoria: talvez('null = todas') }),
      funcao('corrigir', 'Muda um lançamento que já existe. Nunca apague e anote de novo.', { numero, valor: talvez('Novo valor, ou null'), categoria: talvez('Nova categoria, ou null'), forma: nulo(...Object.keys(FORMAS)), dia: talvez('Novo dia, ou null'), tipo: nulo('entrada', 'gasto') }),
      funcao('apagar', 'Apaga um lançamento, quando a pessoa pedir.', { numero }),
    ]
  },
  executar: async (v, nome, d) => {
    const disse = limpar(v.doCliente.join('\n')), ditos = numeros(v.doCliente.join('\n')), hoje = agoraEm(FUSO, v.agora).slice(0, 10)
    const valor = (x: unknown) => { const c = centavos(t(x).replace(/^r\$\s*/i, '')); return Number.isFinite(c) && c > 0 ? c : null }
    const dia = (x: unknown) => { const s = t(x); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null }
    const doMes = (b: Banco) => resumo(vivos(b, v), hoje.slice(0, 8) + '01', hoje).texto
    if (nome === 'anotar') {
      const itens = (Array.isArray(d.itens) ? d.itens : []) as Record<string, unknown>[], faltas = new Set<string>()
      if (!itens.length || itens.length > 20) return 'Não entendi o que anotar. Pergunte de novo.'
      const lidos = itens.map((x) => ({ tipo: x.tipo === 'entrada' ? 'entrada' as const : 'gasto' as const, centavos: valor(x.valor), categoria: t(x.categoria).slice(0, 40) || 'Outros', descricao: t(x.descricao).slice(0, 120), forma: (Object.hasOwn(FORMAS, t(x.forma)) ? t(x.forma) : 'outra') as FormaPagamento, dia: dia(x.dia) }))
      for (const x of lidos) { if (x.centavos === null || !ditos.has(x.centavos)) faltas.add('o valor'); if (!x.dia || !DISSE_O_DIA.test(disse)) faltas.add('o dia'); if (!FORMAS[x.forma].disse.test(disse)) faltas.add('a forma de pagamento') }
      if (faltas.size) return `Não anotei. A pessoa não disse ${[...faltas].join(' nem ')}. Pergunte, sem presumir.`
      if (lidos.some((x) => x.dia! > hoje)) return 'Não anotei. Esse dia ainda não chegou. Pergunte a data certa.'
      return v.mundo.gravar((b) => {
        const l = vivos(b, v)
        const igual = d.e_outro === true ? undefined : l.find((x) => lidos.some((y) => y.tipo === x.tipo && y.centavos === x.centavos && y.dia === x.dia && limpar(y.categoria) === limpar(x.categoria)))
        if (igual) return { banco: b, resposta: `Não anotei: já existe um igual, ${linha(igual)}. Pergunte se é outro ou se é o mesmo.` }
        const maior = Math.max(0, ...b.caixa.filter((x) => x.contaId === v.contaId).map((x) => x.numero))
        const novos = lidos.map((x, i): LancamentoCaixa => ({ id: novoId('cx'), numero: maior + 1 + i, contaId: v.contaId, agenteId: v.agenteId, conversaId: v.conversaId, tipo: x.tipo, centavos: x.centavos!, categoria: x.categoria, descricao: x.descricao, forma: x.forma, dia: x.dia!, quem: v.pessoa, criadoEm: v.agora.toISOString() }))
        const nb = { ...b, caixa: [...b.caixa, ...novos] }
        return { banco: nb, resposta: `Anotado:\n${novos.map(linha).join('\n')}\n${doMes(nb)}` }
      })
    }
    if (nome === 'ver_extrato') {
      const r = resumo(vivos(v.mundo.banco(), v), dia(d.de) ?? hoje.slice(0, 8) + '01', dia(d.ate) ?? hoje, t(d.categoria) || undefined)
      const ultimos = r.dentro.slice().sort((x, y) => y.dia.localeCompare(x.dia) || y.numero - x.numero).slice(0, 8)
      return `${r.texto}${ultimos.length ? `\nÚltimos:\n${ultimos.map(linha).join('\n')}` : '\nNenhum lançamento no período.'}`
    }
    if (nome === 'corrigir' || nome === 'apagar') {
      const muda: Partial<LancamentoCaixa> = {}
      if (nome === 'corrigir') {
        if (t(d.valor)) { const c = valor(d.valor); if (c === null || !ditos.has(c)) return 'Não corrigi. A pessoa não disse esse valor. Pergunte.'; muda.centavos = c }
        if (t(d.categoria)) muda.categoria = t(d.categoria).slice(0, 40)
        if (Object.hasOwn(FORMAS, t(d.forma))) muda.forma = t(d.forma) as FormaPagamento
        if (dia(d.dia)) muda.dia = dia(d.dia)!
        if (d.tipo === 'entrada' || d.tipo === 'gasto') muda.tipo = d.tipo
        if (!Object.keys(muda).length) return 'Nada para mudar. Pergunte o que está errado.'
      } else muda.apagadoEm = v.agora.toISOString()
      return v.mundo.gravar((b) => {
        const x = vivos(b, v).find((y) => y.numero === d.numero)
        if (!x) return { banco: b, resposta: `Não achei o lançamento nº ${d.numero}. Veja o extrato e confirme qual é.` }
        const novo = { ...x, ...muda }, nb = { ...b, caixa: b.caixa.map((y) => (y.id === x.id ? novo : y)) }
        return { banco: nb, resposta: nome === 'apagar' ? `Apagado: ${linha(x)}. ${doMes(nb)}` : `Corrigido. Antes: ${linha(x)}. Agora: ${linha(novo)}. ${doMes(nb)}` }
      })
    }
    return 'Essa ferramenta não existe.'
  },
}

// ---------------------------------------------------------------------
// Pesquisa: mostra o que o ciclo de pesquisa já separou para esta empresa (pesquisa.ts). A conversa não sai lendo a internet.
// ---------------------------------------------------------------------
const pesquisa: Modulo = {
  regras: PROMPTS.pesquisa_v1,
  funcoes: () => [funcao('ver_novidades', 'Lista o que saiu nas fontes combinadas, com a leitura e a origem.', { dias: { type: 'integer', description: 'Quantos dias para trás. Se a pessoa não disse, 7' }, sobre: talvez('Assunto, em uma ou duas palavras. null = todos') })],
  executar: async (v, _, d) => {
    const desde = v.agora.getTime() - Math.min(90, Math.max(1, Math.round(Number(d.dias)) || 7)) * 86_400_000, sobre = limpar(t(d.sobre))
    const l = v.mundo.banco().achados.filter((x) => x.contaId === v.contaId && x.agenteId === v.agenteId && +new Date(x.quando) >= desde && (!sobre || limpar([x.titulo, x.leitura, ...x.temas].join(' ')).includes(sobre))).sort((x, y) => y.quando.localeCompare(x.quando)).slice(0, 6)
    if (!l.length) return 'Nada de novo nas fontes combinadas. Diga isso, sem preencher com outra coisa.'
    return l.map((x, i) => `${i + 1}. ${x.titulo} (${curta(x.quando).slice(0, 5)}, confiança ${x.confianca})\nPor que importa: ${x.leitura}\nFonte: ${x.fontes.map((f) => `${f.nome} ${f.endereco}`).join('; ')}`).join('\n\n')
  },
}

const TODAS: Partial<Record<FerramentaId, Modulo>> = { chamar_pessoa: pessoa, consultar_agenda: agenda, marcar_horario: agenda, lancar_financeiro: caixa, pesquisar_fontes: pesquisa }
/** O que esta versão usa, sem repetir. A saída para uma pessoa nunca fica de fora. */
export const daVersao = (nomes: FerramentaId[]): Modulo[] => [...new Set([pessoa, ...nomes.flatMap((n) => TODAS[n] ?? [])])]
/** Como cada função aparece no CRM: a pessoa vê "Consultar agenda", não o nome interno. */
export const DA_FUNCAO: Record<string, FerramentaId> = { chamar_pessoa: 'chamar_pessoa', ver_horarios: 'consultar_agenda', segurar_horario: 'marcar_horario', confirmar_horario: 'marcar_horario', cancelar_horario: 'marcar_horario', anotar: 'lancar_financeiro', ver_extrato: 'lancar_financeiro', corrigir: 'lancar_financeiro', apagar: 'lancar_financeiro', ver_novidades: 'pesquisar_fontes' }
export type { Conversa, Modulo }
