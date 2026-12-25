// Exibições e painéis que já vêm prontos (do sistema), um conjunto por aplicativo.
import { UAI } from './edicao'
import type { AppId } from '../lib/acessos'
import type { ComponentePainel, Condicao, Exibicao, GrupoFiltro, Painel } from '../types'

const DATA = '2026-12-22'
let n = 0
const c = (campo: string, operador: Condicao['operador'], valor?: Condicao['valor'], valor2?: Condicao['valor2']): Condicao => ({ tipo: 'condicao', id: `c${++n}`, campo, operador, valor, valor2 })
const e = (...itens: GrupoFiltro['itens']): GrupoFiltro => ({ tipo: 'grupo', id: `g${++n}`, juncao: 'e', itens })
const ou = (...itens: GrupoFiltro['itens']): GrupoFiltro => ({ tipo: 'grupo', id: `g${++n}`, juncao: 'ou', itens })
const raiz = (g: GrupoFiltro): GrupoFiltro => ({ ...g, id: 'raiz' })

function ex(id: string, nome: string, tabela: string, colunas: string[], filtro: GrupoFiltro, ordem?: Exibicao['ordem'], descricao?: string): Exibicao {
  return { id, nome, descricao, tabela, colunas, filtro: raiz(filtro), ordem, sistema: true, atualizadaEm: DATA }
}

// Fila de cada área. O filtro é pelo aplicativo em que a fila da equipe aparece (Painel de Acessos → Equipes → Fila e envio):
// se amanhã Vendas tiver duas equipes, as duas entram sozinhas aqui e o seletor de equipe aparece no painel.
const doApp = (app: AppId) => c('appFila', 'um_de', [app])
const FILAS_AREA: { id: string; nome: string; app: AppId; externa?: boolean }[] = [
  { id: 'vendas', nome: 'Vendas', app: 'vendas' },
  { id: 'mkt', nome: 'Marketing', app: 'marketing' },
  { id: 'jur', nome: 'Jurídico', app: 'contratos' },
  { id: 'fin', nome: 'Financeiro', app: 'financeiro' },
  { id: 'ia', nome: 'Operação de IA', app: 'ia', externa: true },
]
const filasPorArea = () => FILAS_AREA.flatMap((a) => {
  const oque = a.externa ? 'Chamados e ocorrências' : 'Ocorrências'
  const colunas = ['titulo', 'numero', 'quem', 'prazoAtual']
  return [
    ex(`ex-oc-${a.id}-livres`, `${oque} para assumir: ${a.nome}`, 'chamados', colunas, e(doApp(a.app), c('responsavelId', 'vazio'), c('aberto', 'sim')), { campo: 'vence', direcao: 'asc' }, 'Ninguém pegou ainda'),
    ex(`ex-oc-${a.id}-andando`, `${oque} em atendimento: ${a.nome}`, 'chamados', colunas, e(doApp(a.app), c('responsavelId', 'preenchido'), c('aberto', 'sim')), { campo: 'vence', direcao: 'asc' }, 'Já tem alguém cuidando'),
  ]
})

// As quatro colunas do Painel do Agente. Cada ocorrência em aberto aparece em uma só.
const ESPERA_SOLICITANTE = ['aguardando', 'proposta']
const painelDoAgente = () => {
  const colunas = ['titulo', 'numero', 'quem', 'prazoAtual']
  const ordem = { campo: 'vence', direcao: 'asc' } as const
  return [
    ex('ex-pa-fila', 'Aguardando atendimento', 'chamados', colunas, e(doApp('atendimento'), c('aberto', 'sim'), c('status', 'nenhum_de', ESPERA_SOLICITANTE), c('responsavelId', 'vazio')), ordem, 'Ninguém pegou ainda, do prazo mais curto para o mais longo'),
    ex('ex-pa-andando', 'Em atendimento', 'chamados', colunas, e(doApp('atendimento'), c('aberto', 'sim'), c('status', 'nenhum_de', ESPERA_SOLICITANTE), c('responsavelId', 'preenchido')), ordem, 'Já tem alguém cuidando'),
    ex('ex-pa-solicitante', 'Aguardando solicitante', 'chamados', colunas, e(doApp('atendimento'), c('status', 'um_de', ESPERA_SOLICITANTE)), ordem, 'Falta o cliente ou o colega responder. O prazo fica parado'),
    ex('ex-pa-problemas', 'Problemas em aberto', 'problemas', ['titulo', 'numero', 'status', 'ligados'], e(doApp('atendimento'), c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }, 'Várias ocorrências com a mesma causa'),
  ]
}

// O CRM da uAIInvest não tem estas tabelas (data/edicao.ts): a exibição e o bloco do painel saem juntos
const FORA = UAI ? ['implantacoes', 'modelosagente', 'agendamentos', 'esperas', 'contatos', 'vendas', 'ex-ag-rascunho', 'ex-ag-franquia'] : []
export const exibicoesIniciais = (): Exibicao[] => todasExibicoes().filter((x) => !FORA.includes(x.tabela) && !FORA.includes(x.id))

