// Exibições e painéis que já vêm prontos (do sistema), um conjunto por aplicativo.
import type { ComponentePainel, Condicao, Exibicao, GrupoFiltro, Painel } from '../types'

const DATA = '2026-12-21'
let n = 0
const c = (campo: string, operador: Condicao['operador'], valor?: Condicao['valor'], valor2?: Condicao['valor2']): Condicao => ({ tipo: 'condicao', id: `c${++n}`, campo, operador, valor, valor2 })
const e = (...itens: GrupoFiltro['itens']): GrupoFiltro => ({ tipo: 'grupo', id: `g${++n}`, juncao: 'e', itens })
const ou = (...itens: GrupoFiltro['itens']): GrupoFiltro => ({ tipo: 'grupo', id: `g${++n}`, juncao: 'ou', itens })
const raiz = (g: GrupoFiltro): GrupoFiltro => ({ ...g, id: 'raiz' })

function ex(id: string, nome: string, tabela: string, colunas: string[], filtro: GrupoFiltro, ordem?: Exibicao['ordem'], descricao?: string): Exibicao {
  return { id, nome, descricao, tabela, colunas, filtro: raiz(filtro), ordem, sistema: true, atualizadaEm: DATA }
}

export function exibicoesIniciais(): Exibicao[] {
  return [
    // Vendas
    ex('ex-op-abertas', 'Oportunidades em aberto', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'donoId'], e(c('aberta', 'sim')), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-op-minhas', 'Minhas oportunidades em aberto', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal'], e(c('donoId', 'sou_eu'), c('aberta', 'sim')), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-op-todas', 'Todas as oportunidades', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'origem', 'criadaEm'], e(), { campo: 'criadaEm', direcao: 'desc' }),
    ex('ex-op-fechando', 'Em proposta ou negociação acima de R$ 500', 'oportunidades', ['titulo', 'empresa', 'etapa', 'valorMensal', 'donoId'], e(c('etapa', 'um_de', ['proposta', 'negociacao']), c('valorMensal', 'maior', 500)), { campo: 'valorMensal', direcao: 'desc' }),
    ex('ex-prop-enviadas', 'Propostas enviadas', 'propostas', ['numero', 'empresa', 'total', 'validade', 'donoId'], e(c('status', 'um_de', ['enviada'])), { campo: 'validade', direcao: 'asc' }),
    ex('ex-ativ-pendentes', 'Atividades pendentes', 'atividades', ['titulo', 'tipo', 'quando', 'donoId'], e(c('concluida', 'nao')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-contas-ativas', 'Contas ativas', 'contas', ['nome', 'tipo', 'receita', 'agentes', 'chamadosAbertos'], e(c('status', 'um_de', ['ativa'])), { campo: 'receita', direcao: 'desc' }),
    // Atendimento
    ex('ex-ch-abertos', 'Chamados em aberto', 'chamados', ['titulo', 'contaId', 'status', 'prioridade', 'equipeId', 'responsavelId', 'slaSolucao'], e(c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-ch-estourados', 'Chamados com prazo estourado', 'chamados', ['titulo', 'contaId', 'prioridade', 'equipeId', 'responsavelId', 'idadeDias'], e(c('aberto', 'sim'), ou(c('slaResposta', 'um_de', ['estourado']), c('slaSolucao', 'um_de', ['estourado']))), { campo: 'idadeDias', direcao: 'desc' }, 'Abertos e com o prazo de resposta OU de solução estourado'),
    ex('ex-ch-meus', 'Meus chamados em aberto', 'chamados', ['titulo', 'contaId', 'status', 'prioridade', 'slaSolucao'], e(c('responsavelId', 'sou_eu'), c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-ch-semdono', 'Sem responsável nas minhas filas', 'chamados', ['titulo', 'contaId', 'prioridade', 'equipeId', 'criadoEm'], e(c('responsavelId', 'vazio'), c('equipeId', 'minhas_equipes'), c('aberto', 'sim')), { campo: 'criadoEm', direcao: 'asc' }),
    ex('ex-ch-alta-clientes', 'Alta prioridade de clientes', 'chamados', ['titulo', 'contaId', 'status', 'responsavelId', 'slaSolucao'], e(c('prioridade', 'um_de', ['alta']), c('origem', 'um_de', ['externo']), c('aberto', 'sim'))),
    ex('ex-ch-30d', 'Chamados abertos nos últimos 30 dias', 'chamados', ['titulo', 'contaId', 'canal', 'categoria', 'status', 'criadoEm'], e(c('criadoEm', 'ultimos_dias', 30)), { campo: 'criadoEm', direcao: 'desc' }),
    ex('ex-ch-avaliados', 'Chamados avaliados', 'chamados', ['titulo', 'contaId', 'responsavelId', 'avaliacao', 'resolvidoEm'], e(c('avaliacao', 'preenchido')), { campo: 'avaliacao', direcao: 'asc' }),
    ex('ex-ch-internos', 'Pedidos internos abertos', 'chamados', ['titulo', 'solicitanteId', 'categoria', 'responsavelId', 'slaSolucao'], e(c('origem', 'um_de', ['interno']), c('aberto', 'sim'))),
    ex('ex-mc-pendentes', 'Usuários de clientes esperando liberação', 'membrosclientes', ['nome', 'contaId', 'papel', 'criadoEm'], e(c('status', 'um_de', ['pendente']))),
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
    // Filas de trabalho (o que dá para assumir e o que está comigo)
    ex('ex-op-semdono', 'Leads sem responsável', 'oportunidades', ['titulo', 'empresa', 'etapa', 'origem', 'criadaEm'], e(c('donoId', 'vazio'), c('aberta', 'sim')), { campo: 'criadaEm', direcao: 'asc' }),
    ex('ex-ativ-minhas', 'Minhas atividades pendentes', 'atividades', ['titulo', 'tipo', 'quando', 'oportunidadeId'], e(c('donoId', 'sou_eu'), c('concluida', 'nao')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-inc-semdono', 'Incidentes sem responsável', 'incidentes', ['descricao', 'tipo', 'agenteId', 'contaId', 'quando'], e(c('resolvido', 'nao'), c('responsavelId', 'vazio')), { campo: 'quando', direcao: 'asc' }),
    ex('ex-inc-meus', 'Meus incidentes abertos', 'incidentes', ['descricao', 'tipo', 'agenteId', 'contaId', 'quando'], e(c('resolvido', 'nao'), c('responsavelId', 'sou_eu')), { campo: 'quando', direcao: 'asc' }),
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
  return [
    painel('pn-geral', 'Painel principal', 'geral', 4, [
      comp('Chamados para assumir', 'ex-ch-semdono', 'numero', 1),
      comp('Chamados comigo', 'ex-ch-meus', 'numero', 1),
      comp('Incidentes abertos', 'ex-inc-abertos', 'numero', 1),
      comp('Oportunidades em aberto', 'ex-op-abertas', 'numero', 1),
      comp('Chamados para assumir', 'ex-ch-semdono', 'fila', 1, { limite: 4 }),
      comp('Meus chamados', 'ex-ch-meus', 'fila', 1, { limite: 4 }),
      comp('Incidentes sem responsável', 'ex-inc-semdono', 'fila', 1, { limite: 4 }),
      comp('Leads sem responsável', 'ex-op-semdono', 'fila', 1, { limite: 4 }),
      comp('Chamados por situação', 'ex-ch-abertos', 'barras', 2, { agruparPor: 'status' }),
      comp('Funil: valor mensal por etapa', 'ex-op-abertas', 'colunas', 2, { agruparPor: 'etapa', ...soma('valorMensal') }),
      comp('Respostas dos agentes por dia', 'ex-consumo-30', 'linha', 3, { agruparPor: 'data', periodo: 'dia', ...soma('respostas') }),
      comp('Agentes por canal', 'ex-ag-todos', 'rosca', 1, { agruparPor: 'canal' }),
      comp('Implantações em andamento', 'ex-impl-andamento', 'fila', 2, { limite: 4 }),
      comp('Contratos que vencem em 90 dias', 'ex-ct-vencer', 'lista', 2, { limite: 5 }),
    ], 'O que está esperando alguém assumir e o resumo da LN. Cada pessoa vê só o que os acessos dela permitem.'),

    painel('pn-vendas-fila', 'Meu dia de vendas', 'vendas', 4, [
      comp('Leads sem responsável', 'ex-op-semdono', 'numero', 1),
      comp('Minhas atividades pendentes', 'ex-ativ-minhas', 'numero', 1),
      comp('Minhas oportunidades', 'ex-op-minhas', 'numero', 1),
      comp('Propostas na rua', 'ex-prop-enviadas', 'numero', 1),
      comp('Leads para assumir', 'ex-op-semdono', 'fila', 1),
      comp('Minhas atividades', 'ex-ativ-minhas', 'fila', 1),
      comp('Minhas oportunidades', 'ex-op-minhas', 'fila', 1),
      comp('Propostas esperando resposta', 'ex-prop-enviadas', 'fila', 1),
    ], 'Fila de trabalho: assuma leads e conclua atividades daqui'),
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

    painel('pn-at-fila', 'Minha fila de atendimento', 'atendimento', 4, [
      comp('Para assumir', 'ex-ch-semdono', 'numero', 1),
      comp('Comigo', 'ex-ch-meus', 'numero', 1),
      comp('Prazo estourado', 'ex-ch-estourados', 'numero', 1),
      comp('Alta prioridade de clientes', 'ex-ch-alta-clientes', 'numero', 1),
      comp('Para assumir (minhas filas)', 'ex-ch-semdono', 'fila', 1),
      comp('Comigo', 'ex-ch-meus', 'fila', 1),
      comp('Prazo estourado', 'ex-ch-estourados', 'fila', 1),
      comp('Usuários de clientes para aprovar', 'ex-mc-pendentes', 'fila', 1),
      comp('Pedidos internos (Central)', 'ex-ch-internos', 'fila', 2, { limite: 4 }),
      comp('Alta prioridade de clientes', 'ex-ch-alta-clientes', 'fila', 2, { limite: 4 }),
    ], 'Assuma, resolva e escale chamados sem sair do painel'),
    painel('pn-atendimento', 'Visão do atendimento', 'atendimento', 4, [
      comp('Em aberto', 'ex-ch-abertos', 'numero', 1),
      comp('Prazo estourado', 'ex-ch-estourados', 'numero', 1),
      comp('Sem responsável nas minhas filas', 'ex-ch-semdono', 'numero', 1),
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

    painel('pn-ct-fila', 'Minha fila jurídica', 'contratos', 4, [
      comp('LGPD em aberto', 'ex-lgpd-abertos', 'numero', 1),
      comp('LGPD sem responsável', 'ex-lgpd-semdono', 'numero', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'numero', 1),
      comp('Vencem em 90 dias', 'ex-ct-vencer', 'numero', 1),
      comp('LGPD para assumir', 'ex-lgpd-semdono', 'fila', 1),
      comp('Meus pedidos LGPD', 'ex-lgpd-meus', 'fila', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'fila', 1),
      comp('Vencem em 90 dias', 'ex-ct-vencer', 'fila', 1),
    ], 'Pedidos de titulares, assinaturas e renovações para tocar'),
    painel('pn-contratos', 'Visão jurídica', 'contratos', 3, [
      comp('Contratos assinados', 'ex-ct-assinados', 'numero', 1),
      comp('Esperando assinatura', 'ex-ct-assinatura', 'numero', 1),
      comp('Pedidos LGPD em aberto', 'ex-lgpd-abertos', 'numero', 1),
      comp('Contratos por situação', 'ex-ct-todos', 'rosca', 1, { agruparPor: 'status' }),
      comp('Valor mensal assinado por conta', 'ex-ct-assinados', 'barras', 2, { agruparPor: 'contaId', ...soma('valorFinal') }),
      comp('Vencem nos próximos 90 dias', 'ex-ct-vencer', 'lista', 2, { limite: 6 }),
      comp('LGPD por prazo', 'ex-lgpd-abertos', 'lista', 1, { limite: 6 }),
    ]),

    painel('pn-fin-fila', 'Cobrança', 'financeiro', 4, [
      comp('Vencido', 'ex-fat-vencidas', 'numero', 1, soma('valor')),
      comp('A receber', 'ex-fat-receber', 'numero', 1, soma('valor')),
      comp('Faturas com mais de 15 dias de atraso', 'ex-fat-atraso15', 'numero', 1),
      comp('Faturas vencidas', 'ex-fat-vencidas', 'numero', 1),
      comp('Faturas vencidas', 'ex-fat-vencidas', 'fila', 2),
      comp('A receber', 'ex-fat-receber', 'fila', 2),
    ], 'Baixe pagamentos direto da fila'),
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

    painel('pn-ia-fila', 'Minha fila técnica', 'ia', 4, [
      comp('Incidentes abertos', 'ex-inc-abertos', 'numero', 1),
      comp('Incidentes sem responsável', 'ex-inc-semdono', 'numero', 1),
      comp('Minhas implantações', 'ex-impl-minhas', 'numero', 1),
      comp('Perto do limite da franquia', 'ex-ag-franquia', 'numero', 1),
      comp('Incidentes para assumir', 'ex-inc-semdono', 'fila', 1),
      comp('Meus incidentes', 'ex-inc-meus', 'fila', 1),
      comp('Implantações para assumir', 'ex-impl-semdono', 'fila', 1),
      comp('Minhas implantações', 'ex-impl-minhas', 'fila', 1),
      comp('Chamados técnicos para assumir', 'ex-ch-semdono', 'fila', 2, { limite: 4 }),
      comp('Meus chamados técnicos', 'ex-ch-meus', 'fila', 2, { limite: 4 }),
    ], 'Incidentes, implantações e chamados técnicos para assumir e resolver'),
    painel('pn-ia', 'Visão da operação de IA', 'ia', 4, [
      comp('Agentes no ar', 'ex-ag-ativos', 'numero', 1),
      comp('Respostas (30 dias)', 'ex-consumo-30', 'numero', 1, soma('respostas')),
      comp('Incidentes abertos', 'ex-inc-abertos', 'numero', 1),
      comp('Implantações em andamento', 'ex-impl-andamento', 'numero', 1),
      comp('Respostas por dia', 'ex-consumo-30', 'linha', 2, { agruparPor: 'data', periodo: 'dia', ...soma('respostas') }),
      comp('Respostas por agente (30 dias)', 'ex-consumo-30', 'barras', 2, { agruparPor: 'agenteId', ...soma('respostas') }),
      comp('Agentes por modelo', 'ex-ag-todos', 'rosca', 1, { agruparPor: 'modelo' }),
      comp('Implantações por etapa', 'ex-impl-andamento', 'barras', 1, { agruparPor: 'etapa' }),
      comp('Perto do limite da franquia', 'ex-ag-franquia', 'lista', 2, { limite: 5 }),
      comp('Incidentes abertos', 'ex-inc-abertos', 'lista', 4, { limite: 5 }),
    ]),

    painel('pn-ac-fila', 'Pedidos para liberar', 'acessos', 3, [
      comp('Pedidos de acesso da LN', 'ex-us-pendentes', 'numero', 1),
      comp('Usuários de clientes esperando', 'ex-mc-pendentes', 'numero', 1),
      comp('Com acesso individual', 'ex-us-individual', 'numero', 1),
      comp('Pedidos de acesso da LN', 'ex-us-pendentes', 'fila', 1),
      comp('Usuários de clientes para aprovar', 'ex-mc-pendentes', 'fila', 1),
      comp('Acessos individuais para revisar', 'ex-us-individual', 'fila', 1),
    ], 'Quem está esperando liberação'),
    painel('pn-acessos', 'Visão de acessos', 'acessos', 3, [
      comp('Usuários ativos', 'ex-us-ativos', 'numero', 1),
      comp('Pedidos de acesso', 'ex-us-pendentes', 'numero', 1),
      comp('Com acesso individual', 'ex-us-individual', 'numero', 1),
      comp('Mudanças de acesso por dia', 'ex-aud-acessos', 'colunas', 2, { agruparPor: 'quando', periodo: 'dia' }),
      comp('Quem mais mexe nos dados', 'ex-aud-todos', 'barras', 1, { agruparPor: 'quem' }),
      comp('Últimas mudanças de acesso', 'ex-aud-acessos', 'lista', 3, { limite: 6 }),
    ]),
  ]
}
