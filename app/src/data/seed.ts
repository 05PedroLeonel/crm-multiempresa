import { comLideres, gestaoInicial } from './gestao'
import { rondasIniciais } from '../lib/sentinelas'
import planosJson from './planos.json'
import { escondida, TITULO_MESTRE, UAI } from './edicao'
import { exibicoesIniciais, paineisIniciais } from './personalizacao'
import { agentesUai, bancoUai, MKT_UAI, PLANOS_UAI } from './seedUai'
import { configMarketing, contatosDasCampanhas, dadosMarketing } from './marketing'
import { agentesIniciais, dadosOperacao, execucoesIniciais, implantacoesIniciais } from './operacao'
import { aleatorio, dia, hora, mes } from '../lib/datas'
import { auditar } from '../lib/operacao'
import { itensDaFatura, totalItens } from '../lib/cobranca'
import type { Agente, Banco, Chamado, Consumo, Contato, Equipe, Fatura, Membro, Plano, Problema } from '../types'
import { ACESSO_VAZIO, type Acessos, type AppId, type CampoId, type Nivel, type Privilegio, type TabelaId } from '../lib/acessos'

export const PLANOS = (UAI ? PLANOS_UAI : planosJson.planos) as Plano[]
export const META = planosJson.meta
export const planoPorId = (id: string) => PLANOS.find((p) => p.id === id)

export const EMPRESA_PRINCIPAL = 'ln'
export const NOME_EMPRESA = UAI ? 'uAIInvest' : 'LN'
export const VERSAO_BANCO = 13

export { dia } from '../lib/datas'

function acessos(apps: AppId[], tabelas: Partial<Record<TabelaId, Partial<Record<Privilegio, Nivel>>>>, campos: Partial<Record<CampoId, 0 | 1 | 2 | 3>> = {}): Acessos {
  return { apps, tabelas, campos }
}

const USO: Record<string, number> = {
  'ag-ln-atendimento': 0.12,
  'ag-ln-pesquisa': 0.04,
  'ag-ln-financeiro': 0.05,
  'ag-pesquisa': 0.35,
  'ag-atendimento': 0.3,
  'ag-financeiro': 0.2,
  'ag-uai-pesquisa': 0.8,
  'ag-uai-atendimento': 0.55,
  'ag-uai-financeiro': 0.35,
  'ag-clinica-whats': 1.3,
  'ag-ana-site': 0.4,
  'ag-pousada-reservas': 0.7,
  'ag-escola-secretaria': 0.5,
  'ag-pet-agenda': 0.45,
  'ag-lima-triagem': 0.55,
}

// Parte das conversas que cada agente resolve sem precisar de gente
const RESOLVE: Record<string, number> = { 'ag-pesquisa': 0.94, 'ag-atendimento': 0.83, 'ag-financeiro': 0.89, 'ag-ln-atendimento': 0.68, 'ag-ln-pesquisa': 0.95, 'ag-ln-financeiro': 0.9, 'ag-uai-pesquisa': 0.93, 'ag-uai-atendimento': 0.84, 'ag-uai-financeiro': 0.88, 'ag-clinica-whats': 0.71, 'ag-ana-site': 0.66, 'ag-pousada-reservas': 0.74, 'ag-escola-secretaria': 0.79, 'ag-pet-agenda': 0.86, 'ag-lima-triagem': 0.58 }

// Quem passou a usar menos na última semana (exemplo de cliente que pode sair)
const QUEDA: Record<string, number> = { 'ag-ana-site': 0.35 }

// Há quantos dias o primeiro agente de cada cliente entrou no ar
const NO_AR: Record<string, number> = { ln: 18, clinica: 14, ana: 13, pousada: 20, escola: 19, pet: 12, lima: 15 }

function gerarConsumo(agentes: Agente[]): Consumo[] {
  const rnd = aleatorio(42)
  const linhas: Consumo[] = []
  for (const ag of agentes) {
    const plano = planoPorId(ag.planoId) ?? (planosJson.planos.find((p) => p.id === 'agente-pro') as Plano) // uso próprio gasta como um Agente Pro
    if (!plano || !plano.tokens_medios_por_resposta || ag.status !== 'ativo') continue
    const noAr = Math.min(29, NO_AR[ag.contaId] ?? 29)
    const porDia = (plano.respostas_incluidas * (USO[ag.id] ?? 0.5)) / (noAr + 1)
    for (let i = noAr; i >= 0; i--) {
      const respostas = Math.max(0, Math.round(porDia * (i < 7 ? QUEDA[ag.id] ?? 1 : 1) * (0.6 + rnd() * 0.8)))
      const t = plano.tokens_medios_por_resposta
      const conversas = Math.max(respostas ? 1 : 0, Math.round(respostas / (3.6 + rnd())))
      linhas.push({
        id: `cs-${ag.id}-${i}`, agenteId: ag.id, contaId: ag.contaId, data: dia(i), respostas,
        tokensEntrada: respostas * t.entrada, tokensCache: respostas * t.em_cache, tokensSaida: respostas * t.saida,
        custoIA: respostas * plano.custo_ia_por_resposta, custoWhats: ag.canal.includes('whatsapp') ? respostas * plano.custo_whatsapp_por_resposta : 0,
        conversas, resolvidas: Math.round(conversas * (RESOLVE[ag.id] ?? 0.8) * (0.92 + rnd() * 0.14)), erros: rnd() < 0.07 ? 1 : 0, tempoMs: Math.round((ag.modelo === 'haiku' ? 1300 : ag.modelo === 'misto' ? 2100 : 3400) * (0.8 + rnd() * 0.5)),
      })
    }
  }
  return linhas
}

// Todo mundo monta exibição e painel só para si; quem cuida do sistema publica para todos
const SO_PARA_SI = { criar: 1, editar: 1, apagar: 1 } as const
// Fila da própria equipe. Para as outras, só as que estão em "enviaPara".
const FILA_DA_EQUIPE = { ler: 2, criar: 2, editar: 2, atribuir: 2 } as const

