// Um sistema, duas empresas. A LN e a uAIInvest têm o mesmo CRM, cada uma com o seu banco, a sua gente e os seus agentes.
// Quem escolhe é a montagem: `vite build` faz o da LN e `vite build --mode uai` faz o da uAIInvest. O código é um só.
// O nome da empresa nos textos também é trocado na montagem (veja vite.config.ts). Aqui fica só o que muda de verdade.
declare const __EDICAO__: string | undefined

export type EdicaoId = 'ln' | 'uai'
export const EDICAO: EdicaoId = typeof __EDICAO__ === 'string' && __EDICAO__ === 'uai' ? 'uai' : 'ln'
export const UAI = EDICAO === 'uai'

// A uAIInvest vende assinatura para pessoas e usa os próprios agentes. Ela não vende agente, não implanta em cliente,
// não marca horário, e o assinante não tem um CRM dentro do portal. O que não serve some das telas, da busca, dos painéis
// e do Painel de Acessos: assim ninguém libera acesso a uma coisa que não existe.
export const TABELAS_OCULTAS: string[] = UAI ? ['modelos', 'implantacoes', 'agendas', 'dadosclientes'] : []
export const escondida = (tabela: string) => TABELAS_OCULTAS.includes(tabela)

// No portal dela entra o assinante, que é uma pessoa: vê o plano, as faturas, os chamados e os dados dele
export const PORTAL: string[] | null = UAI ? ['inicio', 'chamados', 'contratos', 'privacidade'] : null
export const OUTRA = UAI ? { nome: 'LN', endereco: '../' } : { nome: 'uAIInvest', endereco: './uai/' }

export const OFERTAS = UAI
  ? ['Copiloto de Mercado', 'Agente Financeiro', 'Copiloto + Financeiro', 'Parceria para um grupo']
  : ['Atendimento no WhatsApp', 'Agente para o site', 'Automação de processos', 'Site novo', 'Algo sob medida']
export const TITULO_MESTRE = UAI ? 'Termos de uso e privacidade' : 'Contrato-mestre (serviço, LGPD, nível de serviço)'
export const TIPO_PADRAO = UAI ? 'direto' as const : 'cliente' as const // conta que nasce de uma venda
// O cliente comum de cada empresa, para dizer quantos faltam para empatar
export const CLIENTE_TIPICO = UAI ? { nome: 'Copiloto + Financeiro', planos: ['completo'] } : { nome: 'Agente WhatsApp', planos: ['agente-whatsapp', 'crm-start'] }