function todasExibicoes(): Exibicao[] {
  return [
    ...painelDoAgente(),
    ...filasPorArea(),
    // Vendas
    ex('ex-op-abertas', 'Oportunidades em aberto', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'donoId'], e(c('aberta', 'sim')), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-op-minhas', 'Minhas oportunidades em aberto', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal'], e(c('donoId', 'sou_eu'), c('aberta', 'sim')), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-op-todas', 'Todas as oportunidades', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'origem', 'criadaEm'], e(), { campo: 'criadaEm', direcao: 'desc' }),
    ex('ex-op-fechando', 'Em proposta ou negociação acima de R$ 500', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'donoId'], e(c('etapa', 'um_de', ['proposta', 'negociacao']), c('valorMensal', 'maior', 500)), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-prop-enviadas', 'Propostas enviadas', 'propostas', ['numero', 'empresa', 'total', 'validade', 'donoId'], e(c('status', 'um_de', ['enviada'])), { campo: 'validade', direcao: 'asc' }),
    ex('ex-ativ-pendentes', 'Atividades pendentes', 'atividades', ['titulo', 'tipo', 'quando', 'donoId'], e(c('concluida', 'nao')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-contas-ativas', 'Contas ativas', 'contas', ['nome', 'tipo', 'receita', 'agentes', 'chamadosAbertos'], e(c('status', 'um_de', ['ativa'])), { campo: 'receita', direcao: 'desc' }),
    // Atendimento
    ex('ex-ch-abertos', 'Atendimento: em aberto', 'chamados', ['titulo', 'numero', 'quem', 'status', 'prioridade', 'equipeId', 'responsavelId', 'prazoAtual'], e(doApp('atendimento'), c('aberto', 'sim')), { campo: 'vence', direcao: 'asc' }),
    ex('ex-ch-todos', 'Tudo em aberto, de todas as áreas', 'chamados', ['titulo', 'numero', 'quem', 'status', 'equipeId', 'responsavelId', 'prazoAtual'], e(c('aberto', 'sim')), { campo: 'vence', direcao: 'asc' }),
    ex('ex-ch-estourados', 'Atendimento: prazo estourado', 'chamados', ['titulo', 'numero', 'quem', 'prioridade', 'equipeId', 'responsavelId', 'prazoAtual'], e(doApp('atendimento'), c('aberto', 'sim'), ou(c('slaResposta', 'um_de', ['estourado']), c('slaSolucao', 'um_de', ['estourado']))), { campo: 'vence', direcao: 'asc' }, 'Abertos e com o prazo de resposta OU de solução estourado'),
    ex('ex-ch-meus', 'Meus chamados e ocorrências em aberto', 'chamados', ['titulo', 'numero', 'quem', 'prazoAtual', 'status', 'prioridade'], e(c('responsavelId', 'sou_eu'), c('aberto', 'sim')), { campo: 'vence', direcao: 'asc' }),
    ex('ex-ch-semdono', 'Atendimento: sem responsável', 'chamados', ['titulo', 'numero', 'quem', 'prioridade', 'equipeId', 'criadoEm'], e(doApp('atendimento'), c('responsavelId', 'vazio'), c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-ch-alta-clientes', 'Alta prioridade de clientes', 'chamados', ['titulo', 'numero', 'quem', 'prazoAtual', 'status', 'responsavelId'], e(c('prioridade', 'um_de', ['alta']), c('origem', 'um_de', ['externo']), c('aberto', 'sim'))),
    ex('ex-ch-30d', 'Atendimento: abertos nos últimos 30 dias', 'chamados', ['titulo', 'numero', 'quem', 'canal', 'categoria', 'status', 'criadoEm'], e(doApp('atendimento'), c('criadoEm', 'ultimos_dias', 30)), { campo: 'criadoEm', direcao: 'desc' }),
    ex('ex-ch-avaliados', 'Atendimento: avaliados', 'chamados', ['titulo', 'quem', 'responsavelId', 'avaliacao', 'resolvidoEm'], e(doApp('atendimento'), c('avaliacao', 'preenchido')), { campo: 'avaliacao', direcao: 'asc' }),
    ex('ex-ch-acesso', 'Pedidos de acesso em aberto', 'chamados', ['titulo', 'numero', 'quem', 'prazoAtual', 'responsavelId'], e(c('categoria', 'igual', 'Acesso a sistema'), c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-ch-internos', 'Ocorrências internas abertas', 'chamados', ['titulo', 'numero', 'quem', 'equipeId', 'responsavelId', 'prazoAtual'], e(c('origem', 'um_de', ['interno']), c('aberto', 'sim'))),
    ex('ex-mc-pendentes', 'Usuários de clientes esperando liberação', 'membrosclientes', ['nome', 'contaId', 'papel', 'criadoEm'], e(c('status', 'um_de', ['pendente']))),
    // Marketing
    ex('ex-ld-novos', 'Leads novos', 'leadsmkt', ['nome', 'campanhaId', 'mensagem', 'cidade', 'recebidoEm'], e(c('status', 'um_de', ['novo'])), { campo: 'recebidoEm', direcao: 'asc' }, 'Chegaram pelo anúncio e ainda ninguém respondeu'),
    ex('ex-ld-conversa', 'Leads em conversa', 'leadsmkt', ['nome', 'campanhaId', 'cidade', 'responsavelId', 'recebidoEm'], e(c('status', 'um_de', ['conversa'])), { campo: 'recebidoEm', direcao: 'asc' }),
    ex('ex-ld-30', 'Leads dos últimos 30 dias', 'leadsmkt', ['nome', 'campanhaId', 'canal', 'status', 'recebidoEm'], e(c('recebidoEm', 'ultimos_dias', 30)), { campo: 'recebidoEm', direcao: 'desc' }),
    ex('ex-cr-aprovar', 'Criativos para aprovar', 'criativos', ['nome', 'projetoId', 'formato', 'titulo', 'responsavelId'], e(c('status', 'um_de', ['aprovacao'])), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-cr-fazer', 'Criativos para fazer', 'criativos', ['nome', 'projetoId', 'formato', 'status', 'responsavelId'], e(c('status', 'um_de', ['ideia', 'producao', 'reprovado'])), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-cp-aprovar', 'Campanhas esperando a verba', 'campanhas', ['nome', 'projetoId', 'orcamentoDiario', 'inicio', 'responsavelId'], e(c('status', 'um_de', ['aprovacao'])), { campo: 'inicio', direcao: 'asc' }),
    ex('ex-cp-noar', 'Campanhas no ar', 'campanhas', ['nome', 'projetoId', 'gasto', 'contatos', 'custoLead'], e(c('status', 'um_de', ['ativa']))),
    ex('ex-cp-caras', 'Campanhas com contato caro demais', 'campanhas', ['nome', 'custoLead', 'gasto', 'contatos', 'status'], e(c('acimaDoLimite', 'sim'), c('status', 'um_de', ['ativa', 'pausada'])), { campo: 'custoLead', direcao: 'desc' }, 'Custo por contato acima do limite da campanha'),
    ex('ex-cp-todas', 'Todas as campanhas', 'campanhas', ['nome', 'projetoId', 'status', 'orcamentoDiario', 'gasto', 'contatos', 'custoLead', 'vendas'], e(), { campo: 'gasto', direcao: 'desc' }),
    ex('ex-ds-30', 'Resultado dos anúncios (30 dias)', 'desempenho', ['data', 'anuncioId', 'gasto', 'impressoes', 'cliques', 'leads'], e(c('data', 'ultimos_dias', 29)), { campo: 'data', direcao: 'desc' }),
    // Contratos
    ex('ex-ct-assinados', 'Contratos assinados', 'contratos', ['titulo', 'contaId', 'tipo', 'valorFinal', 'fim'], e(c('status', 'um_de', ['assinado']))),
    ex('ex-ct-vencer', 'Vencem nos próximos 90 dias', 'contratos', ['titulo', 'contaId', 'fim', 'diasParaVencer', 'renovacaoAutomatica'], e(c('status', 'um_de', ['assinado']), c('fim', 'proximos_dias', 90)), { campo: 'fim', direcao: 'asc' }),
    ex('ex-ct-assinatura', 'Esperando assinatura', 'contratos', ['titulo', 'contaId', 'assinaturas', 'inicio'], e(c('status', 'um_de', ['enviado']))),
    ex('ex-ct-todos', 'Todos os contratos', 'contratos', ['titulo', 'contaId', 'tipo', 'status', 'valorFinal'], e()),
    ex('ex-lgpd-abertos', 'Pedidos LGPD em aberto', 'lgpd', ['titular', 'tipo', 'contaId', 'prazo', 'diasPrazo', 'responsavelId'], e(c('status', 'um_de', ['aberta', 'em_analise'])), { campo: 'prazo', direcao: 'asc' }),
    // Financeiro
    ex('ex-fat-todas', 'Todas as faturas', 'faturas', ['contaId', 'competencia', 'valor', 'status', 'vencimento'], e(), { campo: 'vencimento', direcao: 'desc' }),
    ex('ex-fat-receber', 'Faturas a receber', 'faturas', ['contaId', 'competencia', 'valor', 'vencimento', 'diasAtraso'], e(c('status', 'um_de', ['aberta', 'vencida'])), { campo: 'vencimento', direcao: 'asc' }),
    ex('ex-fat-vencidas', 'Faturas vencidas', 'faturas', ['contaId', 'competencia', 'valor', 'vencimento', 'diasAtraso'], e(c('status', 'um_de', ['vencida'])), { campo: 'diasAtraso', direcao: 'desc' }),
    ex('ex-fat-atraso15', 'Mais de 15 dias de atraso', 'faturas', ['contaId', 'competencia', 'valor', 'diasAtraso'], e(c('diasAtraso', 'maior', 15)), { campo: 'diasAtraso', direcao: 'desc' }),
    ex('ex-custos', 'Custos fixos', 'custos', ['descricao', 'categoria', 'valorMensal', 'desde'], e(), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-consumo-30', 'Consumo dos últimos 30 dias', 'consumo', ['data', 'agenteId', 'contaId', 'respostas', 'custoTotal'], e(c('data', 'ultimos_dias', 30)), { campo: 'data', direcao: 'desc' }),
    // Operação de IA
    ex('ex-ag-todos', 'Todos os agentes', 'agentes', ['nome', 'contaId', 'canal', 'status', 'respostas30', 'usoFranquia'], e()),
    ex('ex-ag-ativos', 'Agentes no ar', 'agentes', ['nome', 'contaId', 'canal', 'modelo', 'respostas30'], e(c('status', 'um_de', ['ativo']))),
    ex('ex-ag-franquia', 'Perto do limite da franquia (80% ou mais)', 'agentes', ['nome', 'contaId', 'usoFranquia', 'respostas30'], e(c('usoFranquia', 'maior_igual', 80)), { campo: 'usoFranquia', direcao: 'desc' }),
    ex('ex-impl-andamento', 'Implantações em andamento', 'implantacoes', ['titulo', 'contaId', 'etapa', 'progresso', 'responsavelId'], e(c('etapa', 'nenhum_de', ['publicado']))),
    ex('ex-inc-abertos', 'Incidentes abertos', 'incidentes', ['descricao', 'tipo', 'agenteId', 'contaId', 'quando'], e(c('resolvido', 'nao')), { campo: 'quando', direcao: 'desc' }),
    ex('ex-inc-todos', 'Incidentes dos últimos 30 dias', 'incidentes', ['descricao', 'tipo', 'agenteId', 'resolvido', 'quando'], e(c('quando', 'ultimos_dias', 30)), { campo: 'quando', direcao: 'desc' }),
    ex('ex-cv-esperando', 'Conversas esperando uma pessoa', 'conversas', ['pessoa', 'contaId', 'motivo', 'espera'], e(c('situacao', 'um_de', ['esperando'])), { campo: 'ultimaEm', direcao: 'asc' }, 'O agente passou adiante e ninguém assumiu ainda'),
    ex('ex-cv-todas', 'Conversas dos últimos 30 dias', 'conversas', ['pessoa', 'contaId', 'agenteId', 'situacao', 'motivo', 'nota', 'iniciadaEm'], e(c('iniciadaEm', 'ultimos_dias', 30)), { campo: 'iniciadaEm', direcao: 'desc' }),
    ex('ex-ev-parados', 'Erros parados', 'eventos', ['detalhe', 'erro', 'contaId', 'tentativas'], e(c('situacao', 'um_de', ['parado'])), { campo: 'criadoEm', direcao: 'asc' }, 'Tentou várias vezes e não foi'),
    ex('ex-av-novas', 'Sugestões do auditor para revisar', 'avaliacoes', ['achado', 'agenteId', 'contaId', 'nota'], e(c('situacao', 'um_de', ['nova']), c('temSugestao', 'sim')), { campo: 'nota', direcao: 'asc' }, 'Só vai para a base depois que alguém aprova'),
    ex('ex-ag-rascunho', 'Versões esperando publicar', 'agentes', ['nome', 'contaId', 'versao'], e(c('temRascunho', 'sim'))),
    ex('ex-ag-limite', 'Perto do limite de gasto (80% ou mais)', 'agentes', ['nome', 'contaId', 'usoLimite'], e(c('usoLimite', 'maior_igual', 80)), { campo: 'usoLimite', direcao: 'desc' }),
    ex('ex-impl-atrasadas', 'Implantações atrasadas', 'implantacoes', ['titulo', 'contaId', 'prazo', 'etapa', 'responsavelId'], e(c('atrasada', 'sim')), { campo: 'prazo', direcao: 'asc' }),
    ex('ex-impl-cliente', 'Esperando o cliente aprovar', 'implantacoes', ['titulo', 'contaId', 'prazo'], e(c('homologacao', 'um_de', ['pedida']))),
    ex('ex-mo-vender', 'Agentes para vender', 'modelosagente', ['nome', 'paraQuem', 'situacao', 'dificuldade', 'interessados'], e(c('interno', 'nao')), { campo: 'interessados', direcao: 'desc' }),
    ex('ex-hr-proximos', 'Horários dos próximos 7 dias', 'agendamentos', ['pessoa', 'contaId', 'servico', 'profissional', 'quando', 'status'], e(c('inicio', 'proximos_dias', 7), c('status', 'um_de', ['marcado', 'confirmado'])), { campo: 'inicio', direcao: 'asc' }),
    ex('ex-hr-30', 'Horários dos últimos 30 dias', 'agendamentos', ['pessoa', 'contaId', 'servico', 'status', 'origem', 'inicio'], e(c('inicio', 'ultimos_dias', 30)), { campo: 'inicio', direcao: 'desc' }),
    // Filas de trabalho (o que dá para assumir e o que está comigo)
    ex('ex-op-semdono', 'Leads sem responsável', 'oportunidades', ['titulo', 'empresa', 'etapa', 'origem', 'criadaEm'], e(c('donoId', 'vazio'), c('aberta', 'sim')), { campo: 'criadaEm', direcao: 'asc' }),
    ex('ex-ativ-minhas', 'Minhas atividades pendentes', 'atividades', ['titulo', 'tipo', 'quando', 'oportunidadeId'], e(c('donoId', 'sou_eu'), c('concluida', 'nao')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-inc-semdono', 'Incidentes sem responsável', 'incidentes', ['descricao', 'tipo', 'agenteId', 'quando'], e(c('resolvido', 'nao'), c('responsavelId', 'vazio')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-inc-meus', 'Meus incidentes abertos', 'incidentes', ['descricao', 'tipo', 'agenteId', 'quando'], e(c('resolvido', 'nao'), c('responsavelId', 'sou_eu')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-impl-semdono', 'Implantações sem responsável', 'implantacoes', ['titulo', 'contaId', 'etapa', 'progresso'], e(c('etapa', 'nenhum_de', ['publicado']), c('responsavelId', 'vazio'))),
    ex('ex-impl-minhas', 'Minhas implantações', 'implantacoes', ['titulo', 'contaId', 'etapa', 'progresso'], e(c('etapa', 'nenhum_de', ['publicado']), c('responsavelId', 'sou_eu'))),
    ex('ex-lgpd-semdono', 'Pedidos LGPD sem responsável', 'lgpd', ['titular', 'tipo', 'contaId', 'prazo', 'diasPrazo'], e(c('status', 'um_de', ['aberta', 'em_analise']), c('responsavelId', 'vazio')), { campo: 'prazo', direcao: 'asc' }),
    ex('ex-lgpd-meus', 'Meus pedidos LGPD', 'lgpd', ['titular', 'tipo', 'contaId', 'prazo', 'diasPrazo'], e(c('status', 'um_de', ['aberta', 'em_analise']), c('responsavelId', 'sou_eu')), { campo: 'prazo', direcao: 'asc' }),
    // Acessos
    ex('ex-us-ativos', 'Usuários ativos', 'usuarios', ['nome', 'cargo', 'equipes', 'admin', 'ultimoAcesso'], e(c('status', 'um_de', ['ativo']))),
    ex('ex-us-pendentes', 'Pedidos de acesso', 'usuarios', ['nome', 'email', 'criadoEm'], e(c('status', 'um_de', ['pendente']))),
    ex('ex-us-individual', 'Com acesso individual', 'usuarios', ['nome', 'cargo', 'equipes'], e(c('temIndividual', 'sim'), c('admin', 'nao'))),
    ex('ex-aud-acessos', 'Mudanças de acesso (30 dias)', 'auditoria', ['quando', 'quem', 'acao', 'detalhe'], e(c('categoria', 'um_de', ['acesso']), c('quando', 'ultimos_dias', 30)), { campo: 'quando', direcao: 'desc' }),
    ex('ex-aud-todos', 'Toda a auditoria (30 dias)', 'auditoria', ['quando', 'quem', 'acao', 'detalhe'], e(c('quando', 'ultimos_dias', 30)), { campo: 'quando', direcao: 'desc' }),
  ]
}

let k = 0
const comp = (titulo: string, exibicaoId: string, visual: ComponentePainel['visual'], largura: ComponentePainel['largura'], extra: Partial<ComponentePainel> = {}): ComponentePainel => ({ id: `cp${++k}`, titulo, exibicaoId, visual, largura, agregacao: 'contagem', ...extra })
const soma = (campoValor: string): Partial<ComponentePainel> => ({ agregacao: 'soma', campoValor })

function painel(id: string, nome: string, app: Painel['app'], colunas: Painel['colunas'], componentes: ComponentePainel[], descricao?: string): Painel {
  return { id, nome, descricao, app, formato: id.endsWith('-fila') ? 'fila' : colunas === 4 ? 'visao4' : colunas === 3 ? 'regular3' : 'duas2', colunas, componentes, sistema: true, atualizadoEm: DATA }
}

export function paineisIniciais(): Painel[] {
  const tem = new Set(exibicoesIniciais().map((x) => x.id))
  return todosPaineis().map((p) => ({ ...p, componentes: p.componentes.filter((x) => !x.exibicaoId || tem.has(x.exibicaoId)) }))
}

function todosPaineis(): Painel[] {
  return [
    painel('pn-vendas-fila', 'Fila de Vendas', 'vendas', 4, [
      comp('Leads para assumir', 'ex-op-semdono', 'numero', 1),
      comp('Ocorrências para assumir', 'ex-oc-vendas-livres', 'numero', 1),
      comp('Ocorrências comigo', 'ex-ch-meus', 'numero', 1),
      comp('Propostas na rua', 'ex-prop-enviadas', 'numero', 1),
      comp('Leads para assumir', 'ex-op-semdono', 'fila', 1),
      comp('Ocorrências para assumir', 'ex-oc-vendas-livres', 'fila', 1),
      comp('Ocorrências em atendimento', 'ex-oc-vendas-andando', 'fila', 1),
      comp('Minhas oportunidades', 'ex-op-minhas', 'fila', 1, { limite: 4 }),
      comp('Propostas esperando resposta', 'ex-prop-enviadas', 'fila', 2, { limite: 4 }),
      comp('Em proposta ou negociação', 'ex-op-fechando', 'fila', 2, { limite: 4 }),
    ], 'Leads e pedidos das outras áreas para assumir'),
    painel('pn-vendas', 'Visão de vendas', 'vendas', 3, [
      comp('Previsão ponderada', 'ex-op-abertas', 'numero', 1, soma('valorPonderado')),
      comp('Propostas na rua', 'ex-prop-enviadas', 'numero', 1),
      comp('Contas ativas', 'ex-contas-ativas', 'numero', 1),
      comp('Valor mensal por etapa', 'ex-op-abertas', 'colunas', 2, { agruparPor: 'etapa', ...soma('valorMensal') }),
      comp('De onde vêm as oportunidades', 'ex-op-todas', 'rosca', 1, { agruparPor: 'origem' }),
      comp('Oportunidades por responsável', 'ex-op-abertas', 'barras', 1, { agruparPor: 'donoId' }),
      comp('Maiores oportunidades em aberto', 'ex-op-abertas', 'lista', 2, { limite: 6 }),
      comp('Atividades pendentes', 'ex-ativ-pendentes', 'lista', 3, { limite: 6 }),
    ]),
    painel('pn-vendas-minhas', 'Minhas vendas', 'vendas', 2, [
      comp('Minhas oportunidades', 'ex-op-minhas', 'numero', 1),
      comp('Meu valor em aberto', 'ex-op-minhas', 'numero', 1, soma('valorMensal')),
      comp('Por etapa', 'ex-op-minhas', 'barras', 1, { agruparPor: 'etapa' }),
      comp('Minhas oportunidades', 'ex-op-minhas', 'lista', 1, { limite: 6 }),
    ], 'Só o que é seu'),

    painel('pn-mkt-fila', 'Fila do Marketing', 'marketing', 4, [
      comp('Leads novos', 'ex-ld-novos', 'numero', 1),
      comp('Ocorrências para assumir', 'ex-oc-mkt-livres', 'numero', 1),
      comp('Criativos para aprovar', 'ex-cr-aprovar', 'numero', 1),
      comp('Campanhas esperando a verba', 'ex-cp-aprovar', 'numero', 1),
      comp('Leads novos', 'ex-ld-novos', 'fila', 1),
      comp('Ocorrências para assumir', 'ex-oc-mkt-livres', 'fila', 1),
      comp('Ocorrências em atendimento', 'ex-oc-mkt-andando', 'fila', 1),
      comp('Criativos para fazer', 'ex-cr-fazer', 'fila', 1),
      comp('Criativos para aprovar', 'ex-cr-aprovar', 'fila', 1),
      comp('Campanhas esperando a verba', 'ex-cp-aprovar', 'fila', 1),
      comp('Contato caro demais', 'ex-cp-caras', 'fila', 1),
      comp('Leads em conversa', 'ex-ld-conversa', 'fila', 1, { limite: 2 }),
    ], 'Leads, pedidos das outras áreas, criativos e campanhas que esperam alguém'),
    painel('pn-marketing', 'Visão das campanhas', 'marketing', 4, [
      comp('Gasto em anúncios (30 dias)', 'ex-ds-30', 'numero', 1, soma('gasto')),
      comp('Contatos (30 dias)', 'ex-ds-30', 'numero', 1, soma('leads')),
      comp('Cliques (30 dias)', 'ex-ds-30', 'numero', 1, soma('cliques')),
      comp('Campanhas no ar', 'ex-cp-noar', 'numero', 1),
      comp('Gasto por dia', 'ex-ds-30', 'colunas', 2, { agruparPor: 'data', periodo: 'dia', ...soma('gasto') }),
      comp('Contatos por dia', 'ex-ds-30', 'colunas', 2, { agruparPor: 'data', periodo: 'dia', ...soma('leads') }),
      comp('Contatos por anúncio', 'ex-ds-30', 'barras', 2, { agruparPor: 'anuncioId', ...soma('leads') }),
      comp('Gasto por projeto', 'ex-ds-30', 'rosca', 1, { agruparPor: 'projetoId', ...soma('gasto') }),
      comp('Situação dos leads', 'ex-ld-30', 'rosca', 1, { agruparPor: 'status' }),
      comp('Todas as campanhas', 'ex-cp-todas', 'lista', 4, { limite: 8 }),
    ], 'Números das campanhas em gráficos'),

    painel('pn-at-fila', 'Painel do Agente', 'atendimento', 4, [
      comp('Aguardando Atendimento', 'ex-pa-fila', 'fila', 1, { limite: 8 }),
      comp('Em Atendimento', 'ex-pa-andando', 'fila', 1, { limite: 8 }),
      comp('Aguardando Solicitante', 'ex-pa-solicitante', 'fila', 1, { limite: 8 }),
      comp('Problemas', 'ex-pa-problemas', 'fila', 1, { limite: 8 }),
    ], 'As ocorrências da equipe, separadas pela situação'),
    painel('pn-atendimento', 'Visão do atendimento', 'atendimento', 4, [
      comp('Em aberto', 'ex-ch-abertos', 'numero', 1),
      comp('Prazo estourado', 'ex-ch-estourados', 'numero', 1),
      comp('Sem responsável', 'ex-ch-semdono', 'numero', 1),
      comp('Nota média', 'ex-ch-avaliados', 'numero', 1, { agregacao: 'media', campoValor: 'avaliacao' }),
      comp('Abertos por fila', 'ex-ch-abertos', 'barras', 2, { agruparPor: 'equipeId' }),
      comp('Por canal (30 dias)', 'ex-ch-30d', 'rosca', 1, { agruparPor: 'canal' }),
      comp('Por prioridade', 'ex-ch-abertos', 'rosca', 1, { agruparPor: 'prioridade' }),
      comp('Chamados abertos por dia (30 dias)', 'ex-ch-30d', 'colunas', 2, { agruparPor: 'criadoEm', periodo: 'dia' }),
      comp('Por categoria (30 dias)', 'ex-ch-30d', 'barras', 2, { agruparPor: 'categoria' }),
      comp('Chamados com prazo estourado', 'ex-ch-estourados', 'lista', 4, { limite: 6 }),
    ]),
    painel('pn-at-qualidade', 'Qualidade do atendimento', 'atendimento', 3, [
      comp('Chamados avaliados', 'ex-ch-avaliados', 'numero', 1),
      comp('Nota média', 'ex-ch-avaliados', 'numero', 1, { agregacao: 'media', campoValor: 'avaliacao' }),
      comp('Pior nota', 'ex-ch-avaliados', 'numero', 1, { agregacao: 'minimo', campoValor: 'avaliacao' }),
      comp('Nota média por responsável', 'ex-ch-avaliados', 'barras', 2, { agruparPor: 'responsavelId', agregacao: 'media', campoValor: 'avaliacao' }),
      comp('Notas', 'ex-ch-avaliados', 'rosca', 1, { agruparPor: 'avaliacao' }),
      comp('Avaliações (das piores para as melhores)', 'ex-ch-avaliados', 'lista', 3, { limite: 8 }),
    ], 'Avaliações dadas pelos clientes e pela equipe'),

    painel('pn-ct-fila', 'Fila do Jurídico', 'contratos', 4, [
      comp('Ocorrências para assumir', 'ex-oc-jur-livres', 'numero', 1),
      comp('Pedidos LGPD sem responsável', 'ex-lgpd-semdono', 'numero', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'numero', 1),
      comp('Vencem em 90 dias', 'ex-ct-vencer', 'numero', 1),
      comp('Ocorrências para assumir', 'ex-oc-jur-livres', 'fila', 1),
      comp('Ocorrências em atendimento', 'ex-oc-jur-andando', 'fila', 1),
      comp('Pedidos LGPD para assumir', 'ex-lgpd-semdono', 'fila', 1),
      comp('Pedidos LGPD em aberto', 'ex-lgpd-abertos', 'fila', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'fila', 2, { limite: 4 }),
      comp('Vencem em 90 dias', 'ex-ct-vencer', 'fila', 2, { limite: 4 }),
    ], 'Pedidos das outras áreas, LGPD, assinaturas e renovações'),
    painel('pn-contratos', 'Visão jurídica', 'contratos', 3, [
      comp('Contratos assinados', 'ex-ct-assinados', 'numero', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'numero', 1),
      comp('Pedidos LGPD em aberto', 'ex-lgpd-abertos', 'numero', 1),
      comp('Contratos por situação', 'ex-ct-todos', 'rosca', 1, { agruparPor: 'status' }),
      comp('Valor mensal assinado por conta', 'ex-ct-assinados', 'barras', 2, { agruparPor: 'contaId', ...soma('valorFinal') }),
      comp('Vencem nos próximos 90 dias', 'ex-ct-vencer', 'lista', 2, { limite: 6 }),
      comp('LGPD por prazo', 'ex-lgpd-abertos', 'lista', 1, { limite: 6 }),
    ]),

    painel('pn-fin-fila', 'Fila do Financeiro', 'financeiro', 4, [
      comp('Ocorrências para assumir', 'ex-oc-fin-livres', 'numero', 1),
      comp('Ocorrências comigo', 'ex-ch-meus', 'numero', 1),
      comp('Faturas vencidas', 'ex-fat-vencidas', 'numero', 1),
      comp('A receber', 'ex-fat-receber', 'numero', 1, soma('valor')),
      comp('Ocorrências para assumir', 'ex-oc-fin-livres', 'fila', 1),
      comp('Ocorrências em atendimento', 'ex-oc-fin-andando', 'fila', 1),
      comp('Faturas vencidas', 'ex-fat-vencidas', 'fila', 1),
      comp('A receber', 'ex-fat-receber', 'fila', 1, { limite: 4 }),
    ], 'Pedidos das outras áreas e faturas para dar baixa'),
    painel('pn-financeiro', 'Visão financeira', 'financeiro', 4, [
      comp('A receber', 'ex-fat-receber', 'numero', 1, soma('valor')),
      comp('Vencido', 'ex-fat-vencidas', 'numero', 1, soma('valor')),
      comp('Custos fixos por mês', 'ex-custos', 'numero', 1, soma('valorMensal')),
      comp('Custo de IA e WhatsApp (30 dias)', 'ex-consumo-30', 'numero', 1, soma('custoTotal')),
      comp('Faturado por mês', 'ex-fat-todas', 'colunas', 2, { agruparPor: 'vencimento', periodo: 'mes', ...soma('valor') }),
      comp('Faturas por situação', 'ex-fat-todas', 'rosca', 1, { agruparPor: 'status' }),
      comp('Custos por categoria', 'ex-custos', 'rosca', 1, { agruparPor: 'categoria', ...soma('valorMensal') }),
      comp('Custo de IA por dia', 'ex-consumo-30', 'linha', 2, { agruparPor: 'data', periodo: 'dia', ...soma('custoTotal') }),
      comp('A receber por conta', 'ex-fat-receber', 'barras', 2, { agruparPor: 'contaId', ...soma('valor') }),
      comp('Faturas vencidas', 'ex-fat-vencidas', 'lista', 4, { limite: 6 }),
    ]),

    painel('pn-ia-fila', 'Fila técnica', 'ia', 4, [
      comp('Conversas esperando gente', 'ex-cv-esperando', 'numero', 1),
      comp('Incidentes sem responsável', 'ex-inc-semdono', 'numero', 1),
      comp('Erros parados', 'ex-ev-parados', 'numero', 1),
      UAI ? comp('Sugestões do auditor', 'ex-av-novas', 'numero', 1) : comp('Implantações atrasadas', 'ex-impl-atrasadas', 'numero', 1),
      comp('Incidentes para assumir', 'ex-inc-semdono', 'fila', 1),
      comp('Chamados e ocorrências para assumir', 'ex-oc-ia-livres', 'fila', 1),
      comp('Chamados e ocorrências em atendimento', 'ex-oc-ia-andando', 'fila', 1),
      comp('Conversas esperando uma pessoa', 'ex-cv-esperando', 'fila', 1, { limite: 4 }),
      comp('Erros parados', 'ex-ev-parados', 'fila', 1, { limite: 4 }),
      comp('Sugestões do auditor', 'ex-av-novas', 'fila', 1, { limite: 4 }),
      comp('Implantações para assumir', 'ex-impl-semdono', 'fila', 1, { limite: 4 }),
      comp('Implantações comigo', 'ex-impl-minhas', 'fila', 1, { limite: 4 }),
      comp('Versões esperando publicar', 'ex-ag-rascunho', 'fila', 2, { limite: 4 }),
      comp('Incidentes comigo', 'ex-inc-meus', 'fila', 2, { limite: 4 }),
    ], `Incidentes, chamados técnicos, conversas, erros${UAI ? ' e sugestões do auditor' : ', sugestões do auditor e implantações'}`),
    painel('pn-ia', 'Visão da operação de IA', 'ia', 4, [
      comp('Agentes no ar', 'ex-ag-ativos', 'numero', 1),
      comp('Respostas (30 dias)', 'ex-consumo-30', 'numero', 1, soma('respostas')),
      comp('Incidentes abertos', 'ex-inc-abertos', 'numero', 1),
      UAI ? comp('Conversas esperando gente', 'ex-cv-esperando', 'numero', 1) : comp('Implantações em andamento', 'ex-impl-andamento', 'numero', 1),
      comp('Respostas por dia', 'ex-consumo-30', 'linha', 2, { agruparPor: 'data', periodo: 'dia', ...soma('respostas') }),
      comp('Respostas por agente (30 dias)', 'ex-consumo-30', 'barras', 2, { agruparPor: 'agenteId', ...soma('respostas') }),
      comp('Agentes por modelo', 'ex-ag-todos', 'rosca', 1, { agruparPor: 'modelo' }),
      ...(UAI ? [comp('Perto do limite de gasto', 'ex-ag-limite', 'lista', 3, { limite: 5 })] : [
        comp('Implantações por etapa', 'ex-impl-andamento', 'barras', 1, { agruparPor: 'etapa' }),
        comp('Perto do limite da franquia', 'ex-ag-franquia', 'lista', 2, { limite: 5 }),
      ]),
      comp('Por que saiu do agente (30 dias)', 'ex-cv-todas', 'barras', 2, { agruparPor: 'motivo' }),
      UAI ? comp('Conversas por situação (30 dias)', 'ex-cv-todas', 'rosca', 2, { agruparPor: 'situacao' }) : comp('Horários por situação (30 dias)', 'ex-hr-30', 'rosca', 2, { agruparPor: 'status' }),
      comp('Incidentes abertos', 'ex-inc-abertos', 'lista', 4, { limite: 5 }),
    ]),
  ]
}