const TODAS_EQUIPES: Equipe[] = [
  {
    id: 'eq-diretoria', nome: 'Diretoria', cor: 'coral', criadaEm: '2026-12-01', protegida: true, enviaPara: [],
    descricao: 'Vê o resumo geral da empresa e todas as áreas, sem mexer no dia a dia. Aprova a verba de marketing.',
    acessos: acessos(['vendas', 'marketing', 'atendimento', 'contratos', 'financeiro', 'ia'], {
      iniciogeral: { ler: 3 }, campanhas: { ler: 3 }, criativos: { ler: 3 }, leadsmkt: { ler: 3 }, verbamkt: { ler: 3, editar: 3 }, integracoes: { ler: 3 },
      contas: { ler: 3 }, oportunidades: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 },
      consumo: { ler: 3 }, chamados: { ler: 3, criar: 3 }, problemas: { ler: 3 }, faturas: { ler: 3 }, auditoria: { ler: 3 }, membrosclientes: { ler: 3 },
      atividades: { ler: 3 }, propostas: { ler: 3 }, metas: { ler: 3, editar: 3 }, artigos: { ler: 3 }, lgpd: { ler: 3 }, custos: { ler: 3 }, implantacoes: { ler: 3 }, incidentes: { ler: 3 },
      modelos: { ler: 3 }, execucoes: { ler: 3 }, avaliacoes: { ler: 3 }, fornecedores: { ler: 3 },
      personalizacao: SO_PARA_SI,
    }, { 'contas.desconto': 2, 'oportunidades.valor': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 2, 'campanhas.gasto': 2, 'leadsmkt.contato': 1 }),
  },
  {
    id: 'eq-comercial', nome: 'Comercial', cor: 'azul', criadaEm: '2026-12-01',
    descricao: 'Vende planos e agentes: cuida do funil, das contas e das propostas.',
    fila: { app: 'vendas', atende: 'interno', ajuda: 'Cliente quer proposta, desconto ou trocar de plano', assuntos: ['Pedido de proposta', 'Desconto', 'Dúvida de cliente', 'Outro'] },
    enviaPara: ['eq-atendimento', 'eq-juridico', 'eq-financeiro', 'eq-marketing', 'eq-ia'],
    acessos: acessos(['vendas', 'contratos'], {
      contas: { ler: 3, criar: 2, editar: 2, atribuir: 2 },
      oportunidades: { ler: 2, criar: 2, editar: 1, apagar: 1, atribuir: 2 },
      contratos: { ler: 2 },
      planos: { ler: 3 },
      agentes: { ler: 2 },
      chamados: FILA_DA_EQUIPE,
      membrosclientes: { ler: 2, criar: 2 },
      atividades: { ler: 2, criar: 2, editar: 1, apagar: 1 },
      propostas: { ler: 2, criar: 2, editar: 1 },
      metas: { ler: 2 },
      artigos: { ler: 3 },
      modelos: { ler: 3 },
      personalizacao: SO_PARA_SI,
    }, { 'contas.desconto': 3, 'oportunidades.valor': 3, 'contratos.valor': 2, 'membrosclientes.email': 2 }),
  },
  {
    id: 'eq-marketing', nome: 'Marketing', cor: 'rosa', criadaEm: '2026-12-22',
    descricao: 'Cuida das campanhas, dos criativos e dos leads. Só gasta depois que a verba é aprovada.',
    fila: { app: 'marketing', atende: 'interno', ajuda: 'Divulgar um projeto, fazer uma arte ou um texto', assuntos: ['Divulgar projeto', 'Arte ou texto', 'Postagem', 'Outro'] },
    enviaPara: ['eq-comercial', 'eq-juridico', 'eq-financeiro', 'eq-ia'],
    acessos: acessos(['marketing'], {
      campanhas: { ler: 3, criar: 3, editar: 3, apagar: 3, atribuir: 2 },
      criativos: { ler: 3, criar: 3, editar: 3, apagar: 3, atribuir: 2 },
      leadsmkt: { ler: 3, criar: 3, editar: 3, atribuir: 2 },
      verbamkt: { ler: 3 },
      integracoes: { ler: 3, editar: 3 },
      planos: { ler: 3 },
      chamados: FILA_DA_EQUIPE,
      artigos: { ler: 3 },
      personalizacao: SO_PARA_SI,
    }, { 'campanhas.gasto': 3, 'leadsmkt.contato': 2, 'oportunidades.valor': 2 }),
  },
  {
    id: 'eq-atendimento', nome: 'Atendimento ao Cliente (N1)', cor: 'teal', criadaEm: '2026-12-01',
    descricao: 'Primeiro contato dos clientes: vê tudo do cliente para ajudar, resolve ou escala para o N2.',
    fila: { app: 'atendimento', atende: 'ambos', ajuda: 'Um cliente precisa de ajuda ou de retorno', assuntos: ['Cliente precisa de ajuda', 'Retorno para cliente', 'Outro'] },
    enviaPara: ['eq-n2', 'eq-comercial', 'eq-financeiro', 'eq-juridico', 'eq-ia'],
    acessos: acessos(['atendimento'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 }, consumo: { ler: 3 }, faturas: { ler: 3 },
      chamados: FILA_DA_EQUIPE,
      problemas: FILA_DA_EQUIPE,
      membrosclientes: { ler: 3, criar: 3, editar: 3 },
      dadosclientes: { ler: 3 },
      vercomo: { ler: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 },
      lgpd: { ler: 3, criar: 3 },
      incidentes: { ler: 3, criar: 3 },
      implantacoes: { ler: 3 },
      conversas: { ler: 3 },
      agendas: { ler: 3, editar: 3 },
      personalizacao: SO_PARA_SI,
    }, { 'agentes.chave': 1, 'contratos.valor': 2, 'faturas.valor': 2, 'contas.desconto': 2, 'dadosclientes.telefone': 1, 'membrosclientes.email': 2 }),
  },
  {
    id: 'eq-n2', nome: 'Suporte Técnico (N2)', cor: 'azul', criadaEm: '2026-12-01',
    descricao: 'Recebe os casos escalados pelo N1 e os pedidos de acesso: investiga agentes, integrações e erros, e entrega acesso.',
    fila: { app: 'atendimento', atende: 'ambos', ajuda: 'Acesso a sistema, erro no CRM ou em um agente', assuntos: ['Acesso a sistema', 'Erro no CRM', 'Erro em agente', 'Outro'] },
    enviaPara: ['eq-atendimento', 'eq-ia', 'eq-central'],
    acessos: acessos(['atendimento', 'ia', 'acessos'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3, editar: 3 }, consumo: { ler: 3 },
      chamados: FILA_DA_EQUIPE,
      problemas: FILA_DA_EQUIPE,
      membrosclientes: { ler: 3, editar: 3 }, dadosclientes: { ler: 3 }, vercomo: { ler: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 }, incidentes: { ler: 3, criar: 3, editar: 3, atribuir: 2 }, implantacoes: { ler: 3 },
      usuarios: { ler: 3, criar: 3, editar: 3, atribuir: 3 }, equipes: { ler: 3 },
      modelos: { ler: 3 }, execucoes: { ler: 3, editar: 3 }, conversas: { ler: 3, editar: 3 }, avaliacoes: { ler: 3 }, agendas: { ler: 3, editar: 3 },
      personalizacao: SO_PARA_SI,
    }, { 'agentes.chave': 2, 'dadosclientes.telefone': 1, 'membrosclientes.email': 2, 'usuarios.email': 2 }),
  },
  {
    id: 'eq-central', nome: 'Central interna', cor: 'cinza', criadaEm: '2026-12-01',
    descricao: 'Atende os colaboradores da LN: equipamentos e dúvidas sobre o CRM.',
    fila: { app: 'atendimento', atende: 'interno', ajuda: 'Equipamento e dúvida sobre como usar o CRM', assuntos: ['Equipamento', 'Dúvida sobre o CRM', 'Outro'] },
    enviaPara: ['eq-n2', 'eq-financeiro', 'eq-juridico'],
    acessos: acessos(['atendimento'], {
      chamados: FILA_DA_EQUIPE,
      problemas: FILA_DA_EQUIPE,
      artigos: { ler: 3, criar: 3, editar: 3 },
      personalizacao: SO_PARA_SI,
    }),
  },
  {
    id: 'eq-ia', nome: 'Técnico de IA', cor: 'roxo', criadaEm: '2026-12-01',
    descricao: 'Constrói, implanta e mantém agentes e automações.',
    fila: { app: 'ia', atende: 'ambos', ajuda: 'Ajuste em agente ou automação nova', assuntos: ['Ajuste em agente', 'Nova automação', 'Outro'] },
    enviaPara: ['eq-n2', 'eq-atendimento', 'eq-comercial', 'eq-marketing', 'eq-juridico'],
    acessos: acessos(['ia', 'atendimento'], {
      contas: { ler: 3 }, planos: { ler: 3 },
      agentes: { ler: 3, editar: 3 },
      consumo: { ler: 3 },
      chamados: FILA_DA_EQUIPE,
      problemas: FILA_DA_EQUIPE,
      vercomo: { ler: 3 },
      implantacoes: { ler: 3, editar: 3, atribuir: 2 },
      incidentes: { ler: 3, criar: 3, editar: 3, atribuir: 2 },
      modelos: { ler: 3, criar: 3, editar: 3 }, execucoes: { ler: 3, editar: 3 }, conversas: { ler: 3, editar: 3 }, avaliacoes: { ler: 3, editar: 3 }, agendas: { ler: 3, editar: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 },
      personalizacao: { ler: 3, criar: 3, editar: 3, apagar: 3 },
    }, { 'agentes.chave': 3, 'consumo.custo': 1 }),
  },
  {
    id: 'eq-financeiro', nome: 'Financeiro', cor: 'verde', criadaEm: '2026-12-01',
    descricao: 'Faturas, recebimentos, custo de IA e margem por cliente.',
    fila: { app: 'financeiro', atende: 'interno', ajuda: 'Nota fiscal, reembolso, cobrança de cliente', assuntos: ['Nota fiscal', 'Reembolso', 'Cobrança de cliente', 'Outro'] },
    enviaPara: ['eq-comercial', 'eq-juridico', 'eq-atendimento', 'eq-ia'],
    acessos: acessos(['financeiro', 'contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 },
      consumo: { ler: 3 }, faturas: { ler: 3, criar: 3, editar: 3 },
      custos: { ler: 3, criar: 3, apagar: 3 }, propostas: { ler: 3 }, metas: { ler: 3 },
      campanhas: { ler: 3 }, chamados: FILA_DA_EQUIPE,
      personalizacao: SO_PARA_SI,
    }, { 'contas.desconto': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 3, 'campanhas.gasto': 2 }),
  },
  {
    id: 'eq-juridico', nome: 'Jurídico', cor: 'ambar', criadaEm: '2026-12-01',
    descricao: 'Contrato-mestre, anexos, LGPD e assinaturas.',
    fila: { app: 'contratos', atende: 'interno', ajuda: 'Revisar contrato, dúvida de LGPD, assinatura', assuntos: ['Revisar contrato', 'Dúvida de LGPD', 'Assinatura', 'Outro'] },
    enviaPara: ['eq-comercial', 'eq-financeiro', 'eq-atendimento', 'eq-ia'],
    acessos: acessos(['contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3, editar: 3 },
      lgpd: { ler: 3, criar: 3, editar: 3, atribuir: 2 }, fornecedores: { ler: 3, editar: 3 }, propostas: { ler: 3 }, artigos: { ler: 3 },
      chamados: FILA_DA_EQUIPE,
      personalizacao: SO_PARA_SI,
    }, { 'contratos.valor': 2 }),
  },
]

// As equipes são as mesmas nos dois CRMs. No da uAIInvest sai só o acesso ao que ela não tem.
// Lá quem conversa com o assinante é o próprio Atendimento, então ele também responde no lugar do agente.
// Todo mundo tem as próprias reuniões e os próprios combinados. A diretoria vê os da empresa, menos as conversas a dois.
const GESTAO: Acessos['tabelas'] = { reunioes: { ler: 1, criar: 1, editar: 1 }, pessoas: { ler: 1, editar: 1 }, iniciativas: { ler: 3, criar: 1, editar: 1 } }
const GESTAO_DE: Record<string, Acessos['tabelas']> = {
  'eq-diretoria': { reunioes: { ler: 3, criar: 3, editar: 3 }, pessoas: { ler: 3, criar: 3, editar: 3 }, iniciativas: { ler: 3, criar: 3, editar: 3 }, sentinelas: { ler: 3, editar: 3 } },
  'eq-ia': { ...GESTAO, sentinelas: { ler: 3, editar: 3 } },
}
export const EQUIPES = TODAS_EQUIPES.map((e): Equipe => {
  const tabelas = Object.fromEntries(Object.entries({ ...e.acessos.tabelas, ...(GESTAO_DE[e.id] ?? GESTAO) }).filter(([t]) => !escondida(t)))
  if (UAI && e.id === 'eq-atendimento') tabelas.conversas = { ler: 3, editar: 3 }
  return { ...e, acessos: { ...e.acessos, apps: ['gestao', ...e.acessos.apps], tabelas } }
})

