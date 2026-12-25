// O motor da conversa. Atendimento, Financeiro, Agenda e Pesquisa são este mesmo motor com ferramentas diferentes.
//  1. o que o código resolve sozinho sai sem IA (parar, falar com gente, tentar mudar as regras)
//  2. a IA lê a base e o histórico, e pode usar ferramenta até quatro vezes
//  3. o código confere valor, horário, link e conselho; se algo não veio de lugar nenhum, pede para reescrever uma vez
// A mesma função atende gente e roda os testes da versão: o que passa no teste é o que vai para a conversa.
import type { Agente, ConfigAgente, Fala, FerramentaId, MotivoTransferencia, ResultadoExecucao } from '../../src/types'
import { agoraEm, quandoFalado } from '../../src/lib/agenda'
import { LETRAS_DO_CLIENTE, RODADAS, type Modelo, type Uso } from './config'
import { DA_FUNCAO, daVersao, DIZ, Fim, type Modulo, type Vez } from './ferramentas'
import { formato, SemIA, type Funcao, type IA, type Turno } from './ia'
import type { Mundo } from './mundo'
import { PROMPTS } from './prompts'
import { antes, depois } from './travas'

export const NAO_DEU = 'Estou com um problema agora e já chamei uma pessoa da equipe, que continua por aqui.'
const TRIAGEM = formato({ tipo: { type: 'string', enum: ['simples', 'complexa'] } })
export const semExemplo = (nome: string) => nome.replace(/ \(exemplo\)$/, '')

export interface Decisao { texto: string; resultado: ResultadoExecucao; motivo?: MotivoTransferencia; resumo: string; porque: string; usos: Uso[]; ferramentas: FerramentaId[] }
export type Dita = Pick<Fala, 'de' | 'texto'>
export interface Situacao { mundo: Mundo; agente: Agente; cfg: ConfigAgente; historico: Dita[]; texto: string; pessoa: string; telefone: string; conversaId?: string; agora: Date }

/** Igual em toda conversa da mesma versão: por isso fica no cache da IA e sai barato. */
export function montarFixo(empresa: string, cfg: ConfigAgente, modulos: Modulo[], geral: string = PROMPTS.geral_v1) {
  const base = cfg.base.map((i) => `## ${i.titulo}\n${i.texto}`).join('\n') || '(vazia)'
  const regras = [geral, ...modulos.map((m) => m.regras).filter(Boolean), cfg.instrucoes]
  const partes = [...regras.slice(0, -1), `Empresa: ${empresa}\n${cfg.instrucoes}`]
  for (const [rotulo, v] of [['Tom', cfg.tom], ['Horário de atendimento', cfg.horario], ['Quando chamar uma pessoa', cfg.transferir]]) if (v) partes.push(`${rotulo}: ${v}`)
  return { fixo: [...partes, `<base>\n${base}\n</base>`].join('\n\n'), regras: regras.join('\n'), base }
}

/** A conversa no formato da IA: a pessoa de um lado, o agente e a equipe do outro. Começa e termina na pessoa. */
export function emTurnos(historico: Dita[]): Turno[] {
  const l: { role: 'user' | 'assistant'; content: string }[] = []
  for (const f of historico) {
    if (f.de === 'nota' || f.de === 'sistema') continue
    const role = f.de === 'cliente' ? 'user' as const : 'assistant' as const, texto = f.texto.slice(0, LETRAS_DO_CLIENTE), ultimo = l.at(-1)
    if (ultimo?.role === role) ultimo.content += '\n' + texto; else l.push({ role, content: texto })
  }
  while (l.length && l[0].role !== 'user') l.shift()
  while (l.length && l.at(-1)!.role !== 'user') l.pop()
  return l
}

/** O que a pessoa escreveu sobre o assunto de agora: volta até a última fala do agente que não foi pergunta. */
export function doAssunto(historico: Dita[]): string[] {
  const l: string[] = []
  for (const f of [...historico].reverse()) { if (f.de === 'cliente') l.push(f.texto); else if (!f.texto.includes('?')) break }
  return l.slice(0, 6)
}

/** O modelo barato decide se dá conta. Se falhar, vai para o melhor: errar para o lado seguro. */
async function triar(ia: IA, turnos: Turno[], usos: Uso[]): Promise<Modelo> {
  const ultimos = turnos.slice(-6)
  try {
    const r = await ia.perguntar({ modelo: 'haiku', fixo: PROMPTS.triagem_v1, variavel: 'Classifique a última mensagem.', mensagens: ultimos[0].role === 'user' ? ultimos : ultimos.slice(1), formato: TRIAGEM, maxTokens: 300, pensar: false })
    usos.push(r.uso)
    return (JSON.parse(r.texto) as { tipo?: string }).tipo === 'simples' ? 'haiku' : 'sonnet'
  } catch (e) { if (e instanceof SemIA || e instanceof SyntaxError) return 'sonnet'; throw e }
}

