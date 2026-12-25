// A conversa com o modelo de IA. Só este arquivo conhece a biblioteca da Anthropic; o resto do código não sabe quem responde.
// `Claude` chama a IA de verdade e gasta. `Simulada` segue um roteiro, não gasta nada e é usada nos testes.
import Anthropic from '@anthropic-ai/sdk'
import { LETRAS_DO_PEDIDO, MODELOS, SEMPRE_PENSA, type Modelo, type Uso } from './config'

/** A IA não respondeu, recusou ou devolveu algo que não dá para usar. O texto nunca leva dado de cliente. */
export class SemIA extends Error {}

export type Bloco = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: unknown } | { type: 'tool_result'; tool_use_id: string; content: string }
export interface Turno { role: 'user' | 'assistant'; content: string | unknown[] }
export interface Funcao { name: string; description: string; strict: true; input_schema: { type: 'object'; properties: Record<string, unknown>; required: string[]; additionalProperties: false } }
export interface Chamada { id: string; nome: string; dados: Record<string, unknown> }
export interface RespostaIA { texto: string; chamadas: Chamada[]; uso: Uso; conteudo: unknown[] } // "conteudo" volta inteiro na próxima rodada, sem mexer
export interface PedidoIA {
  modelo: Modelo
  fixo: string // regras, instruções e base: igual em toda conversa, fica no cache
  variavel: string // data, nome da pessoa: muda sempre, vem depois
  mensagens: Turno[]
  ferramentas?: Funcao[]
  formato?: object // quando a resposta precisa vir em campos
  maxTokens?: number
  esforco?: 'low' | 'medium'
  pensar?: boolean
}
export interface IA { perguntar(p: PedidoIA): Promise<RespostaIA> }

export const formato = (campos: Record<string, unknown>) => ({ type: 'object', properties: campos, required: Object.keys(campos), additionalProperties: false })

export class Claude implements IA {
  private cliente: Anthropic
  constructor(chave: string, endereco?: string) { this.cliente = new Anthropic({ apiKey: chave, authToken: null, maxRetries: 2, timeout: 60_000, logLevel: 'off', ...(endereco ? { baseURL: endereco } : {}) }) }

  /** Confere se a chave vale, sem gastar nada: só pede a lista de modelos. */
  async conferir(): Promise<string[]> {
    try { const l = await this.cliente.models.list({ limit: 50 }); return l.data.map((m) => m.id) } catch (e) { throw new SemIA(porque(e)) }
  }

  async perguntar(p: PedidoIA): Promise<RespostaIA> {
    if (p.fixo.length + p.variavel.length + p.mensagens.reduce((s, m) => s + JSON.stringify(m.content).length, 0) > LETRAS_DO_PEDIDO) throw new SemIA('Pedido grande demais: confira o tamanho da base')
    let r: Anthropic.Message
    try {
      r = await this.cliente.messages.create({
        model: MODELOS[p.modelo], max_tokens: p.maxTokens ?? 2000, messages: p.mensagens as Anthropic.MessageParam[],
        system: [{ type: 'text', text: p.fixo, cache_control: { type: 'ephemeral' } }, { type: 'text', text: p.variavel }],
        output_config: { effort: p.esforco ?? 'low', ...(p.formato ? { format: { type: 'json_schema' as const, schema: p.formato as Record<string, unknown> } } : {}) },
        ...(p.ferramentas?.length ? { tools: p.ferramentas as Anthropic.Tool[] } : {}),
        ...(p.pensar === false && !SEMPRE_PENSA.has(p.modelo) ? { thinking: { type: 'disabled' as const } } : {}),
      })
    } catch (e) { throw new SemIA(porque(e)) }
    // Cortada, recusada ou fora do formato: não dá para usar pela metade
    if (!['end_turn', 'tool_use', 'stop_sequence'].includes(r.stop_reason ?? '')) throw new SemIA(`A IA parou por ${r.stop_reason}`)
    const lido = r.usage.cache_read_input_tokens ?? 0, gravado = r.usage.cache_creation_input_tokens ?? 0
    return {
      texto: r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim(),
      chamadas: r.content.flatMap((b) => (b.type === 'tool_use' ? [{ id: b.id, nome: b.name, dados: b.input as Record<string, unknown> }] : [])),
      uso: { modelo: p.modelo, entrada: r.usage.input_tokens + lido + gravado, cache: lido, gravado, saida: r.usage.output_tokens }, conteudo: r.content,
    }
  }
}

/** O motivo em português, para quem cuida do sistema. Sem o texto da API, que pode citar a conversa. */
export function porque(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'A chave da IA não foi aceita. Confira em Conexões.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'Esta chave não tem permissão para usar este modelo.'
  if (e instanceof Anthropic.NotFoundError) return 'O modelo configurado não existe nesta conta.'
  if (e instanceof Anthropic.RateLimitError) return 'A Anthropic pediu para esperar: muitos pedidos agora.'
  if (e instanceof Anthropic.BadRequestError) return /credit balance|billing/i.test(e.message) ? 'Acabou o crédito na Anthropic.' : 'A IA não aceitou o pedido.'
  if (e instanceof Anthropic.APIConnectionError) return 'Sem ligação com a Anthropic. Confira a internet.'
  if (e instanceof Anthropic.APIError) return `A Anthropic respondeu com erro ${e.status ?? ''}.`.replace(' .', '.')
  return 'A IA não respondeu.'
}

export type Passo = string | [nome: string, dados: Record<string, unknown>][] | Error | ((p: PedidoIA) => string | [string, Record<string, unknown>][] | Error)
export class Simulada implements IA {
  pedidos: PedidoIA[] = []
  private roteiro: Passo[]
  constructor(...roteiro: Passo[]) { this.roteiro = roteiro }
  proximos(...p: Passo[]) { this.roteiro = p }
  async perguntar(p: PedidoIA): Promise<RespostaIA> {
    this.pedidos.push(p)
    let passo = this.roteiro.shift()
    if (passo === undefined) throw new Error('O roteiro acabou: o agente chamou a IA mais vezes do que devia')
    if (typeof passo === 'function') passo = passo(p)
    if (passo instanceof Error) throw passo
    const uso: Uso = { modelo: p.modelo, entrada: 2000, cache: 1500, gravado: 0, saida: 100 }
    if (typeof passo === 'string') return { texto: passo, chamadas: [], uso, conteudo: [{ type: 'text', text: passo }] }
    const chamadas = passo.map(([nome, dados], i) => ({ id: `c${this.pedidos.length}-${i}`, nome, dados }))
    return { texto: '', chamadas, uso, conteudo: chamadas.map((c) => ({ type: 'tool_use', id: c.id, name: c.nome, input: c.dados })) }
  }
}