function interno(id: string, nome: string, email: string, cargo: string, equipes: string[], extra: Partial<Membro> = {}): Membro {
  return { id, contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome, email, cargo, status: 'ativo', equipes, acessos: ACESSO_VAZIO, criadoEm: dia(40), ...extra }
}

function cliente(id: string, contaId: string, nome: string, email: string, papel: Membro['papel'], extra: Partial<Membro> = {}): Membro {
  return { id, contaId, tipo: 'cliente', nome, email, papel, status: 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: dia(15), ...extra }
}

const contatosBase: Omit<Contato, 'id' | 'contaId'>[] = [
  { nome: 'Marcos Lima', telefone: '(31) 98812-4410', origem: 'whatsapp', etapa: 'conversando', criadoPor: 'Agente', atualizadoEm: dia(0) },
  { nome: 'Juliana Rocha', telefone: '(31) 99201-7731', origem: 'whatsapp', etapa: 'cliente', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Rafael Teixeira', telefone: '(11) 97340-2290', origem: 'site', etapa: 'novo', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Beatriz Nunes', telefone: '(31) 99115-0087', origem: 'manual', etapa: 'proposta', criadoPor: 'Membro', atualizadoEm: dia(3) },
  { nome: 'Carlos Menezes', telefone: '(21) 98455-6612', origem: 'whatsapp', etapa: 'perdido', criadoPor: 'Agente', atualizadoEm: dia(6) },
]

// O mesmo sistema, com os dados da uAIInvest
function bancoDaUai(): Banco {
  const agentes = agentesUai(), base = bancoUai({ interno, cliente, numerar }), consumo = gerarConsumo(agentes)
  const b: Banco = { versao: VERSAO_BANCO, equipes: comLideres(EQUIPES), ...base, ...gestaoInicial(), rondas: [], consumo, ...dadosMarketing(MKT_UAI), execucoes: execucoesIniciais(agentes, base.conversas, base.falas), faturas: [], avaliacoes: [], exibicoes: exibicoesIniciais(), paineis: paineisIniciais(), config: { ...configInicial(), politicas: { ...configInicial().politicas, dominioInterno: 'uai.exemplo' } } }
  b.auditoria.sort((x, y) => y.quando.localeCompare(x.quando))
  const pagam = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL && c.status === 'ativa')
  b.faturas = pagam.map((c, i): Fatura => { const itens = itensDaFatura(b, c.id, mes(0)); return { id: `fat-${c.id}`, contaId: c.id, competencia: mes(0), valor: totalItens(itens), status: i === 4 ? 'vencida' : i % 3 === 0 ? 'paga' : 'aberta', vencimento: dia(i === 4 ? 3 : i % 3 === 0 ? 5 : -8), itens } })
  b.avaliacoes = b.conversas.filter((c) => c.situacao === 'encerrada').map((c, i) => ({ ...auditar(b, c), id: `av-${c.id}`, criadaEm: hora(i % 2, 8) }))
  b.rondas = rondasIniciais(b)
  return b
}

