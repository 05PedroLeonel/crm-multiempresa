// =====================================================================
// O que dá para FAZER com um registro direto do painel:
// abrir no lugar certo do aplicativo e ações rápidas (assumir, resolver…).
// Cada ação confere o Painel de Acessos antes de aparecer.
// =====================================================================
import type { Banco, Membro } from '../types'
import type { Privilegio, TabelaId } from './acessos'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = any

export interface AcaoRegistro {
  id: string
  nome: string
  principal?: boolean // botão de destaque (ex.: Assumir)
  tabela: TabelaId
  privilegio: Privilegio
  disponivel: (r: R, eu: Membro) => boolean
  executar: (b: Banco, r: R, eu: Membro) => Banco
  auditoria: string
}

export interface ComportamentoTabela {
  abrir?: (r: R) => string // rota do aplicativo
  responsavel?: string // campo de "quem assumiu"
  acoes: AcaoRegistro[]
}

const agora = () => new Date().toISOString()
const em = <K extends keyof Banco>(b: Banco, lista: K, id: string, m: object): Banco => ({ ...b, [lista]: (b[lista] as unknown as { id: string }[]).map((x) => (x.id === id ? { ...x, ...m } : x)) })
const aberto = (r: R) => !['entregue', 'recusado'].includes(r.status)

const assumir = (lista: keyof Banco, tabela: TabelaId, campo = 'responsavelId', quando: (r: R) => boolean = () => true, privilegio: Privilegio = 'editar'): AcaoRegistro => ({
  id: 'assumir', nome: 'Assumir', principal: true, tabela, privilegio,
  disponivel: (r, eu) => r[campo] !== eu.id && quando(r),
  executar: (b, r, eu) => em(b, lista, r.id, { [campo]: eu.id }),
  auditoria: 'Assumiu pelo painel',
})

const ETAPAS_IMPL = ['configurar', 'testar', 'homologar', 'publicado']

export const COMPORTAMENTO: Record<string, ComportamentoTabela> = {
  chamados: {
    abrir: (r) => `atendimento/fila/${r.id}`,
    responsavel: 'responsavelId',
    acoes: [
      assumir('chamados', 'chamados', 'responsavelId', aberto),
      { id: 'resolver', nome: 'Resolver', tabela: 'chamados', privilegio: 'editar', disponivel: (r, eu) => aberto(r) && r.responsavelId === eu.id, executar: (b, r) => em(b, 'chamados', r.id, { status: 'entregue', resolvidoEm: agora(), primeiraRespostaEm: r.primeiraRespostaEm ?? agora() }), auditoria: 'Chamado resolvido pelo painel' },
      { id: 'escalar', nome: 'Escalar N2', tabela: 'chamados', privilegio: 'editar', disponivel: (r) => aberto(r) && r.nivel === 1 && r.origem === 'externo', executar: (b, r) => em(b, 'chamados', r.id, { nivel: 2, equipeId: 'eq-n2', responsavelId: undefined }), auditoria: 'Chamado escalado para o N2' },
    ],
  },
  incidentes: {
    abrir: () => 'ia/incidentes',
    responsavel: 'responsavelId',
    acoes: [
      assumir('incidentes', 'incidentes', 'responsavelId', (r) => !r.resolvido),
      { id: 'resolver', nome: 'Resolver', tabela: 'incidentes', privilegio: 'editar', disponivel: (r, eu) => !r.resolvido && r.responsavelId === eu.id, executar: (b, r) => em(b, 'incidentes', r.id, { resolvido: true }), auditoria: 'Incidente resolvido pelo painel' },
    ],
  },
  implantacoes: {
    abrir: () => 'ia/implantacoes',
    responsavel: 'responsavelId',
    acoes: [
      assumir('implantacoes', 'implantacoes', 'responsavelId', (r) => r.etapa !== 'publicado'),
      {
        id: 'avancar', nome: 'Avançar etapa', tabela: 'implantacoes', privilegio: 'editar',
        disponivel: (r, eu) => r.responsavelId === eu.id && r.etapa !== 'publicado' && (r.etapa !== 'homologar' || r.checklist.every((c: { feito: boolean }) => c.feito)),
        executar: (b, r) => em(b, 'implantacoes', r.id, { etapa: ETAPAS_IMPL[ETAPAS_IMPL.indexOf(r.etapa) + 1] }),
        auditoria: 'Implantação avançou pelo painel',
      },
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
    abrir: () => 'vendas/oportunidades',
    responsavel: 'donoId',
    acoes: [assumir('oportunidades', 'oportunidades', 'donoId', (r) => !r.donoId && !['ganha', 'perdida'].includes(r.etapa), 'editar')],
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
  usuarios: { abrir: (r) => (r.status === 'pendente' ? 'acessos/solicitacoes' : 'acessos/usuarios'), acoes: [] },
  propostas: { abrir: () => 'vendas/propostas', acoes: [] },
  contratos: { abrir: () => 'contratos/contratos', acoes: [] },
  contas: { abrir: (r) => `atendimento/clientes/${r.id}`, acoes: [] },
  agentes: { abrir: (r) => `ia/agentes/${r.id}`, acoes: [] },
  artigos: { abrir: () => 'atendimento/conhecimento', acoes: [] },
  custos: { abrir: () => 'financeiro/custos', acoes: [] },
  metas: { abrir: () => 'vendas/metas', acoes: [] },
  equipes: { abrir: () => 'acessos/equipes', acoes: [] },
  auditoria: { abrir: () => 'acessos/auditoria', acoes: [] },
  consumo: { abrir: (r) => `ia/agentes/${r.agenteId}`, acoes: [] },
  planos: { abrir: () => 'ia/catalogo', acoes: [] },
}
