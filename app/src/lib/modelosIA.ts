// Quais modelos de IA existem, com preço. Vem de scripts/calcular_planos.py: trocar de modelo é mudar lá.
import planosJson from '../data/planos.json'

const M = planosJson.meta.modelos
export const MODELOS_IA = [
  { id: 'haiku', nome: M.haiku.nome, quando: 'Conversa simples. O mais barato.' },
  { id: 'misto', nome: `${M.haiku.nome} na triagem e ${M.sonnet.nome.replace('Claude ', '')} no difícil`, quando: 'Atendimento com perguntas variadas.' },
  { id: 'sonnet', nome: M.sonnet.nome, quando: 'Agente com ferramentas e pesquisa.' },
]
export const nomeModelo = (id: string) => MODELOS_IA.find((x) => x.id === id)?.nome ?? id
/** "claude-sonnet-5-5" vira "Claude Sonnet 5.5". */
export const nomeDaApi = (id: string) => { const m = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{6,})?$/); return m ? `Claude ${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id }

const DOLAR = planosJson.meta.dolar
export const PRECO_WHATS = planosJson.meta.whatsapp_brl
export const PRECO_WHATS_MARKETING = planosJson.meta.whatsapp_marketing_brl

// Custo em reais de uma resposta. No misto, a triagem é sempre no barato e 30% sobe para o caro.
export function custoTokens(modelo: string, entrada: number, cache: number, saida: number): number {
  const um = (m: { in: number; out: number; cache: number }) => (((entrada - cache) * m.in + cache * m.cache + saida * m.out) / 1e6) * DOLAR
  if (modelo === 'haiku') return um(M.haiku)
  if (modelo === 'sonnet') return um(M.sonnet)
  return um(M.haiku) * 0.7 + um(M.sonnet) * 0.3
}
