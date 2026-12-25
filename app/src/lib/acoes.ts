// =====================================================================
// O que dá para FAZER com um registro direto do painel:
// abrir no lugar certo do aplicativo e ações rápidas (assumir, resolver…).
// Cada ação confere o Painel de Acessos antes de aparecer.
// =====================================================================
import type { Banco, Membro, Problema } from '../types'
import type { Privilegio, TabelaId } from './acessos'
import type { Acesso } from './store'
import { encaminhar } from './marketing'
import { novoId } from './datas'
import { EQUIPE_N2 } from './areas'
import * as ch from './chamados'
import { colocarNoAr, mudarConversa, novaFala, porqueNaoVaiAoAr } from './operacao'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = any

export interface AcaoRegistro {
  id: string
  nome: string | ((r: R) => string)
  principal?: boolean // botão de destaque (ex.: Assumir)
  tabela: TabelaId
  privilegio: Privilegio
  permitido?: (a: Acesso, r: R) => boolean // quando não basta ter o privilégio no registro
  disponivel: (r: R, eu: Membro) => boolean
  executar: (b: Banco, r: R, eu: Membro) => Banco
  auditoria: string
  efeitos?: (keyof Banco)[] // tabelas em que o sistema mexe sozinho por causa desta ação
  soAbre?: boolean // o botão só abre o registro, onde a ação é concluída
}

export interface ComportamentoTabela {
  abrir?: (r: R) => string // rota do aplicativo
  abrirAqui?: 'chamado' | 'problema' // abre por cima da tela, sem trocar de aplicativo
  responsavel?: string // campo de "quem assumiu"
  acoes: AcaoRegistro[]
}

export const nomeAcao = (a: AcaoRegistro, r: R) => (typeof a.nome === 'function' ? a.nome(r) : a.nome)

const em = <K extends keyof Banco>(b: Banco, lista: K, id: string, m: object): Banco => ({ ...b, [lista]: (b[lista] as unknown as { id: string }[]).map((x) => (x.id === id ? { ...x, ...m } : x)) })

// Assumir é atribuir para si mesmo: só quando ninguém pegou. Com alguém já cuidando, a troca é feita abrindo o registro.
const assumir = (lista: keyof Banco, tabela: TabelaId, campo = 'responsavelId', quando: (r: R) => boolean = () => true): AcaoRegistro => ({
  id: 'assumir', nome: 'Assumir', principal: true, tabela, privilegio: 'atribuir',
  permitido: (a, r) => a.podeAssumir(tabela, r),
  disponivel: (r) => !r[campo] && quando(r),
  executar: (b, r, eu) => em(b, lista, r.id, { [campo]: eu.id }),
  auditoria: 'Assumiu pelo painel',
})

// Pedido de acesso não se resolve com um clique: quem entrega abre a ocorrência e escolhe as equipes
const entregaAcesso = (a: Acesso, r: R) => ch.pedeAcesso(r) && a.pode('usuarios', 'atribuir') && a.pode('chamados', 'editar', r)

// Zera a contagem e volta para a fila. No sistema real, quem tenta é o servidor.
export const tentarDeNovo = (e: { tentativas: number }) => ({ situacao: 'tentando' as const, tentativas: e.tentativas + 1, proximaEm: new Date(Date.now() + 60000).toISOString() })

const ETAPAS_IMPL = ['configurar', 'testar', 'homologar', 'publicado']