export function bancoInicial(): Banco {
  if (UAI) return bancoDaUai()
  const marketing = dadosMarketing()
  const agentes = agentesIniciais()

  const inicial: Banco = {
    versao: VERSAO_BANCO,
    contas: [
      { id: EMPRESA_PRINCIPAL, nome: NOME_EMPRESA, tipo: 'principal', status: 'ativa', desconto: 0, criadaEm: dia(40), codigoConvite: '' },
      { id: 'uai', nome: 'uAIInvest', tipo: 'parceiro', status: 'ativa', segmento: 'investimentos', desconto: 1, criadaEm: dia(38), donoId: 'u-pedro', codigoConvite: 'UAI-7K2P', outroCrm: './uai/', observacao: 'Parceiro fundador: não paga mensalidade, e o consumo é medido. Tem um CRM igual a este só para a equipe dela, com banco separado.' },
      { id: 'clinica', nome: 'Clínica Bem Viver (exemplo)', tipo: 'cliente', status: 'ativa', segmento: 'saude', desconto: 0, criadaEm: dia(20), donoId: 'u-bruna', codigoConvite: 'CBV-4M9Q' },
      { id: 'ana', nome: 'Ana Souza Consultoria (exemplo)', tipo: 'direto', status: 'ativa', segmento: 'servicos', desconto: 0.1, criadaEm: dia(17), donoId: 'u-rafael', codigoConvite: 'ASC-2T8W' },
      { id: 'loja', nome: 'Loja Ponto Certo (exemplo)', tipo: 'cliente', status: 'negociacao', segmento: 'loja', desconto: 0, criadaEm: dia(7), donoId: 'u-bruna', codigoConvite: 'LPC-6H3R' },
      { id: 'pousada', nome: 'Pousada Serena (exemplo)', tipo: 'cliente', status: 'ativa', segmento: 'hospedagem', desconto: 0, criadaEm: dia(23), donoId: 'u-rafael', codigoConvite: 'PSE-3K8D' },
      { id: 'escola', nome: 'Escola Novo Rumo (exemplo)', tipo: 'cliente', status: 'ativa', segmento: 'educacao', desconto: 0, criadaEm: dia(24), donoId: 'u-bruna', codigoConvite: 'ENR-9P2X' },
      { id: 'pet', nome: 'Pet Bicho Feliz (exemplo)', tipo: 'cliente', status: 'ativa', segmento: 'pet', desconto: 0, criadaEm: dia(20), donoId: 'u-bruna', codigoConvite: 'PBF-5T7N' },
      { id: 'lima', nome: 'Lima Advogados (exemplo)', tipo: 'cliente', status: 'ativa', segmento: 'juridico', desconto: 0, criadaEm: dia(19), donoId: 'u-rafael', codigoConvite: 'LAD-8R4C' },
    ],
    equipes: comLideres(EQUIPES), ...gestaoInicial(), rondas: [],
    membros: [
      interno('u-pedro', 'Pedro', 'pedro@ln.exemplo', 'CEO', ['eq-diretoria'], { admin: true }),
      interno('u-helena', 'Helena Castro', 'helena@ln.exemplo', 'Sócia', ['eq-diretoria']),
      interno('u-livia', 'Lívia Nunes', 'livia@ln.exemplo', 'Analista de marketing', ['eq-marketing']),
      interno('u-bruna', 'Bruna Costa', 'bruna@ln.exemplo', 'Executiva de vendas', ['eq-comercial']),
      interno('u-rafael', 'Rafael Mendes', 'rafael@ln.exemplo', 'Executivo de vendas', ['eq-comercial']),
      interno('u-davi', 'Davi Lopes', 'davi@ln.exemplo', 'Analista de atendimento', ['eq-atendimento', 'eq-central']),
      interno('u-julia', 'Júlia Ramos', 'julia@ln.exemplo', 'Analista de atendimento', ['eq-atendimento']),
      interno('u-bruno', 'Bruno Reis', 'bruno@ln.exemplo', 'Analista de suporte técnico', ['eq-n2']),
      interno('u-leo', 'Leo Martins', 'leo@ln.exemplo', 'Engenheiro de IA', ['eq-ia', 'eq-n2']),
      interno('u-carla', 'Carla Dias', 'carla@ln.exemplo', 'Analista financeira', ['eq-financeiro'], {
        // Exemplo de acesso individual: o financeiro dela também acompanha a previsão de vendas
        acessos: acessos(['vendas'], { oportunidades: { ler: 3 } }, { 'oportunidades.valor': 2 }),
      }),
      interno('u-marina', 'Marina Alves', 'marina@ln.exemplo', 'Advogada', ['eq-juridico']),
      interno('u-joana', 'Joana Prado', 'joana@ln.exemplo', 'Vendas', [], { status: 'pendente', areaPedida: 'Comercial', criadoEm: dia(0) }),
      cliente('m-uai-adm', 'uai', 'Admin uAIInvest', 'admin@uai.exemplo', 'admin_cliente'),
      cliente('m-uai-op', 'uai', 'Atendente uAIInvest', 'atendimento@uai.exemplo', 'operador'),
      cliente('m-cli-adm', 'clinica', 'Dra. Paula', 'paula@clinica.exemplo', 'admin_cliente'),
      cliente('m-cli-rec', 'clinica', 'Recepcionista', 'recepcao@clinica.exemplo', 'operador'),
      cliente('m-cli-novo', 'clinica', 'Tiago (novo na clínica)', 'tiago@clinica.exemplo', 'operador', { status: 'pendente', criadoEm: dia(0) }),
      cliente('m-ana', 'ana', 'Ana Souza', 'ana@consultoria.exemplo', 'admin_cliente'),
      cliente('m-loja', 'loja', 'Gerente da loja', 'gerente@loja.exemplo', 'admin_cliente'),
      cliente('m-pousada', 'pousada', 'Sílvia Ramos', 'silvia@pousada.exemplo', 'admin_cliente'),
      cliente('m-escola', 'escola', 'Cláudio Reis', 'claudio@escola.exemplo', 'admin_cliente'),
      cliente('m-escola-sec', 'escola', 'Secretaria da escola', 'secretaria@escola.exemplo', 'operador'),
      cliente('m-pet', 'pet', 'Nádia Lopes', 'nadia@pet.exemplo', 'admin_cliente'),
      cliente('m-lima', 'lima', 'Otávio Lima', 'otavio@lima.exemplo', 'admin_cliente'),
    ],
    oportunidades: [
      { id: 'op-1', titulo: 'Agente de orçamento no WhatsApp', modeloId: 'mo-orcamento', contaId: 'loja', empresa: 'Loja Ponto Certo', contato: 'Gerente da loja', email: 'gerente@loja.exemplo', etapa: 'proposta', valorMensal: 697, origem: 'indicacao', donoId: 'u-bruna', criadaEm: dia(4) },
      { id: 'op-2', titulo: 'Recepção no WhatsApp', modeloId: 'mo-atendimento', contaId: 'clinica', empresa: 'Clínica Bem Viver', contato: 'Dra. Paula', email: 'paula@clinica.exemplo', etapa: 'ganha', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-bruna', criadaEm: dia(21) },
      { id: 'op-3', titulo: 'Atendimento para escritório de contabilidade', modeloId: 'mo-atendimento', empresa: 'Contábil Horizonte', contato: 'Sérgio', email: 'sergio@horizonte.exemplo', etapa: 'qualificacao', valorMensal: 594, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-rafael', criadaEm: dia(2) },
      { id: 'op-4', titulo: 'Copiloto para imobiliária', modeloId: 'mo-leads', empresa: 'Imóveis Serra Azul', contato: 'Luana', email: 'luana@serraazul.exemplo', etapa: 'negociacao', valorMensal: 1244, planoId: 'agente-pro', origem: 'indicacao', donoId: 'u-rafael', criadaEm: dia(8) },
      { id: 'op-5', titulo: 'Site + agente de dúvidas', modeloId: 'mo-atendimento', empresa: 'Academia Movimento', contato: 'Caio', email: 'caio@movimento.exemplo', etapa: 'lead', valorMensal: 294, origem: 'anuncio', campanhaId: 'cp-clinicas', equipeId: 'eq-comercial', criadaEm: dia(0) },
      { id: 'op-6', titulo: 'Automação de cobrança', modeloId: 'mo-cobranca', empresa: 'Escola Aprender', contato: 'Rita', email: 'rita@aprender.exemplo', etapa: 'perdida', valorMensal: 397, origem: 'manual', donoId: 'u-bruna', criadaEm: dia(20) },
      { id: 'op-7', titulo: 'Consultoria com agente essencial', modeloId: 'mo-atendimento', contaId: 'ana', empresa: 'Ana Souza Consultoria', contato: 'Ana Souza', email: 'ana@consultoria.exemplo', etapa: 'ganha', valorMensal: 294, planoId: 'agente-essencial', origem: 'cadastro', donoId: 'u-rafael', criadaEm: dia(18) },
      { id: 'op-8', titulo: 'Confirmação de consultas no WhatsApp', modeloId: 'mo-agendamento', empresa: 'Odonto Serra', contato: 'Renata Prado', email: 'renata@odontoserra.exemplo', etapa: 'qualificacao', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-bruna', criadaEm: dia(9) },
      { id: 'op-9', titulo: 'Agente de dúvidas para estúdio', modeloId: 'mo-atendimento', empresa: 'Pilates Viva', contato: 'Marcelo Dutra', email: 'marcelo@pilatesviva.exemplo', etapa: 'perdida', valorMensal: 294, planoId: 'agente-essencial', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-rafael', criadaEm: dia(6) },
      { id: 'op-10', titulo: 'Reservas no WhatsApp', modeloId: 'mo-reservas', contaId: 'pousada', empresa: 'Pousada Serena', contato: 'Sílvia Ramos', email: 'silvia@pousada.exemplo', etapa: 'ganha', valorMensal: 644, planoId: 'agente-whatsapp', origem: 'indicacao', donoId: 'u-rafael', criadaEm: dia(24) },
      { id: 'op-11', titulo: 'Secretaria virtual', modeloId: 'mo-atendimento', contaId: 'escola', empresa: 'Escola Novo Rumo', contato: 'Cláudio Reis', email: 'claudio@escola.exemplo', etapa: 'ganha', valorMensal: 1244, planoId: 'agente-pro', origem: 'indicacao', donoId: 'u-bruna', criadaEm: dia(25) },
      { id: 'op-12', titulo: 'Agenda do banho e tosa', modeloId: 'mo-agendamento', contaId: 'pet', empresa: 'Pet Bicho Feliz', contato: 'Nádia Lopes', email: 'nadia@pet.exemplo', etapa: 'ganha', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'site', donoId: 'u-bruna', criadaEm: dia(21) },
      { id: 'op-13', titulo: 'Triagem de casos no site', modeloId: 'mo-atendimento', contaId: 'lima', empresa: 'Lima Advogados', contato: 'Otávio Lima', email: 'otavio@lima.exemplo', etapa: 'ganha', valorMensal: 294, planoId: 'agente-essencial', origem: 'site', donoId: 'u-rafael', criadaEm: dia(20) },
    ],
    contratos: [
      { id: 'ct-uai-m', contaId: 'uai', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(38), valorMensal: 0, desconto: 1 , fim: dia(-327), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(38) }, { nome: 'Admin uAIInvest', papel: 'uAIInvest', quando: dia(38) }] },
      { id: 'ct-uai-crm', contaId: 'uai', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: dia(38), valorMensal: 247, desconto: 1 },
      { id: 'ct-uai-a1', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Pesquisa', status: 'assinado', inicio: dia(38), valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a2', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Atendimento', status: 'assinado', inicio: dia(38), valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a3', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente Financeiro', status: 'assinado', inicio: dia(38), valorMensal: 997, desconto: 1 },
      { id: 'ct-cli-m', contaId: 'clinica', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(20), valorMensal: 0, desconto: 0 , fim: dia(-10), renovacaoAutomatica: false, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(20) }, { nome: 'Dra. Paula', papel: 'Clínica Bem Viver', quando: dia(20) }] },
      { id: 'ct-cli-crm', contaId: 'clinica', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: dia(20), valorMensal: 97, desconto: 0 },
      { id: 'ct-cli-a1', contaId: 'clinica', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: dia(20), valorMensal: 397, desconto: 0 , fim: dia(-10), renovacaoAutomatica: false, assinaturas: [{ nome: 'Dra. Paula', papel: 'Clínica Bem Viver', quando: dia(20) }] },
      { id: 'ct-ana-m', contaId: 'ana', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(17), valorMensal: 0, desconto: 0.1 , fim: dia(-49), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(17) }, { nome: 'Ana Souza', papel: 'Ana Souza Consultoria', quando: dia(17) }] },
      { id: 'ct-ana-crm', contaId: 'ana', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: dia(17), valorMensal: 97, desconto: 0.1 },
      { id: 'ct-ana-a1', contaId: 'ana', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial', status: 'assinado', inicio: dia(17), valorMensal: 197, desconto: 0.1 },
      { id: 'ct-loja-m', contaId: 'loja', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'enviado', inicio: dia(7), valorMensal: 0, desconto: 0 , fim: dia(-358), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(7) }] },
      { id: 'ct-pou-m', contaId: 'pousada', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(23), valorMensal: 0, desconto: 0, fim: dia(-342), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(23) }, { nome: 'Sílvia Ramos', papel: 'Pousada Serena', quando: dia(23) }] },
      { id: 'ct-pou-crm', contaId: 'pousada', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: dia(23), valorMensal: 247, desconto: 0 },
      { id: 'ct-pou-a1', contaId: 'pousada', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: dia(23), valorMensal: 397, desconto: 0 },
      { id: 'ct-pou-a2', contaId: 'pousada', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial para o site', status: 'enviado', inicio: dia(4), valorMensal: 197, desconto: 0, implantacao: 390, assinaturas: [{ nome: 'Sílvia Ramos', papel: 'Pousada Serena', quando: dia(4) }] },
      { id: 'ct-esc-m', contaId: 'escola', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(24), valorMensal: 0, desconto: 0, fim: dia(-341), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(24) }, { nome: 'Cláudio Reis', papel: 'Escola Novo Rumo', quando: dia(24) }] },
      { id: 'ct-esc-crm', contaId: 'escola', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: dia(24), valorMensal: 247, desconto: 0 },
      { id: 'ct-esc-a1', contaId: 'escola', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente Pro', status: 'assinado', inicio: dia(24), valorMensal: 997, desconto: 0 },
      { id: 'ct-pet-m', contaId: 'pet', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(20), valorMensal: 0, desconto: 0, fim: dia(-345), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(20) }, { nome: 'Nádia Lopes', papel: 'Pet Bicho Feliz', quando: dia(20) }] },
      { id: 'ct-pet-crm', contaId: 'pet', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: dia(20), valorMensal: 97, desconto: 0 },
      { id: 'ct-pet-a1', contaId: 'pet', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: dia(20), valorMensal: 397, desconto: 0 },
      { id: 'ct-lim-m', contaId: 'lima', tipo: 'mestre', titulo: TITULO_MESTRE, status: 'assinado', inicio: dia(19), valorMensal: 0, desconto: 0, fim: dia(-346), renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: dia(19) }, { nome: 'Otávio Lima', papel: 'Lima Advogados', quando: dia(19) }] },
      { id: 'ct-lim-crm', contaId: 'lima', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: dia(19), valorMensal: 97, desconto: 0 },
      { id: 'ct-lim-a1', contaId: 'lima', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial', status: 'assinado', inicio: dia(19), valorMensal: 197, desconto: 0 },
    ],
    agentes,
    consumo: gerarConsumo(agentes),
    ...atendimentos(),
    faturas: [],
    contatos: [
      ...contatosBase.map((c, i) => ({ ...c, id: `ctt-uai-${i}`, contaId: 'uai' })),
      ...contatosBase.slice(0, 4).map((c, i) => ({ ...c, nome: ['Sônia Prado', 'Tiago Alves', 'Helena Dias', 'Roberto Faria'][i], id: `ctt-cli-${i}`, contaId: 'clinica' })),
      ...contatosBase.slice(0, 2).map((c, i) => ({ ...c, nome: ['Fernanda Luz', 'Paulo Reis'][i], origem: 'site' as const, id: `ctt-ana-${i}`, contaId: 'ana' })),
      ...([['pousada', ['Marta Vieira', 'Igor Salles', 'Família Andrade']], ['escola', ['Patrícia Gomes', 'Renato Cruz', 'Aline Teles']], ['pet', ['Dona Cida', 'Felipe Rosa', 'Bia Martins']], ['lima', ['Jorge Neves', 'Sandra Melo']]] as [string, string[]][])
        .flatMap(([contaId, nomes]) => nomes.map((nome, i) => ({ ...contatosBase[i], nome, id: `ctt-${contaId}-${i}`, contaId }))),
      ...contatosDasCampanhas(marketing.leadsmkt),
    ],
    vendas: [
      { id: 'v-1', contaId: 'uai', contatoId: 'ctt-uai-1', descricao: 'Assinatura anual (exemplo)', valor: 358.8, data: dia(1), registradaPor: 'Agente de Atendimento' },
      { id: 'v-2', contaId: 'clinica', contatoId: 'ctt-cli-1', descricao: 'Pacote 5 sessões', valor: 900, data: dia(2), registradaPor: 'Recepcionista' },
      { id: 'v-3', contaId: 'ana', contatoId: 'ctt-ana-1', descricao: 'Consultoria inicial', valor: 450, data: dia(4), registradaPor: 'Ana Souza' },
    ],
    auditoria: auditoriaInicial(),
    ...marketing,
    ...extras(),
    ...dadosOperacao(agentes),
  }
  inicial.faturas = faturasIniciais(inicial)
  // O auditor já passou nas conversas encerradas dos agentes que são nossos
  inicial.avaliacoes = inicial.conversas.filter((c) => c.situacao === 'encerrada' && c.contaId !== 'uai').map((c, i) => ({ ...auditar(inicial, c), id: `av-${c.id}`, criadaEm: hora(i % 2, 8) }))
  inicial.rondas = rondasIniciais(inicial)
  return inicial
}

