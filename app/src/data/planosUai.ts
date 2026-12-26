// Planos de exemplo da uAIInvest: nomes, conteúdo e preços inventados. Troque pelos de verdade na tela de Planos.
import type { Plano } from '../types'

const plano = (id: string, grupo: string, nome: string, inclui: string, preco: number): Plano => ({
  id, grupo, nome, inclui, preco_mensal: preco, respostas_incluidas: 0, whatsapp: false, modelos: [], tokens_medios_por_resposta: null, custo_ia_por_resposta: 0, custo_whatsapp_por_resposta: 0,
  custo_consumo_franquia_cheia: 0, rateio_plataforma: 0, impostos_e_taxas: preco * 0.12, custo_total_mes: preco * 0.12, margem_mes: preco * 0.88, margem_pct: preco ? 88 : 0,
})
export const PLANOS_UAI: Plano[] = [
  plano('convidado', 'Grátis', 'Convidado', 'Copiloto e Financeiro durante o teste, sem cobrança', 0),
  plano('copiloto', 'Assinaturas', 'Copiloto de Mercado', 'Notícias do que a pessoa acompanha e chat para tirar dúvida', 39),
  plano('financas', 'Assinaturas', 'Agente Financeiro', 'Organiza renda, gastos e reservas', 19),
  plano('completo', 'Assinaturas', 'Copiloto + Financeiro', 'Os três agentes na mesma conta', 49),
]
