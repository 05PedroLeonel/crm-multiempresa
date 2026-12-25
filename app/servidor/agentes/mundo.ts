// Onde as ferramentas do agente leem e gravam. Na conversa de verdade é o banco; no teste é uma cópia só na memória:
// o agente trabalha igual, e nada do que ele fizer fica guardado na empresa.
import type { Banco } from '../../src/types'
import { EMPRESA_PRINCIPAL } from '../../src/data/seed'
import type { Estado } from '../estado'

export interface Mundo {
  readonly deTeste: boolean
  banco(): Banco
  gravar<T>(f: (b: Banco) => { banco: Banco; resposta: T }): Promise<T>
}
/** O que o agente grava também passa pela tranca do banco: só alcança a empresa dele. */
export const deVerdade = (estado: Estado, contaId: string): Mundo => ({
  deTeste: false, banco: () => estado.banco,
  gravar: async (f) => (await estado.gravar(f, { portal: contaId === EMPRESA_PRINCIPAL ? undefined : contaId }))!,
})
export function deEnsaio(inicial: Banco): Mundo {
  let b = inicial
  return { deTeste: true, banco: () => b, gravar: async (f) => { const r = f(b); b = r.banco; return r.resposta } }
}
