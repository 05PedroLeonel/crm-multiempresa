// O começo de verdade, sem nenhum cliente inventado: equipes, regras, painéis, modelos e os agentes da própria casa.
import type { Banco } from '../types'
import { hora } from '../lib/datas'
import { novaChave } from '../lib/operacao'
import { UAI, escondida } from './edicao'
import { modelosIniciais } from './modelosAgente'
import { agentesIniciais, fornecedoresIniciais, testesIniciais, versoesIniciais } from './operacao'
import { exibicoesIniciais, paineisIniciais } from './personalizacao'
import { EMPRESA_PRINCIPAL, NOME_EMPRESA, VERSAO_BANCO, dia } from './base'
import { configInicial, EQUIPES } from './seed'
import { agentesUai } from './seedUai'

// Endereço público de RSS. Os outros a pessoa acrescenta na base do agente de pesquisa, separados por ponto e vírgula
const FONTE = 'https://agenciabrasil.ebc.com.br/rss/economia/feed.xml'

// A pesquisa começa pausada nos dois CRMs: é a única que gasta sozinha. Para ligar, abra o agente e clique em "Voltar a funcionar"
const COMECO = (id: string) => (['ag-pesquisa', 'ag-ln-pesquisa'].includes(id) ? { status: 'pausado' as const, pausadoPor: 'ln' as const } : {})
// Na uAIInvest, o limite de cada um (em R$ por mês) cabe no teto de US$ 10 dela
const LIMITE = UAI ? { limiteGasto: 55 } : {}

export const bancoVazio = (): Banco => ({
  versao: VERSAO_BANCO, contas: [], equipes: [], membros: [], oportunidades: [], contratos: [], agentes: [], consumo: [], chamados: [], problemas: [], faturas: [], contatos: [], vendas: [], auditoria: [],
  atividades: [], propostas: [], metas: [], artigos: [], mensagens: [], lgpd: [], custos: [], implantacoes: [], incidentes: [], modelosagente: [], versoes: [], testes: [], execucoes: [], eventos: [],
  conversas: [], falas: [], modelosmsg: [], prontas: [], avaliacoes: [], agendas: [], agendamentos: [], esperas: [], caixa: [], achados: [], reunioes: [], combinados: [], desenvolvimento: [], coberturas: [], iniciativas: [], rondas: [], fornecedores: [],
  projetos: [], campanhas: [], conjuntos: [], anuncios: [], desempenho: [], publicos: [], criativos: [], leadsmkt: [], exibicoes: [], paineis: [],
  config: configInicial(),
})

export function bancoLimpo(): Banco {
  const b = bancoVazio()
  const agentes = (UAI ? agentesUai() : agentesIniciais().filter((a) => a.contaId === EMPRESA_PRINCIPAL)).map((a) => ({ ...a, chave: novaChave(), ultimoSinal: undefined, ...LIMITE, ...COMECO(a.id) }))
  const meus = new Set(agentes.map((a) => a.id))
  return {
    ...b, agentes, equipes: EQUIPES, exibicoes: exibicoesIniciais(), paineis: paineisIniciais(), fornecedores: fornecedoresIniciais(),
    contas: [{ id: EMPRESA_PRINCIPAL, nome: NOME_EMPRESA, tipo: 'principal', status: 'ativa', desconto: 0, criadaEm: dia(0), codigoConvite: '', ...(UAI ? { segmento: 'investimentos' as const } : {}) }],
    modelosagente: escondida('modelos') ? [] : modelosIniciais(),
    versoes: UAI ? [] : versoesIniciais().filter((v) => meus.has(v.agenteId)).map((v) => ({ ...v, base: v.base.map((i) => (i.titulo === 'Fontes' ? { ...i, texto: FONTE } : i)), autor: 'Sistema', criadaEm: hora(0, 9), publicadaEm: hora(0, 9) })),
    testes: UAI ? [] : testesIniciais().filter((t) => meus.has(t.agenteId)),
    config: { ...b.config, politicas: { ...b.config.politicas, dominioInterno: '', doisFatores: false } },
    auditoria: [{ id: 'au-0', quando: new Date().toISOString(), quem: 'Sistema', contaId: EMPRESA_PRINCIPAL, acao: 'CRM iniciado', detalhe: 'Banco criado sem dados de exemplo', categoria: 'dados' }],
  }
}