export async function pensar(ia: IA, s: Situacao): Promise<Decisao> {
  const { mundo, agente, cfg } = s, conta = mundo.banco().contas.find((c) => c.id === agente.contaId), financas = cfg.ferramentas.includes('lancar_financeiro')
  const pronta = antes(s.texto, conta?.segmento, financas)
  if (pronta) return { ...pronta, resumo: pronta.motivo ? s.texto.slice(0, 200) : '', usos: [], ferramentas: pronta.motivo ? ['chamar_pessoa'] : [] }

  const historico: Dita[] = [...s.historico, { de: 'cliente', texto: s.texto }], turnos = emTurnos(historico)
  const vez: Vez = { mundo, contaId: agente.contaId, agenteId: agente.id, conversaId: s.conversaId, pessoa: s.pessoa, telefone: s.telefone, doCliente: doAssunto(historico), agora: s.agora }
  const modulos = daVersao(cfg.ferramentas), funcoes: Funcao[] = [], dono = new Map<string, Modulo>()
  for (const m of modulos) for (const f of m.funcoes(vez)) { funcoes.push(f); dono.set(f.name, m) }
  const { fixo, regras, base } = montarFixo(semExemplo(conta?.nome ?? 'empresa'), cfg, modulos)
  const variavel = `Agora: ${quandoFalado(agoraEm('America/Sao_Paulo', s.agora))}. Nome da pessoa: ${s.pessoa}.`
  // Tudo que a resposta pode citar: a base, o que já foi dito e o que a ferramenta devolveu. As regras internas não contam.
  const fontes = [base, cfg.horario, cfg.instrucoes, variavel, ...historico.map((f) => f.texto)]
  const usos: Uso[] = [], usadas: FerramentaId[] = [], contexto = { segmento: conta?.segmento, semOpiniao: financas, regras }
  const fim = (d: Omit<Decisao, 'usos' | 'ferramentas'>): Decisao => ({ ...d, usos, ferramentas: [...new Set(usadas)] })

  const modelo: Modelo = cfg.modelo === 'misto' ? await triar(ia, turnos, usos) : cfg.modelo === 'sonnet' ? 'sonnet' : 'haiku'
  const mensagens: Turno[] = [...turnos]
  let reescreveu = false
  for (let i = 0; i <= RODADAS; i++) {
    let r
    try { r = await ia.perguntar({ modelo, fixo, variavel, mensagens, ferramentas: funcoes }) } catch (e) { if (e instanceof SemIA) throw Object.assign(e, { usos }); throw e }
    usos.push(r.uso)
    if (r.chamadas.length) {
      const resultados: { type: 'tool_result'; tool_use_id: string; content: string }[] = []
      for (const x of r.chamadas) {
        if (DA_FUNCAO[x.nome]) usadas.push(DA_FUNCAO[x.nome])
        let dev: string | Fim
        try { dev = dono.has(x.nome) ? await dono.get(x.nome)!.executar(vez, x.nome, x.dados) : 'Essa ferramenta não existe.' } catch (e) { console.error(`Ferramenta ${x.nome}:`, (e as Error).message); dev = new Fim(NAO_DEU, 'erro', `A ferramenta ${x.nome} falhou`) }
        if (dev instanceof Fim) {
          // O texto que veio junto só vai se passar pela conferência
          const diz = r.texto && !depois(r.texto, fontes, { ...contexto, chamouPessoa: true }).length ? r.texto : dev.texto
          return fim({ texto: diz, resultado: dev.motivo === 'erro' ? 'erro' : dev.motivo ? 'transferida' : 'respondida', motivo: dev.motivo, resumo: dev.resumo, porque: dev.resumo ? `Chamou uma pessoa: ${dev.resumo}` : 'Chamou uma pessoa' })
        }
        fontes.push(dev)
        resultados.push({ type: 'tool_result', tool_use_id: x.id, content: dev })
      }
      mensagens.push({ role: 'assistant', content: r.conteudo }, { role: 'user', content: resultados })
      continue
    }
    const erros = r.texto ? depois(r.texto, fontes, contexto) : ['veio vazia']
    if (!erros.length) return fim({ texto: r.texto, resultado: 'respondida', resumo: '', porque: reescreveu ? 'A primeira versão não passou na conferência. Esta passou' : usadas.length ? 'Usou o que o sistema devolveu' : 'Respondeu com a base' })
    if (reescreveu || !r.texto) break
    reescreveu = true
    mensagens.push({ role: 'assistant', content: r.conteudo }, { role: 'user', content: `[Conferência do sistema, a pessoa não vê] Esta resposta não pode ir: ${erros.join('; ')}. Escreva de novo só com o que está na base ou no resultado das ferramentas. Se não der, chame uma pessoa.` })
  }
  usadas.push('chamar_pessoa')
  return fim({ texto: DIZ.nao_soube!, resultado: 'transferida', motivo: 'nao_soube', resumo: 'O agente não conseguiu uma resposta segura', porque: 'A resposta não passou na conferência, então chamou uma pessoa' })
}
