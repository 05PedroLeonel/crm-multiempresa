// O único lugar que conhece nome de modelo, preço e limite. Trocar de modelo é mudar aqui ou no .env.
import planosJson from '../../src/data/planos.json'

const M = planosJson.meta.modelos
export type Modelo = 'haiku' | 'sonnet'
export const MODELOS: Record<Modelo, string> = { haiku: process.env.MODELO_RAPIDO || 'claude-haiku-5-5', sonnet: process.env.MODELO_MELHOR || 'claude-sonnet-5-6' }
export const SEMPRE_PENSA = new Set<Modelo>(['sonnet']) // este não aceita desligar o raciocínio
export const DOLAR = planosJson.meta.dolar

export const RODADAS = 4 // quantas vezes o agente pode usar ferramenta antes de responder
export const HISTORICO = 20 // mensagens antigas que ele lê
export const LETRAS_DO_CLIENTE = 4000 // mensagem maior que isso é cortada
export const LETRAS_DA_RESPOSTA = 1200
export const LETRAS_DO_PEDIDO = 240_000 // passou disso, algo está errado: não manda
export const TETO_DIA = 5 // R$ por dia em IA, somando tudo, quando ninguém escolheu outro valor

export interface Uso { modelo: Modelo; entrada: number; cache: number; gravado: number; saida: number } // "entrada" já inclui o que veio do cache
/** Em reais, pelo preço de tabela: guardar no cache custa 25% a mais, ler dele custa uma fração. */
export const custoDe = (usos: Uso[]) => usos.reduce((s, u) => { const p = M[u.modelo]; return s + ((u.entrada - u.cache - u.gravado) * p.in + u.gravado * p.in * 1.25 + u.cache * p.cache + u.saida * p.out) / 1e6 * DOLAR }, 0)
export const somarUsos = (usos: Uso[]) => usos.reduce((s, u) => ({ entrada: s.entrada + u.entrada, cache: s.cache + u.cache, saida: s.saida + u.saida }), { entrada: 0, cache: 0, saida: 0 })