// O valor de cada fatura sai do contrato e do consumo, igual ao botão "Gerar faturas"
function faturasIniciais(b: Banco): Fatura[] {
  const uma = (contaId: string, atras: number, status: Fatura['status'], vence: number): Fatura => {
    const itens = itensDaFatura(b, contaId, mes(atras))
    return { id: `fat-${contaId}-${atras}`, contaId, competencia: mes(atras), valor: totalItens(itens), status, vencimento: dia(vence), itens }
  }
  return [
    uma('uai', 1, 'paga', 20), uma('uai', 0, 'aberta', -9), // parceiro: a fatura existe, zerada, para mostrar o que foi usado
    ...['clinica', 'pousada', 'escola', 'lima'].map((c) => uma(c, 0, 'aberta', -9)), uma('ana', 0, 'vencida', 2), uma('pet', 0, 'paga', 4),
  ]
}

// ---------------------------------------------------------------------
// Chamados, ocorrências internas e problemas de exemplo
// ---------------------------------------------------------------------
type SemNumero<T> = Omit<T, 'numero'>

function atendimentos(): Pick<Banco, 'chamados' | 'problemas'> {
  const N1 = ['eq-atendimento']
  const cliente = { origem: 'externo' } as const
  const interno = { contaId: EMPRESA_PRINCIPAL, tipo: 'interno', origem: 'interno', canal: 'interno', nivel: 1 } as const
  const chamados: SemNumero<Chamado>[] = [
    // Atendimento ao Cliente (N1)
    { ...cliente, id: 'ch-2', contaId: 'clinica', titulo: 'Agendar consulta direto na agenda', descricao: 'Hoje o agente só tira dúvidas. Queremos que ele marque na agenda da clínica.', tipo: 'sob_medida', canal: 'portal', categoria: 'Novo agente', nivel: 1, solicitanteId: 'm-cli-adm', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: hora(0, 10), prazo: dia(-2) },
    { ...cliente, id: 'ch-10', contaId: 'pet', titulo: 'Incluir o preço da tosa por tamanho', descricao: 'Hoje ele passa um preço só. Queremos pequeno, médio e grande.', tipo: 'suporte', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-pet', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: hora(0, 7), prazo: dia(-3) },
    { ...cliente, id: 'ch-5', contaId: 'clinica', titulo: 'Recepcionista não consegue entrar no portal', descricao: 'Ela diz que o link de acesso expirou.', tipo: 'suporte', canal: 'telefone', categoria: 'Acesso ao portal', nivel: 1, solicitanteId: 'm-cli-rec', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-atendimento', responsavelId: 'u-julia', criadoEm: hora(0, 8), primeiraRespostaEm: hora(0, 9), prazo: dia(-1), problemaId: 'pb-4' },
    { ...cliente, id: 'ch-11', contaId: 'pousada', titulo: 'Mudar o horário de atendimento no feriado', descricao: 'No fim do ano a recepção funciona em outro horário. O agente precisa avisar.', tipo: 'suporte', canal: 'whatsapp', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-pousada', status: 'aguardando', prioridade: 'media', equipeId: 'eq-atendimento', responsavelId: 'u-davi', criadoEm: hora(2, 10), primeiraRespostaEm: hora(2, 11), pausadoEm: hora(2, 11), prazo: dia(-1) },
    { ...cliente, id: 'ch-6', contaId: 'ana', titulo: 'Dúvida sobre a fatura de dezembro', descricao: 'A fatura veio com 10% de desconto, queria confirmar se vale para sempre.', tipo: 'suporte', canal: 'email', categoria: 'Cobrança', nivel: 1, solicitanteId: 'm-ana', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-atendimento', responsavelId: 'u-davi', criadoEm: dia(8), primeiraRespostaEm: dia(8), resolvidoEm: dia(7), avaliacao: 5, prazo: dia(1) },
    { ...cliente, id: 'ch-7', contaId: 'uai', titulo: 'Exportar conversas do mês para relatório', descricao: 'Precisamos das conversas do Agente de Atendimento em planilha.', tipo: 'suporte', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-uai-adm', status: 'entregue', prioridade: 'media', equipeId: 'eq-atendimento', responsavelId: 'u-julia', criadoEm: dia(12), primeiraRespostaEm: dia(12), resolvidoEm: dia(10), avaliacao: 4, prazo: dia(9) },
    { ...cliente, id: 'ch-9', contaId: 'pousada', titulo: 'Trocar a foto do perfil no WhatsApp', descricao: 'Mudamos a logo da pousada.', tipo: 'suporte', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-pousada', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-atendimento', responsavelId: 'u-davi', criadoEm: hora(6, 11), primeiraRespostaEm: hora(6, 12), resolvidoEm: hora(6, 16), avaliacao: 5, prazo: dia(1) },
    // Suporte Técnico (N2): o que o N1 escalou e os pedidos de acesso
    { ...cliente, id: 'ch-12', contaId: 'pet', titulo: 'Lembrete de banho não chega para alguns clientes', descricao: 'Uns recebem, outros não. Parece que são os números mais antigos.', tipo: 'suporte', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-pet', status: 'triagem', prioridade: 'media', equipeId: 'eq-n2', passouPor: N1, criadoEm: hora(0, 8), primeiraRespostaEm: hora(0, 9), prazo: dia(-3), problemaId: 'pb-1' },
    { ...cliente, id: 'ch-3', contaId: 'ana', titulo: 'Agente respondeu horário errado', descricao: 'No sábado ele disse que eu atendo até 18h, mas é até 12h.', tipo: 'suporte', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-ana', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-leo', criadoEm: dia(2), primeiraRespostaEm: dia(2), prazo: dia(1), problemaId: 'pb-3' },
    { ...cliente, id: 'ch-8', contaId: 'escola', titulo: 'Alguns pais não recebem o boleto', descricao: 'O agente diz que enviou, mas o boleto não chega para quem tem o número antigo.', tipo: 'suporte', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-escola', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-bruno', criadoEm: hora(1, 9), primeiraRespostaEm: hora(1, 10), prazo: dia(-2), problemaId: 'pb-1' },
    { ...cliente, id: 'ch-13', contaId: 'clinica', titulo: 'Agente não consegue ler a agenda', descricao: 'Desde ontem ele responde que a agenda está fora do ar.', tipo: 'suporte', canal: 'telefone', categoria: 'Integração', nivel: 2, solicitanteId: 'm-cli-adm', status: 'aguardando', prioridade: 'alta', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-bruno', criadoEm: hora(1, 15), primeiraRespostaEm: hora(1, 16), pausadoEm: hora(1, 16), prazo: dia(0), problemaId: 'pb-2' },
    { ...cliente, id: 'ch-14', contaId: 'uai', titulo: 'Agente não respondeu entre 2h e 4h', descricao: 'Três clientes escreveram de madrugada e ficaram sem resposta.', tipo: 'suporte', canal: 'portal', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-uai-adm', status: 'entregue', prioridade: 'alta', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-bruno', criadoEm: hora(9, 9), primeiraRespostaEm: hora(9, 10), resolvidoEm: hora(9, 17), avaliacao: 5, prazo: dia(8) },
    { ...cliente, id: 'ch-15', contaId: 'pet', titulo: 'Foto enviada pelo cliente trava a conversa', descricao: 'Quando mandam foto do cachorro o agente para de responder.', tipo: 'suporte', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-pet', status: 'entregue', prioridade: 'media', equipeId: 'eq-n2', passouPor: N1, responsavelId: 'u-leo', criadoEm: hora(15, 10), primeiraRespostaEm: hora(15, 14), resolvidoEm: hora(11, 16), avaliacao: 3, prazo: dia(12) },
    { ...interno, id: 'ch-i13', titulo: 'Lívia não vê as campanhas', descricao: 'Mudei de área e o Hub de Marketing não aparece.', categoria: 'Acesso a sistema', nivel: 2, solicitanteId: 'u-livia', status: 'entregue', prioridade: 'media', equipeId: 'eq-n2', responsavelId: 'u-bruno', criadoEm: hora(4, 9), primeiraRespostaEm: hora(4, 10), resolvidoEm: hora(4, 10), avaliacao: 5, prazo: dia(1) },
    { ...interno, id: 'ch-i1', titulo: 'Acesso ao Financeiro para acompanhar comissões', descricao: 'Preciso ver as faturas pagas dos meus clientes para calcular comissão.', categoria: 'Acesso a sistema', nivel: 2, solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-n2', criadoEm: hora(0, 11), prazo: dia(-3) },
    { ...interno, id: 'ch-i12', titulo: 'Cadastro novo: Joana Prado', descricao: 'Se cadastrou como colaboradora da LN. Cargo: Vendas. Disse que trabalha em: Comercial.', categoria: 'Acesso a sistema', nivel: 2, solicitanteId: 'u-joana', membroId: 'u-joana', status: 'triagem', prioridade: 'alta', equipeId: 'eq-n2', criadoEm: hora(0, 9), prazo: dia(-1) },
    // Central interna
    { ...interno, id: 'ch-i10', titulo: 'Monitor piscando na mesa do Rafael', descricao: 'Começou hoje cedo. Já troquei o cabo.', categoria: 'Equipamento', solicitanteId: 'u-rafael', status: 'triagem', prioridade: 'media', equipeId: 'eq-central', criadoEm: hora(0, 9), prazo: dia(-3) },
    { ...interno, id: 'ch-i2', titulo: 'Notebook novo para o Bruno', descricao: 'Começou no N2 e ainda usa o computador pessoal.', categoria: 'Equipamento', solicitanteId: 'u-pedro', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-central', responsavelId: 'u-davi', criadoEm: hora(2, 9), primeiraRespostaEm: hora(2, 10), prazo: dia(-1) },
    { ...interno, id: 'ch-i11', titulo: 'Como exporto as faturas do mês?', descricao: 'Quero mandar para o contador.', categoria: 'Dúvida sobre o CRM', solicitanteId: 'u-carla', status: 'aguardando', prioridade: 'baixa', equipeId: 'eq-central', responsavelId: 'u-davi', criadoEm: hora(1, 14), primeiraRespostaEm: hora(1, 15), pausadoEm: hora(1, 15), prazo: dia(-6) },
    { ...interno, id: 'ch-i3', titulo: 'Como filtro oportunidades por responsável?', descricao: 'Não achei o filtro no Hub de Vendas.', categoria: 'Dúvida sobre o CRM', solicitanteId: 'u-rafael', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-central', responsavelId: 'u-davi', criadoEm: dia(6), primeiraRespostaEm: dia(6), resolvidoEm: dia(6), avaliacao: 5, prazo: dia(-1) },
    // Técnico de IA
    { ...cliente, id: 'ch-1', contaId: 'loja', titulo: 'Agente que consulta estoque e manda orçamento', descricao: 'Cliente pergunta no WhatsApp se tem o produto; o agente consulta o estoque e manda orçamento com link de pagamento.', tipo: 'sob_medida', canal: 'portal', categoria: 'Novo agente', nivel: 2, solicitanteId: 'm-loja', status: 'proposta', prioridade: 'media', equipeId: 'eq-ia', passouPor: N1, responsavelId: 'u-leo', criadoEm: dia(3), primeiraRespostaEm: dia(3), prazo: dia(-4), valorProjeto: 4500, valorMensal: 697 },
    { ...cliente, id: 'ch-4', contaId: 'uai', titulo: 'Novo relatório semanal do Agente de Pesquisa', descricao: 'Resumo da semana enviado toda segunda para os assinantes.', tipo: 'sob_medida', canal: 'email', categoria: 'Novo agente', nivel: 2, solicitanteId: 'm-uai-adm', status: 'aprovado', prioridade: 'baixa', equipeId: 'eq-ia', passouPor: N1, criadoEm: dia(5), primeiraRespostaEm: dia(5), prazo: dia(-10), valorProjeto: 0, valorMensal: 0 },
    { ...interno, id: 'ch-i9', titulo: 'Tirar telefone do relatório de conversas', descricao: 'O relatório do Agente de Atendimento mostra o telefone inteiro. Precisa mascarar.', categoria: 'Ajuste em agente', solicitanteId: 'u-marina', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-ia', responsavelId: 'u-leo', criadoEm: hora(0, 9), primeiraRespostaEm: hora(0, 10), prazo: dia(-1) },
    // Outras áreas
    { ...interno, id: 'ch-i4', titulo: 'Revisar cláusula de multa da Imóveis Serra Azul', descricao: 'A Luana pediu multa menor se cancelar antes de 6 meses. Pode?', categoria: 'Revisar contrato', solicitanteId: 'u-rafael', status: 'triagem', prioridade: 'media', equipeId: 'eq-juridico', criadoEm: hora(0, 9), prazo: dia(-3) },
    { ...interno, id: 'ch-i5', titulo: 'Nota da Clínica Bem Viver saiu sem o CNPJ', descricao: 'O contador da clínica devolveu. Precisa emitir de novo com o CNPJ.', categoria: 'Nota fiscal', solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-financeiro', criadoEm: hora(1, 15), prazo: dia(-2) },
    { ...interno, id: 'ch-i6', titulo: 'Ana Souza quer saber do plano com WhatsApp', descricao: 'Ela perguntou no atendimento quanto fica para trocar o Agente Essencial pelo Agente WhatsApp.', categoria: 'Pedido de proposta', solicitanteId: 'u-davi', status: 'triagem', prioridade: 'media', equipeId: 'eq-comercial', criadoEm: hora(0, 8), prazo: dia(-3) },
    { ...interno, id: 'ch-i7', titulo: 'Arte para a proposta da Loja Ponto Certo', descricao: 'Uma capa com o agente de orçamento funcionando no celular.', categoria: 'Arte ou texto', solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-marketing', criadoEm: hora(0, 10), prazo: dia(-3) },
    { ...interno, id: 'ch-i8', titulo: 'Divulgar o agente de orçamento para lojas', descricao: 'A Loja Ponto Certo está testando e deu certo. Dá para anunciar para outras lojas?', categoria: 'Divulgar projeto', solicitanteId: 'u-leo', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-marketing', responsavelId: 'u-livia', criadoEm: hora(2, 14), primeiraRespostaEm: hora(2, 16), prazo: dia(-1) },
  ]
  const problemas: SemNumero<Problema>[] = [
    { id: 'pb-1', titulo: 'WhatsApp não entrega para número antigo, sem o 9', descricao: 'Mensagens saem do agente e não chegam em contatos importados de agendas velhas.', causa: 'Contatos importados sem o nono dígito.', contorno: 'Corrigir o número no cadastro do contato e pedir para o agente reenviar.', status: 'aguardando', prioridade: 'alta', equipeId: 'eq-n2', responsavelId: 'u-bruno', criadoPorId: 'u-bruno', criadoEm: hora(1, 11) },
    { id: 'pb-2', titulo: 'Agenda externa devolve erro 500', descricao: 'A integração com a agenda das clínicas parou de responder.', contorno: 'O agente anota o pedido e a recepção confirma por mensagem.', status: 'identificado', prioridade: 'alta', equipeId: 'eq-n2', criadoPorId: 'u-bruno', criadoEm: hora(1, 17) },
    { id: 'pb-3', titulo: 'Horário de sábado voltou ao antigo na atualização', descricao: 'A versão nova do agente subiu com a tabela de horários de antes.', causa: 'A base de horários não entrou no pacote da versão 3.', contorno: 'Conferir o horário na conversa antes de confirmar.', status: 'assistida', prioridade: 'media', equipeId: 'eq-n2', responsavelId: 'u-leo', criadoPorId: 'u-leo', criadoEm: hora(1, 10) },
    { id: 'pb-4', titulo: 'Link de acesso ao portal vence rápido demais', descricao: 'Quem abre o e-mail mais tarde já encontra o link vencido.', contorno: 'Reenviar o acesso e pedir para a pessoa abrir na hora.', status: 'identificado', prioridade: 'media', equipeId: 'eq-atendimento', responsavelId: 'u-julia', criadoPorId: 'u-julia', criadoEm: hora(0, 10) },
  ]
  return numerar(chamados, problemas)
}

// Numera na ordem em que chegaram
function numerar(chamados: SemNumero<Chamado>[], problemas: SemNumero<Problema>[]): Pick<Banco, 'chamados' | 'problemas'> {
  const ordem = [...chamados.map((c) => ({ id: c.id, em: c.criadoEm, p: c.origem === 'interno' ? 'OC' : 'CH' })), ...problemas.map((p) => ({ id: p.id, em: p.criadoEm, p: 'PB' }))].sort((x, y) => x.em.localeCompare(y.em))
  const numero = (id: string) => { const i = ordem.findIndex((o) => o.id === id); return `${ordem[i].p}-${String(i + 1).padStart(4, '0')}` }
  return { chamados: chamados.map((c) => ({ ...c, numero: numero(c.id) })), problemas: problemas.map((p) => ({ ...p, numero: numero(p.id) })) }
}

function auditoriaInicial(): Banco['auditoria'] {
  return [
    { id: 'au-9', quando: hora(0, 9), quem: 'Agente de Atendimento', contaId: 'uai', acao: 'Venda registrada', detalhe: 'Assinatura anual (exemplo) — R$ 358,80', categoria: 'dados' },
    { id: 'au-8', quando: hora(0, 8), quem: 'Joana Prado', contaId: EMPRESA_PRINCIPAL, acao: 'Pediu acesso como colaborador', detalhe: 'joana@ln.exemplo · área: Comercial', categoria: 'acesso' },
    { id: 'au-7', quando: hora(1, 16), quem: 'Tiago (novo na clínica)', contaId: 'clinica', acao: 'Pediu para entrar na empresa', detalhe: 'tiago@clinica.exemplo com código de convite', categoria: 'acesso' },
    { id: 'au-6b', quando: hora(1, 15), quem: 'Lívia Nunes', contaId: EMPRESA_PRINCIPAL, acao: 'Campanha enviada para aprovação', detalhe: 'Orçamento automático para lojas · R$ 25,00 por dia', categoria: 'dados' },
    { id: 'au-6', quando: hora(1, 14), quem: 'Dra. Paula', contaId: 'clinica', acao: 'Chamado aberto', detalhe: 'Agendar consulta direto na agenda', categoria: 'dados' },
    { id: 'au-5', quando: hora(2, 11), quem: 'Ana Souza', contaId: 'ana', acao: 'Chamado aberto', detalhe: 'Agente respondeu horário errado', categoria: 'dados' },
    { id: 'au-4', quando: hora(3, 10), quem: 'Bruna Costa', contaId: 'loja', acao: 'Proposta enviada', detalhe: 'PRO-0003 · Loja Ponto Certo', categoria: 'dados' },
    { id: 'au-3', quando: hora(9, 15), quem: 'Dra. Paula', contaId: 'clinica', acao: 'Contrato assinado', detalhe: 'Contrato-mestre — Clínica Bem Viver', categoria: 'dados' },
    { id: 'au-2', quando: hora(10, 9), quem: 'Pedro', contaId: EMPRESA_PRINCIPAL, acao: 'Equipes criadas', detalhe: 'Diretoria, Comercial, Marketing, Atendimento, Técnico de IA, Financeiro, Jurídico', categoria: 'acesso' },
    { id: 'au-1', quando: hora(20, 9), quem: 'Sistema', contaId: EMPRESA_PRINCIPAL, acao: 'Banco criado', detalhe: 'Maquete iniciada com dados de exemplo.', categoria: 'dados' },
  ]
}

function extras(): Pick<Banco, 'atividades' | 'propostas' | 'metas' | 'artigos' | 'mensagens' | 'lgpd' | 'custos' | 'implantacoes' | 'incidentes' | 'exibicoes' | 'paineis' | 'config'> {
  return {
    atividades: [
      { id: 'at-1', tipo: 'ligacao', titulo: 'Ligar para a Luana sobre o desconto', oportunidadeId: 'op-4', donoId: 'u-rafael', quando: dia(0), concluida: false },
      { id: 'at-2', tipo: 'reuniao', titulo: 'Demonstração do agente de orçamento', contaId: 'loja', oportunidadeId: 'op-1', donoId: 'u-bruna', quando: dia(-1), concluida: false, notas: 'Levar exemplo com estoque real da loja.' },
      { id: 'at-3', tipo: 'email', titulo: 'Enviar caso de uso da clínica para a Contábil Horizonte', oportunidadeId: 'op-3', donoId: 'u-rafael', quando: dia(1), concluida: false },
      { id: 'at-4', tipo: 'tarefa', titulo: 'Qualificar lead da Academia Movimento', oportunidadeId: 'op-5', donoId: 'u-bruna', quando: dia(0), concluida: false },
      { id: 'at-5', tipo: 'reuniao', titulo: 'Reunião de acompanhamento com a Dra. Paula', contaId: 'clinica', donoId: 'u-bruna', quando: dia(-3), concluida: false },
      { id: 'at-6', tipo: 'ligacao', titulo: 'Boas-vindas para a Ana Souza', contaId: 'ana', donoId: 'u-rafael', quando: dia(5), concluida: true },
    ],
    propostas: [
      { id: 'pr-1', numero: 'PRO-0001', oportunidadeId: 'op-2', empresa: 'Clínica Bem Viver', itens: [{ planoId: 'crm-start', qtd: 1 }, { planoId: 'agente-whatsapp', qtd: 1 }], desconto: 0, validade: dia(5), status: 'aceita', donoId: 'u-bruna', criadaEm: dia(14) },
      { id: 'pr-2', numero: 'PRO-0002', oportunidadeId: 'op-7', empresa: 'Ana Souza Consultoria', itens: [{ planoId: 'crm-start', qtd: 1 }, { planoId: 'agente-essencial', qtd: 1 }], desconto: 0.1, validade: dia(2), status: 'aceita', donoId: 'u-rafael', criadaEm: dia(11) },
      { id: 'pr-3', numero: 'PRO-0003', oportunidadeId: 'op-1', empresa: 'Loja Ponto Certo', itens: [{ planoId: 'crm-start', qtd: 1 }, { planoId: 'sob-medida', qtd: 1, modeloId: 'mo-orcamento' }], implantacao: 4500, desconto: 0, validade: dia(-12), status: 'enviada', donoId: 'u-bruna', criadaEm: dia(3) },
      { id: 'pr-4', numero: 'PRO-0004', oportunidadeId: 'op-4', empresa: 'Imóveis Serra Azul', itens: [{ planoId: 'crm-pro', qtd: 1 }, { planoId: 'agente-pro', qtd: 1, modeloId: 'mo-leads' }], implantacao: 390, desconto: 0.05, validade: dia(-7), status: 'rascunho', donoId: 'u-rafael', criadaEm: dia(1) },
    ],
    metas: [
      { id: 'mt-1', donoId: 'u-bruna', mes: mes(0), valor: 2500 },
      { id: 'mt-2', donoId: 'u-rafael', mes: mes(0), valor: 2500 },
    ],
    artigos: [
      { id: 'kb-1', titulo: 'Cliente não consegue entrar no portal', categoria: 'Acesso', publico: true, autorId: 'u-davi', atualizadoEm: dia(3), usos: 14, conteudo: '1. Confira em Usuários dos clientes se a pessoa está Ativa (e não Esperando ou Bloqueada).\n2. Se estiver esperando, peça ao administrador da empresa para aprovar, ou aprove pelo atendimento.\n3. Use "Reenviar acesso" para mandar um novo link.\n4. Se ainda não der, abra o portal com "Ver como o cliente" e veja o que ele vê.' },
      { id: 'kb-2', titulo: 'Agente respondendo informação errada', categoria: 'Agentes', publico: false, autorId: 'u-leo', atualizadoEm: dia(2), usos: 6, conteudo: '1. Peça ao cliente o print da conversa e o horário.\n2. Abra um chamado de Suporte com prioridade Alta na fila do Técnico de IA.\n3. O técnico corrige a base de conhecimento, cria um teste com a mesma pergunta e publica a versão nova.\n4. Responda ao cliente com o que foi ajustado.' },
      { id: 'kb-3', titulo: 'Como funciona o excedente de respostas', categoria: 'Cobrança', publico: true, autorId: 'u-carla', atualizadoEm: dia(7), usos: 9, conteudo: 'Cada plano tem uma franquia de respostas por mês. Acima dela, cobramos R$ 0,05 por resposta no CRM/site e R$ 0,15 no WhatsApp. O cliente vê o uso em Meus agentes, e avisamos quando chegar em 80% e em 100%.' },
      { id: 'kb-4', titulo: 'Como convidar alguém da empresa para o portal', categoria: 'Acesso', publico: true, autorId: 'u-davi', atualizadoEm: dia(10), usos: 21, conteudo: 'O administrador da empresa vai em Membros, copia o código de convite e manda para a pessoa. Ela escolhe Sou cliente → Minha empresa já usa, digita o código, e o administrador aprova.' },
      { id: 'kb-6', titulo: 'Como pedir acesso a um sistema', categoria: 'Acesso', publico: false, autorId: 'u-bruno', atualizadoEm: dia(1), usos: 11, conteudo: '1. Abra a Central de ajuda e escolha Suporte Técnico (N2), assunto Acesso a sistema.\n2. Diga o que você precisa ver ou fazer, e por quê.\n3. O suporte entrega o acesso pela própria ocorrência. Você entra de novo e já aparece.\n4. Diretoria e Suporte Técnico são equipes protegidas: só um administrador coloca gente nelas.' },
      { id: 'kb-5', titulo: 'Pedido de exclusão de dados (LGPD)', categoria: 'Jurídico', publico: false, autorId: 'u-marina', atualizadoEm: dia(15), usos: 3, conteudo: 'Registre o pedido em Contratos e Jurídico → LGPD. O prazo de resposta é de 15 dias. Nunca apague nada sem o jurídico confirmar quem é o titular e se há obrigação legal de guardar.' },
    ],
    mensagens: [
      { id: 'ms-1', chamadoId: 'ch-3', autor: 'Ana Souza', tipo: 'cliente', texto: 'No sábado o agente disse que eu atendo até 18h, mas é até 12h. Um cliente veio à tarde e encontrou fechado.', quando: hora(2, 11) },
      { id: 'ms-2', chamadoId: 'ch-3', autor: 'Leo Martins', tipo: 'resposta', texto: 'Oi Ana, desculpa pelo transtorno. Já achamos o problema: o horário de sábado estava errado na base do agente. Corrigimos hoje e avisamos quando estiver no ar.', quando: hora(2, 14) },
      { id: 'ms-3', chamadoId: 'ch-3', autor: 'Leo Martins', tipo: 'nota', texto: 'Base de horários atualizada. Falta testar e publicar a versão 3.', quando: hora(1, 10) },
      { id: 'ms-4', chamadoId: 'ch-2', autor: 'Dra. Paula', tipo: 'cliente', texto: 'Queremos que o agente marque direto na agenda, sem a recepcionista precisar confirmar.', quando: hora(1, 14) },
      { id: 'ms-5', chamadoId: 'ch-1', autor: 'Gerente da loja', tipo: 'cliente', texto: 'Precisamos que ele consulte o estoque e mande orçamento com link de pagamento.', quando: hora(3, 9) },
      { id: 'ms-6', chamadoId: 'ch-1', autor: 'Leo Martins', tipo: 'resposta', texto: 'Recebido! Mandamos a proposta com escopo e prazo. Qualquer dúvida é só responder aqui.', quando: hora(3, 15) },
      { id: 'ms-7', chamadoId: 'ch-5', autor: 'Recepcionista', tipo: 'cliente', texto: 'Cliquei no link do e-mail e apareceu que expirou.', quando: hora(0, 8) },
      { id: 'ms-7b', chamadoId: 'ch-5', autor: 'Júlia Ramos', tipo: 'resposta', texto: 'Oi! Já reenviei o acesso. Abra o e-mail agora, porque o link vence rápido.', quando: hora(0, 9) },
      { id: 'ms-8', chamadoId: 'ch-i1', autor: 'Bruna Costa', tipo: 'cliente', texto: 'Só preciso ler, não mexer em nada.', quando: hora(0, 11, 5) },
      { id: 'ms-9', chamadoId: 'ch-i2', autor: 'Davi Lopes', tipo: 'resposta', texto: 'Pedido feito ao fornecedor, chega na quinta.', quando: hora(2, 10) },
      { id: 'ms-10', chamadoId: 'ch-11', autor: 'Davi Lopes', tipo: 'resposta', texto: 'Oi Sílvia! Me passa os dias e os horários do feriado que eu já deixo o agente avisando?', quando: hora(2, 11) },
      { id: 'ms-11', chamadoId: 'ch-13', autor: 'Bruno Reis', tipo: 'resposta', texto: 'Dra. Paula, a senha da agenda mudou? Preciso da nova para ligar o agente de volta. Mande pelo cofre de senhas, não por aqui.', quando: hora(1, 16) },
      { id: 'ms-12', chamadoId: 'ch-13', autor: 'Bruno Reis', tipo: 'nota', texto: 'A integração devolve erro 500 desde as 14h. Liguei no problema da agenda externa.', quando: hora(1, 17) },
      { id: 'ms-13', chamadoId: 'ch-12', autor: 'Júlia Ramos', tipo: 'resposta', texto: 'Oi Nádia, achei outros casos parecidos. Passei para o suporte técnico olhar e volto com a resposta.', quando: hora(0, 9) },
      { id: 'ms-15', chamadoId: 'ch-14', autor: 'Bruno Reis', tipo: 'resposta', texto: 'O servidor reiniciou de madrugada e o agente não voltou sozinho. Agora ele volta, e recebemos um aviso se parar de novo.', quando: hora(9, 17) },
      { id: 'ms-16', chamadoId: 'ch-15', autor: 'Leo Martins', tipo: 'resposta', texto: 'Corrigido: com foto, o agente responde que recebeu e segue a conversa.', quando: hora(11, 16) },
      { id: 'ms-17', chamadoId: 'ch-i13', autor: 'Bruno Reis', tipo: 'resposta', texto: 'Pronto, Lívia. Você entrou em Marketing. O acesso já está valendo.', quando: hora(4, 10) },
      { id: 'ms-14', chamadoId: 'ch-i11', autor: 'Davi Lopes', tipo: 'resposta', texto: 'Oi Carla! Você quer só as pagas ou todas as do mês?', quando: hora(1, 15) },
    ],
    lgpd: [
      { id: 'lg-1', contaId: 'clinica', titular: 'Roberto Faria', email: 'roberto@exemplo.com', tipo: 'exclusao', status: 'em_analise', abertaEm: dia(6), prazo: dia(-9), responsavelId: 'u-marina' },
      { id: 'lg-2', contaId: 'uai', titular: 'Carlos Menezes', email: 'carlos@exemplo.com', tipo: 'acesso', status: 'aberta', abertaEm: dia(1), prazo: dia(-14) },
    ],
    custos: [
      { id: 'cu-1', descricao: 'Supabase Pro (banco e login)', categoria: 'infra', valorMensal: 144.25, desde: dia(40) },
      { id: 'cu-2', descricao: 'Servidor dos agentes', categoria: 'infra', valorMensal: 115.4, desde: dia(40) },
      { id: 'cu-3', descricao: 'Domínio e e-mail', categoria: 'ferramenta', valorMensal: 45, desde: dia(40) },
      { id: 'cu-4', descricao: 'Assinatura eletrônica de contratos', categoria: 'ferramenta', valorMensal: 89, desde: dia(40) },
      { id: 'cu-5', descricao: 'Contador', categoria: 'outros', valorMensal: 450, desde: dia(40) },
    ],
    implantacoes: implantacoesIniciais(),
    incidentes: [
      { id: 'in-1', agenteId: 'ag-ana-site', contaId: 'ana', quando: hora(2, 10), tipo: 'resposta_ruim', descricao: 'Informou horário de sábado errado (18h em vez de 12h).', resolvido: false },
      { id: 'in-2', agenteId: 'ag-clinica-whats', contaId: 'clinica', quando: hora(4, 19), tipo: 'lentidao', descricao: 'Respostas levando mais de 20 segundos entre 19h e 19h30.', resolvido: true, vezes: 3, correcao: 'A base tinha um texto repetido que deixava cada resposta mais pesada. Tiramos e o tempo voltou ao normal.', resolvidoEm: hora(3, 9), responsavelId: 'u-leo' },
      { id: 'in-3', agenteId: 'ag-uai-atendimento', contaId: 'uai', quando: hora(6, 3), tipo: 'erro', descricao: 'Falha ao enviar mensagem pelo WhatsApp (número desconectado por 12 min).', resolvido: true, aviso: { texto: 'O WhatsApp ficou desconectado por 12 minutos. As mensagens desse tempo já foram respondidas.', quando: hora(6, 4) }, correcao: 'O celular do número ficou sem internet. Reconectado, e agora a desconexão abre incidente sozinha.', resolvidoEm: hora(6, 5), responsavelId: 'u-bruno' },
      { id: 'in-4', agenteId: 'ag-clinica-whats', contaId: 'clinica', quando: hora(0, 15), tipo: 'erro', descricao: 'Agente não conseguiu consultar a agenda (integração devolveu erro 500).', resolvido: false },
      { id: 'in-5', agenteId: 'ag-uai-pesquisa', contaId: 'uai', quando: hora(1, 9), tipo: 'lentidao', descricao: 'Relatório de pesquisa demorando mais de 1 minuto.', resolvido: false, responsavelId: 'u-leo' },
    ],
    exibicoes: exibicoesIniciais(),
    paineis: paineisIniciais(),
    config: configInicial(),
  }
}

export const configInicial = (): Banco['config'] => ({
  sla: { alta: { resposta: 2, solucao: 24 }, media: { resposta: 8, solucao: 72 }, baixa: { resposta: 24, solucao: 168 } },
  politicas: { aprovacaoInterna: true, dominioInterno: 'ln.exemplo', doisFatores: true, sessaoDias: 30, bloquearAposInatividadeDias: 60, revisaoAcessosMeses: 3, ajudaPara: ['eq-central', 'eq-n2'] },
  marketing: configMarketing(),
  agentes: {
    avisosFranquia: [80, 100], limitePadrao: 150, guardaDias: 180, horaSuporte: META.hora_equipe, horasPorChamado: 0.5,
    avisoIA: 'Oi! Sou o assistente virtual da {empresa}. Se preferir falar com uma pessoa, é só pedir.',
  },
})

export function gerarCodigoConvite(nome: string) {
  const letras = nome.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X')
  const sufixo = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${letras}-${sufixo}`
}