export const COMPORTAMENTO: Record<string, ComportamentoTabela> = {
  chamados: {
    abrirAqui: 'chamado',
    responsavel: 'responsavelId',
    acoes: [
      { ...assumir('chamados', 'chamados', 'responsavelId', ch.emAberto), executar: (b, r, eu) => ch.mudarChamado(b, r.id, ch.assumir(r, eu)) },
      { id: 'retomar', nome: 'Retomar', tabela: 'chamados', privilegio: 'editar', disponivel: (r, eu) => r.status === 'aguardando' && r.responsavelId === eu.id, executar: (b, r) => ch.mudarChamado(b, r.id, ch.retomar(r)), auditoria: 'Atendimento retomado pelo painel' },
      { id: 'entregar', nome: 'Entregar acesso', tabela: 'usuarios', privilegio: 'atribuir', permitido: entregaAcesso, disponivel: (r, eu) => ch.emAberto(r) && r.status !== 'aguardando' && r.responsavelId === eu.id, soAbre: true, executar: (b) => b, auditoria: '' },
      { id: 'resolver', nome: 'Resolver', tabela: 'chamados', privilegio: 'editar', permitido: (a, r) => a.pode('chamados', 'editar', r) && !entregaAcesso(a, r), disponivel: (r, eu) => ch.emAberto(r) && !ch.COM_SOLICITANTE.includes(r.status) && r.tipo !== 'sob_medida' && r.responsavelId === eu.id, executar: (b, r) => ch.mudarChamado(b, r.id, ch.resolver(r)), auditoria: 'Chamado resolvido pelo painel' },
      { id: 'escalar', nome: 'Escalar N2', tabela: 'chamados', privilegio: 'atribuir', permitido: (a, r) => a.pode('chamados', 'atribuir', r) && a.podeMandarPara(EQUIPE_N2, 'atribuir'), disponivel: (r) => ch.emAberto(r) && r.nivel === 1 && r.origem === 'externo', executar: (b, r) => ch.mudarChamado(b, r.id, ch.passarPara(b, r, EQUIPE_N2)), auditoria: 'Chamado escalado para o N2' },
    ],
  },
  problemas: {
    abrirAqui: 'problema',
    responsavel: 'responsavelId',
    acoes: [
      assumir('problemas', 'problemas', 'responsavelId', (r) => r.status !== 'resolvido'),
      { id: 'andar', nome: (r) => ch.ACAO_PROBLEMA[(r as Problema).status], tabela: 'problemas', privilegio: 'editar', disponivel: (r, eu) => !!ch.proximoDoProblema(r) && r.responsavelId === eu.id, executar: (b, r) => ch.andarProblema(b, r, ch.proximoDoProblema(r)!), auditoria: 'Problema avançou pelo painel', efeitos: ['chamados', 'mensagens'] },
    ],
  },
  incidentes: {
    abrir: (r) => `ia/incidentes/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      assumir('incidentes', 'incidentes', 'responsavelId', (r) => !r.resolvido),
      { id: 'resolver', nome: 'Tratar', tabela: 'incidentes', privilegio: 'editar', disponivel: (r, eu) => !r.resolvido && r.responsavelId === eu.id, soAbre: true, executar: (b) => b, auditoria: 'Incidente aberto pelo painel' },
    ],
  },
  implantacoes: {
    abrir: (r) => `ia/implantacoes/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      assumir('implantacoes', 'implantacoes', 'responsavelId', (r) => r.etapa !== 'publicado'),
      {
        id: 'avancar', nome: (r) => (r.etapa === 'testar' ? 'Pedir aprovação do cliente' : 'Avançar etapa'), tabela: 'implantacoes', privilegio: 'editar',
        disponivel: (r, eu) => r.responsavelId === eu.id && ['configurar', 'testar'].includes(r.etapa),
        executar: (b, r) => { const etapa = ETAPAS_IMPL[ETAPAS_IMPL.indexOf(r.etapa) + 1]; return em(em(b, 'implantacoes', r.id, { etapa, ...(etapa === 'homologar' ? { homologacao: { situacao: 'pedida', quando: new Date().toISOString() } } : {}) }), 'agentes', b.agentes.find((a) => a.id === r.agenteId && a.status === 'rascunho')?.id ?? '', { status: 'teste' }) },
        auditoria: 'Implantação avançou pelo painel', efeitos: ['agentes'],
      },
      {
        id: 'noar', nome: 'Colocar no ar', principal: true, tabela: 'implantacoes', privilegio: 'editar',
        permitido: (a, r) => a.pode('implantacoes', 'editar', r) && a.semImpedimento((b) => porqueNaoVaiAoAr(b, r)),
        disponivel: (r, eu) => r.responsavelId === eu.id && r.etapa === 'homologar',
        executar: (b, r) => colocarNoAr(b, r), auditoria: 'Agente entrou no ar pelo painel', efeitos: ['agentes', 'versoes'],
      },
    ],
  },
  conversas: {
    abrir: (r) => `ia/conversas/${r.id}`,
    responsavel: 'assumidaPor',
    acoes: [{ id: 'assumir', nome: 'Assumir', principal: true, tabela: 'conversas', privilegio: 'editar', disponivel: (r) => r.situacao === 'esperando', executar: (b, r, eu) => mudarConversa(b, r.id, { situacao: 'pessoa', assumidaPor: eu.id }, [novaFala(r, 'sistema', 'Sistema', `${eu.nome} assumiu a conversa`)]), auditoria: 'Assumiu a conversa pelo painel' }],
  },
  avaliacoes: { abrir: (r) => `ia/auditor/${r.id}`, acoes: [] },
  modelosagente: { abrir: (r) => `ia/modelos/${r.id}`, acoes: [] },
  execucoes: { abrir: (r) => `ia/execucoes/${r.id}`, acoes: [] },
  agendamentos: { abrir: (r) => `ia/agendas/${r.contaId}`, acoes: [] },
  eventos: {
    abrir: () => 'ia/execucoes',
    acoes: [
      { id: 'tentar', nome: 'Tentar de novo', principal: true, tabela: 'execucoes', privilegio: 'editar', disponivel: (r) => r.situacao === 'parado', executar: (b, r) => em(b, 'eventos', r.id, tentarDeNovo(r)), auditoria: 'Mandou tentar de novo pelo painel' },
    ],
  },
  lgpd: {
    abrir: () => 'contratos/lgpd',
    responsavel: 'responsavelId',
    acoes: [
      assumir('lgpd', 'lgpd', 'responsavelId', (r) => !['concluida', 'negada'].includes(r.status)),
      { id: 'analisar', nome: 'Começar análise', tabela: 'lgpd', privilegio: 'editar', disponivel: (r, eu) => r.status === 'aberta' && r.responsavelId === eu.id, executar: (b, r) => em(b, 'lgpd', r.id, { status: 'em_analise' }), auditoria: 'Pedido LGPD em análise' },
    ],
  },
  oportunidades: {
    abrir: (r) => `vendas/oportunidades/${r.id}`,
    responsavel: 'donoId',
    acoes: [assumir('oportunidades', 'oportunidades', 'donoId', (r) => !['ganha', 'perdida'].includes(r.etapa))],
  },
  atividades: {
    abrir: () => 'vendas/atividades',
    responsavel: 'donoId',
    acoes: [{ id: 'concluir', nome: 'Concluir', principal: true, tabela: 'atividades', privilegio: 'editar', disponivel: (r) => !r.concluida, executar: (b, r) => em(b, 'atividades', r.id, { concluida: true }), auditoria: 'Atividade concluída pelo painel' }],
  },
  faturas: {
    abrir: () => 'financeiro/faturas',
    acoes: [{ id: 'paga', nome: 'Marcar paga', tabela: 'faturas', privilegio: 'editar', disponivel: (r) => r.status !== 'paga', executar: (b, r) => em(b, 'faturas', r.id, { status: 'paga' }), auditoria: 'Fatura marcada como paga pelo painel' }],
  },
  membrosclientes: {
    abrir: (r) => `atendimento/clientes/${r.contaId}`,
    acoes: [{ id: 'aprovar', nome: 'Aprovar', principal: true, tabela: 'membrosclientes', privilegio: 'editar', disponivel: (r) => r.status === 'pendente', executar: (b, r) => em(b, 'membros', r.id, { status: 'ativo' }), auditoria: 'Usuário de cliente aprovado pelo painel' }],
  },
  usuarios: { abrir: (r) => (r.status === 'pendente' ? 'acessos/solicitacoes' : `acessos/usuarios/${r.id}`), acoes: [] },
  propostas: { abrir: (r) => `vendas/propostas/${r.id}`, acoes: [] },
  contratos: { abrir: (r) => `contratos/contratos/${r.id}`, acoes: [] },
  campanhas: {
    abrir: (r) => `marketing/campanhas/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      { id: 'aprovar', nome: 'Aprovar verba', principal: true, tabela: 'verbamkt', privilegio: 'editar', disponivel: (r) => r.status === 'aprovacao', executar: (b, r, eu) => em(b, 'campanhas', r.id, { status: 'pronta', aprovadaPor: eu.nome }), auditoria: 'Verba de campanha aprovada pelo painel' },
      { id: 'pausar', nome: 'Pausar', tabela: 'campanhas', privilegio: 'editar', disponivel: (r) => r.status === 'ativa', executar: (b, r) => ({ ...em(b, 'campanhas', r.id, { status: 'pausada' }), anuncios: b.anuncios.map((a) => (a.campanhaId === r.id ? { ...a, status: 'pausado' } : a)) }), auditoria: 'Campanha pausada pelo painel' },
    ],
  },
  criativos: {
    abrir: (r) => `marketing/criativos/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      assumir('criativos', 'criativos', 'responsavelId', (r) => ['ideia', 'producao', 'reprovado'].includes(r.status)),
      { id: 'aprovar', nome: 'Aprovar', principal: true, tabela: 'criativos', privilegio: 'editar', disponivel: (r) => r.status === 'aprovacao', executar: (b, r) => em(b, 'criativos', r.id, { status: 'aprovado' }), auditoria: 'Criativo aprovado pelo painel' },
      { id: 'refazer', nome: 'Pedir para refazer', tabela: 'criativos', privilegio: 'editar', disponivel: (r) => r.status === 'aprovacao', executar: (b, r) => em(b, 'criativos', r.id, { status: 'reprovado' }), auditoria: 'Criativo devolvido pelo painel' },
    ],
  },
  leadsmkt: {
    abrir: (r) => `marketing/leads/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      { id: 'encaminhar', nome: 'Encaminhar', principal: true, tabela: 'leadsmkt', privilegio: 'editar', disponivel: (r) => ['novo', 'conversa'].includes(r.status), executar: (b, r, eu) => encaminhar(b, r, eu, novoId), auditoria: 'Lead encaminhado pelo painel', efeitos: ['oportunidades', 'contatos'] },
      { id: 'conversar', nome: 'Assumir conversa', tabela: 'leadsmkt', privilegio: 'atribuir', permitido: (a, r) => a.podeAssumir('leadsmkt', r), disponivel: (r) => r.status === 'novo', executar: (b, r, eu) => em(b, 'leadsmkt', r.id, { status: 'conversa', responsavelId: eu.id }), auditoria: 'Assumiu a conversa com o lead' },
    ],
  },
  desempenho: { abrir: (r) => `marketing/campanhas/${r.campanhaId}`, acoes: [] },
  contas: { abrir: (r) => `atendimento/clientes/${r.id}`, acoes: [] }, // quem só tem Vendas abre por vendas/contas (ver useAcoesRegistro)
  agentes: { abrir: (r) => `ia/agentes/${r.id}`, acoes: [] },
  artigos: { abrir: () => 'atendimento/conhecimento', acoes: [] },
  custos: { abrir: () => 'financeiro/custos', acoes: [] },
  metas: { abrir: () => 'vendas/metas', acoes: [] },
  equipes: { abrir: () => 'acessos/equipes', acoes: [] },
  auditoria: { abrir: () => 'acessos/auditoria', acoes: [] },
  consumo: { abrir: (r) => `ia/agentes/${r.agenteId}`, acoes: [] },
  planos: { abrir: () => 'ia/catalogo', acoes: [] },
}
