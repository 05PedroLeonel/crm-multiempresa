import planosJson from './planos.json'
import { exibicoesIniciais, paineisIniciais } from './personalizacao'
import { configMarketing, contatosDasCampanhas, dadosMarketing } from './marketing'
import { aleatorio, dia, hora, mes } from '../lib/datas'
import type { Agente, Banco, Consumo, Contato, Equipe, Fatura, Membro, Plano } from '../types'
import { ACESSO_VAZIO, type Acessos, type AppId, type CampoId, type Nivel, type Privilegio, type TabelaId } from '../lib/acessos'

export const PLANOS = planosJson.planos as Plano[]
export const META = planosJson.meta
export const planoPorId = (id: string) => PLANOS.find((p) => p.id === id)

export const EMPRESA_PRINCIPAL = 'ln'
export const NOME_EMPRESA = 'LN'
export const VERSAO_BANCO = 9

export { dia } from '../lib/datas'

function acessos(apps: AppId[], tabelas: Partial<Record<TabelaId, Partial<Record<Privilegio, Nivel>>>>, campos: Partial<Record<CampoId, 0 | 1 | 2 | 3>> = {}): Acessos {
  return { apps, tabelas, campos }
}

const USO: Record<string, number> = {
  'ag-uai-pesquisa': 0.8,
  'ag-uai-atendimento': 0.55,
  'ag-uai-financeiro': 0.35,
  'ag-clinica-whats': 0.9,
  'ag-ana-site': 0.4,
  'ag-pousada-reservas': 0.7,
  'ag-escola-secretaria': 0.5,
  'ag-pet-agenda': 0.45,
  'ag-lima-triagem': 0.55,
}

function gerarConsumo(agentes: Agente[]): Consumo[] {
  const rnd = aleatorio(42)
  const linhas: Consumo[] = []
  for (const ag of agentes) {
    const plano = planoPorId(ag.planoId)
    if (!plano || !plano.tokens_medios_por_resposta || ag.status !== 'ativo') continue
    const porDia = (plano.respostas_incluidas * (USO[ag.id] ?? 0.5)) / 30
    for (let i = 29; i >= 0; i--) {
      const respostas = Math.max(0, Math.round(porDia * (0.6 + rnd() * 0.8)))
      const t = plano.tokens_medios_por_resposta
      linhas.push({
        id: `cs-${ag.id}-${i}`, agenteId: ag.id, contaId: ag.contaId, data: dia(i), respostas,
        tokensEntrada: respostas * t.entrada, tokensCache: respostas * t.em_cache, tokensSaida: respostas * t.saida,
        custoIA: respostas * plano.custo_ia_por_resposta, custoWhats: respostas * plano.custo_whatsapp_por_resposta,
      })
    }
  }
  return linhas
}

const EQUIPES: Equipe[] = [
  {
    id: 'eq-diretoria', nome: 'Diretoria', cor: 'coral', criadaEm: '2026-12-01',
    descricao: 'Vê o resumo geral da empresa e todas as áreas, sem mexer no dia a dia. Aprova a verba de marketing.',
    acessos: acessos(['vendas', 'marketing', 'atendimento', 'contratos', 'financeiro', 'ia'], {
      iniciogeral: { ler: 3 }, campanhas: { ler: 3 }, criativos: { ler: 3 }, leadsmkt: { ler: 3 }, verbamkt: { ler: 3, editar: 3 }, integracoes: { ler: 3 },
      contas: { ler: 3 }, oportunidades: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 },
      consumo: { ler: 3 }, chamados: { ler: 3 }, faturas: { ler: 3 }, auditoria: { ler: 3 }, membrosclientes: { ler: 3 },
      atividades: { ler: 3 }, propostas: { ler: 3 }, metas: { ler: 3, editar: 3 }, artigos: { ler: 3 }, lgpd: { ler: 3 }, custos: { ler: 3 }, implantacoes: { ler: 3 }, incidentes: { ler: 3 },
    }, { 'contas.desconto': 2, 'oportunidades.valor': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 2, 'campanhas.gasto': 2, 'leadsmkt.contato': 1 }),
  },
  {
    id: 'eq-comercial', nome: 'Comercial', cor: 'azul', criadaEm: '2026-12-01',
    descricao: 'Vende planos e agentes: cuida do funil, das contas e das propostas.',
    acessos: acessos(['vendas', 'contratos'], {
      contas: { ler: 3, criar: 3, editar: 2, atribuir: 2 },
      oportunidades: { ler: 2, criar: 3, editar: 1, apagar: 1, atribuir: 2 },
      contratos: { ler: 2, criar: 2 },
      planos: { ler: 3 },
      agentes: { ler: 2 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
      membrosclientes: { ler: 2, criar: 2 },
      atividades: { ler: 2, criar: 3, editar: 1, apagar: 1 },
      propostas: { ler: 2, criar: 3, editar: 1 },
      metas: { ler: 2 },
      artigos: { ler: 3 },
    }, { 'contas.desconto': 3, 'oportunidades.valor': 3, 'contratos.valor': 2, 'membrosclientes.email': 2 }),
  },
  {
    id: 'eq-marketing', nome: 'Marketing', cor: 'rosa', criadaEm: '2026-12-22',
    descricao: 'Cuida das campanhas, dos criativos e dos leads. Só gasta depois que a verba é aprovada.',
    acessos: acessos(['marketing'], {
      campanhas: { ler: 3, criar: 3, editar: 3, apagar: 3 },
      criativos: { ler: 3, criar: 3, editar: 3, apagar: 3 },
      leadsmkt: { ler: 3, criar: 3, editar: 3 },
      verbamkt: { ler: 3 },
      integracoes: { ler: 3, editar: 3 },
      planos: { ler: 3 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
      artigos: { ler: 3 },
    }, { 'campanhas.gasto': 3, 'leadsmkt.contato': 2, 'oportunidades.valor': 2 }),
  },
  {
    id: 'eq-atendimento', nome: 'Atendimento ao Cliente (N1)', cor: 'teal', criadaEm: '2026-12-01',
    descricao: 'Primeiro contato dos clientes: vê tudo do cliente para ajudar, resolve ou escala para o N2.',
    acessos: acessos(['atendimento'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 }, consumo: { ler: 3 }, faturas: { ler: 3 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
      membrosclientes: { ler: 3, criar: 3, editar: 3 },
      dadosclientes: { ler: 3 },
      vercomo: { ler: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 },
      lgpd: { ler: 3, criar: 3 },
      incidentes: { ler: 3, criar: 3 },
      implantacoes: { ler: 3 },
    }, { 'agentes.chave': 1, 'contratos.valor': 2, 'faturas.valor': 2, 'contas.desconto': 2, 'dadosclientes.telefone': 1, 'membrosclientes.email': 2 }),
  },
  {
    id: 'eq-n2', nome: 'Suporte Técnico (N2)', cor: 'azul', criadaEm: '2026-12-01',
    descricao: 'Recebe os casos escalados pelo N1: investiga agentes, integrações e erros.',
    acessos: acessos(['atendimento', 'ia'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3, editar: 3 }, consumo: { ler: 3 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
      membrosclientes: { ler: 3, editar: 3 }, dadosclientes: { ler: 3 }, vercomo: { ler: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 }, incidentes: { ler: 3, criar: 3, editar: 3 }, implantacoes: { ler: 3 },
    }, { 'agentes.chave': 2, 'dadosclientes.telefone': 1, 'membrosclientes.email': 2 }),
  },
  {
    id: 'eq-central', nome: 'Central interna', cor: 'cinza', criadaEm: '2026-12-01',
    descricao: 'Atende os colaboradores da LN: acessos, equipamentos e dúvidas sobre o CRM.',
    acessos: acessos(['atendimento'], {
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
      usuarios: { ler: 3 }, equipes: { ler: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 },
    }, { 'usuarios.email': 2 }),
  },
  {
    id: 'eq-ia', nome: 'Técnico de IA', cor: 'roxo', criadaEm: '2026-12-01',
    descricao: 'Constrói, implanta e mantém agentes e automações.',
    acessos: acessos(['ia', 'atendimento'], {
      contas: { ler: 3 }, planos: { ler: 3 },
      agentes: { ler: 3, criar: 3, editar: 3 },
      consumo: { ler: 3 },
      chamados: { ler: 3, editar: 2, atribuir: 2 },
      vercomo: { ler: 3 },
      implantacoes: { ler: 3, criar: 3, editar: 3 },
      incidentes: { ler: 3, criar: 3, editar: 3 },
      artigos: { ler: 3, criar: 3, editar: 3 },
      personalizacao: { ler: 3, criar: 3, editar: 3, apagar: 3 },
    }, { 'agentes.chave': 3, 'consumo.custo': 1 }),
  },
  {
    id: 'eq-financeiro', nome: 'Financeiro', cor: 'verde', criadaEm: '2026-12-01',
    descricao: 'Faturas, recebimentos, custo de IA e margem por cliente.',
    acessos: acessos(['financeiro', 'contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 },
      consumo: { ler: 3 }, faturas: { ler: 3, criar: 3, editar: 3 },
      custos: { ler: 3, criar: 3, editar: 3, apagar: 3 }, propostas: { ler: 3 }, metas: { ler: 3 },
      campanhas: { ler: 3 }, chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
    }, { 'contas.desconto': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 3, 'campanhas.gasto': 2 }),
  },
  {
    id: 'eq-juridico', nome: 'Jurídico', cor: 'ambar', criadaEm: '2026-12-01',
    descricao: 'Contrato-mestre, anexos, LGPD e assinaturas.',
    acessos: acessos(['contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3, criar: 3, editar: 3, apagar: 3 },
      lgpd: { ler: 3, criar: 3, editar: 3 }, propostas: { ler: 3 }, artigos: { ler: 3 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
    }, { 'contratos.valor': 2 }),
  },
]

function interno(id: string, nome: string, email: string, cargo: string, equipes: string[], extra: Partial<Membro> = {}): Membro {
  return { id, contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome, email, cargo, status: 'ativo', equipes, acessos: ACESSO_VAZIO, criadoEm: '2026-12-01', ...extra }
}

function cliente(id: string, contaId: string, nome: string, email: string, papel: Membro['papel'], extra: Partial<Membro> = {}): Membro {
  return { id, contaId, tipo: 'cliente', nome, email, papel, status: 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: '2026-12-10', ...extra }
}

const contatosBase: Omit<Contato, 'id' | 'contaId'>[] = [
  { nome: 'Marcos Lima', telefone: '(31) 98812-4410', origem: 'whatsapp', etapa: 'conversando', criadoPor: 'Agente', atualizadoEm: dia(0) },
  { nome: 'Juliana Rocha', telefone: '(31) 99201-7731', origem: 'whatsapp', etapa: 'cliente', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Rafael Teixeira', telefone: '(11) 97340-2290', origem: 'site', etapa: 'novo', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Beatriz Nunes', telefone: '(31) 99115-0087', origem: 'manual', etapa: 'proposta', criadoPor: 'Membro', atualizadoEm: dia(3) },
  { nome: 'Carlos Menezes', telefone: '(21) 98455-6612', origem: 'whatsapp', etapa: 'perdido', criadoPor: 'Agente', atualizadoEm: dia(6) },
]

export function bancoInicial(): Banco {
  const marketing = dadosMarketing()
  const agentes: Agente[] = [
    { id: 'ag-uai-pesquisa', contaId: 'uai', contratoId: 'ct-uai-a1', planoId: 'agente-pro', nome: 'Agente de Pesquisa', canal: 'crm', status: 'ativo', chave: 'agt_live_9f2c4e7c21' , modelo: 'Claude Sonnet 5.5', promptVersao: 3, tom: 'Analítico, sem recomendar compra ou venda', horario: '24h' },
    { id: 'ag-uai-atendimento', contaId: 'uai', contratoId: 'ct-uai-a2', planoId: 'agente-pro', nome: 'Agente de Atendimento', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_3b8d0119ae' , modelo: 'Claude Sonnet 5.5', promptVersao: 3, tom: 'Cordial e direto', horario: '24h' },
    { id: 'ag-uai-financeiro', contaId: 'uai', contratoId: 'ct-uai-a3', planoId: 'agente-pro', nome: 'Agente Financeiro', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_77aa21b04d' , modelo: 'Claude Sonnet 5.5', promptVersao: 3, tom: 'Didático', horario: '24h' },
    { id: 'ag-clinica-whats', contaId: 'clinica', contratoId: 'ct-cli-a1', planoId: 'agente-whatsapp', nome: 'Recepção no WhatsApp', canal: 'whatsapp', status: 'ativo', chave: 'agt_live_c1d2e35f3e' , modelo: 'Claude Haiku 5.5 + Sonnet 5.5', promptVersao: 2, tom: 'Acolhedor', horario: 'Seg a sex, 8h às 18h' },
    { id: 'ag-ana-site', contaId: 'ana', contratoId: 'ct-ana-a1', planoId: 'agente-essencial', nome: 'Dúvidas do site', canal: 'site', status: 'ativo', chave: 'agt_live_0e9a6688c1' , modelo: 'Claude Haiku 5.5', promptVersao: 2, tom: 'Profissional', horario: 'Seg a sex, 8h às 18h' },
    { id: 'ag-pousada-reservas', contaId: 'pousada', contratoId: 'ct-pou-a1', planoId: 'agente-whatsapp', nome: 'Reservas no WhatsApp', canal: 'whatsapp', status: 'ativo', chave: 'agt_live_5d2f8a90b3', modelo: 'Claude Haiku 5.5 + Sonnet 5.5', promptVersao: 1, tom: 'Hospitaleiro', horario: '24h' },
    { id: 'ag-escola-secretaria', contaId: 'escola', contratoId: 'ct-esc-a1', planoId: 'agente-pro', nome: 'Secretaria virtual', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_a81c4470de', modelo: 'Claude Sonnet 5.5', promptVersao: 2, tom: 'Claro e paciente', horario: 'Seg a sex, 7h às 19h' },
    { id: 'ag-pet-agenda', contaId: 'pet', contratoId: 'ct-pet-a1', planoId: 'agente-whatsapp', nome: 'Agenda do banho e tosa', canal: 'whatsapp', status: 'ativo', chave: 'agt_live_e4b7192c6a', modelo: 'Claude Haiku 5.5 + Sonnet 5.5', promptVersao: 1, tom: 'Divertido', horario: 'Seg a sáb, 8h às 18h' },
    { id: 'ag-lima-triagem', contaId: 'lima', contratoId: 'ct-lim-a1', planoId: 'agente-essencial', nome: 'Triagem do site', canal: 'site', status: 'ativo', chave: 'agt_live_f09d63e512', modelo: 'Claude Haiku 5.5', promptVersao: 1, tom: 'Formal', horario: '24h' },
  ]

  const faturas: Fatura[] = []
  for (const [contaId, valor, itens] of [
    ['clinica', 494, ['CRM Start', 'Agente WhatsApp']],
    ['ana', 264.6, ['CRM Start', 'Agente Essencial', 'Desconto 10%']],
    ['uai', 0, ['CRM Pro', '3x Agente Pro', 'Desconto parceiro fundador 100%']],
  ] as [string, number, string[]][]) {
    faturas.push({ id: `fat-${contaId}-1`, contaId, competencia: mes(1), valor, status: 'paga', vencimento: dia(20), itens })
    faturas.push({ id: `fat-${contaId}-0`, contaId, competencia: mes(0), valor, status: contaId === 'ana' ? 'vencida' : 'aberta', vencimento: contaId === 'ana' ? dia(2) : dia(-9), itens })
  }

  // Clientes que fecharam neste mês: só a primeira fatura
  for (const [contaId, valor, itens] of [
    ['pousada', 644, ['CRM Pro', 'Agente WhatsApp']], ['escola', 1244, ['CRM Pro', 'Agente Pro']], ['pet', 494, ['CRM Start', 'Agente WhatsApp']], ['lima', 294, ['CRM Start', 'Agente Essencial']],
  ] as [string, number, string[]][]) faturas.push({ id: `fat-${contaId}-0`, contaId, competencia: mes(0), valor, status: contaId === 'pet' ? 'paga' : 'aberta', vencimento: contaId === 'pet' ? dia(4) : dia(-9), itens })

  return {
    versao: VERSAO_BANCO,
    contas: [
      { id: EMPRESA_PRINCIPAL, nome: NOME_EMPRESA, tipo: 'principal', status: 'ativa', desconto: 0, criadaEm: '2026-12-01', codigoConvite: '' },
      { id: 'uai', nome: 'uAIInvest', tipo: 'parceiro', status: 'ativa', desconto: 1, criadaEm: '2026-12-21', donoId: 'u-pedro', codigoConvite: 'UAI-7K2P', observacao: 'Parceiro fundador: 100% de desconto na mensalidade. Consumo medido normalmente.' },
      { id: 'clinica', nome: 'Clínica Bem Viver (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-10', donoId: 'u-bruna', codigoConvite: 'CBV-4M9Q' },
      { id: 'ana', nome: 'Ana Souza Consultoria (exemplo)', tipo: 'direto', status: 'ativa', desconto: 0.1, criadaEm: '2026-12-12', donoId: 'u-rafael', codigoConvite: 'ASC-2T8W' },
      { id: 'loja', nome: 'Loja Ponto Certo (exemplo)', tipo: 'cliente', status: 'negociacao', desconto: 0, criadaEm: '2026-12-18', donoId: 'u-bruna', codigoConvite: 'LPC-6H3R' },
      { id: 'pousada', nome: 'Pousada Serena (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-03', donoId: 'u-rafael', codigoConvite: 'PSE-3K8D' },
      { id: 'escola', nome: 'Escola Novo Rumo (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-04', donoId: 'u-bruna', codigoConvite: 'ENR-9P2X' },
      { id: 'pet', nome: 'Pet Bicho Feliz (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-05', donoId: 'u-bruna', codigoConvite: 'PBF-5T7N' },
      { id: 'lima', nome: 'Lima Advogados (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-08', donoId: 'u-rafael', codigoConvite: 'LAD-8R4C' },
    ],
    equipes: EQUIPES,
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
      { id: 'op-1', titulo: 'Agente de orçamento no WhatsApp', contaId: 'loja', empresa: 'Loja Ponto Certo', contato: 'Gerente da loja', email: 'gerente@loja.exemplo', etapa: 'proposta', valorMensal: 697, origem: 'indicacao', donoId: 'u-bruna', criadaEm: dia(4) },
      { id: 'op-2', titulo: 'Recepção no WhatsApp', contaId: 'clinica', empresa: 'Clínica Bem Viver', contato: 'Dra. Paula', email: 'paula@clinica.exemplo', etapa: 'ganha', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-bruna', criadaEm: dia(15) },
      { id: 'op-3', titulo: 'Atendimento para escritório de contabilidade', empresa: 'Contábil Horizonte', contato: 'Sérgio', email: 'sergio@horizonte.exemplo', etapa: 'qualificacao', valorMensal: 594, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-rafael', criadaEm: dia(2) },
      { id: 'op-4', titulo: 'Copiloto para imobiliária', empresa: 'Imóveis Serra Azul', contato: 'Luana', email: 'luana@serraazul.exemplo', etapa: 'negociacao', valorMensal: 1244, planoId: 'agente-pro', origem: 'indicacao', donoId: 'u-rafael', criadaEm: dia(8) },
      { id: 'op-5', titulo: 'Site + agente de dúvidas', empresa: 'Academia Movimento', contato: 'Caio', email: 'caio@movimento.exemplo', etapa: 'lead', valorMensal: 294, origem: 'anuncio', campanhaId: 'cp-clinicas', equipeId: 'eq-comercial', criadaEm: dia(0) },
      { id: 'op-6', titulo: 'Automação de cobrança', empresa: 'Escola Aprender', contato: 'Rita', email: 'rita@aprender.exemplo', etapa: 'perdida', valorMensal: 397, origem: 'manual', donoId: 'u-bruna', criadaEm: dia(20) },
      { id: 'op-7', titulo: 'Consultoria com agente essencial', contaId: 'ana', empresa: 'Ana Souza Consultoria', contato: 'Ana Souza', email: 'ana@consultoria.exemplo', etapa: 'ganha', valorMensal: 294, planoId: 'agente-essencial', origem: 'cadastro', donoId: 'u-rafael', criadaEm: dia(12) },
      { id: 'op-8', titulo: 'Confirmação de consultas no WhatsApp', empresa: 'Odonto Serra', contato: 'Renata Prado', email: 'renata@odontoserra.exemplo', etapa: 'qualificacao', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-bruna', criadaEm: dia(9) },
      { id: 'op-9', titulo: 'Agente de dúvidas para estúdio', empresa: 'Pilates Viva', contato: 'Marcelo Dutra', email: 'marcelo@pilatesviva.exemplo', etapa: 'perdida', valorMensal: 294, planoId: 'agente-essencial', origem: 'anuncio', campanhaId: 'cp-clinicas', donoId: 'u-rafael', criadaEm: dia(6) },
      { id: 'op-10', titulo: 'Reservas no WhatsApp', contaId: 'pousada', empresa: 'Pousada Serena', contato: 'Sílvia Ramos', email: 'silvia@pousada.exemplo', etapa: 'ganha', valorMensal: 644, planoId: 'agente-whatsapp', origem: 'indicacao', donoId: 'u-rafael', criadaEm: dia(24) },
      { id: 'op-11', titulo: 'Secretaria virtual', contaId: 'escola', empresa: 'Escola Novo Rumo', contato: 'Cláudio Reis', email: 'claudio@escola.exemplo', etapa: 'ganha', valorMensal: 1244, planoId: 'agente-pro', origem: 'indicacao', donoId: 'u-bruna', criadaEm: dia(25) },
      { id: 'op-12', titulo: 'Agenda do banho e tosa', contaId: 'pet', empresa: 'Pet Bicho Feliz', contato: 'Nádia Lopes', email: 'nadia@pet.exemplo', etapa: 'ganha', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'site', donoId: 'u-bruna', criadaEm: dia(21) },
      { id: 'op-13', titulo: 'Triagem de casos no site', contaId: 'lima', empresa: 'Lima Advogados', contato: 'Otávio Lima', email: 'otavio@lima.exemplo', etapa: 'ganha', valorMensal: 294, planoId: 'agente-essencial', origem: 'site', donoId: 'u-rafael', criadaEm: dia(18) },
    ],
    contratos: [
      { id: 'ct-uai-m', contaId: 'uai', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-21', valorMensal: 0, desconto: 1 , fim: '2027-12-21', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-21' }, { nome: 'Admin uAIInvest', papel: 'uAIInvest', quando: '2026-12-21' }] },
      { id: 'ct-uai-crm', contaId: 'uai', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: '2026-12-21', valorMensal: 247, desconto: 1 },
      { id: 'ct-uai-a1', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Pesquisa', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a2', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Atendimento', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a3', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente Financeiro', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-cli-m', contaId: 'clinica', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-10', valorMensal: 0, desconto: 0 , fim: '2027-01-10', renovacaoAutomatica: false, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-10' }, { nome: 'Dra. Paula', papel: 'Clínica Bem Viver', quando: '2026-12-11' }] },
      { id: 'ct-cli-crm', contaId: 'clinica', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-10', valorMensal: 97, desconto: 0 },
      { id: 'ct-cli-a1', contaId: 'clinica', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: '2026-12-10', valorMensal: 397, desconto: 0 , fim: '2027-01-10', renovacaoAutomatica: false, assinaturas: [{ nome: 'Dra. Paula', papel: 'Clínica Bem Viver', quando: '2026-12-11' }] },
      { id: 'ct-ana-m', contaId: 'ana', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-12', valorMensal: 0, desconto: 0.1 , fim: '2027-02-12', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-12' }, { nome: 'Ana Souza', papel: 'Ana Souza Consultoria', quando: '2026-12-12' }] },
      { id: 'ct-ana-crm', contaId: 'ana', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-12', valorMensal: 97, desconto: 0.1 },
      { id: 'ct-ana-a1', contaId: 'ana', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial', status: 'assinado', inicio: '2026-12-12', valorMensal: 197, desconto: 0.1 },
      { id: 'ct-loja-m', contaId: 'loja', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'enviado', inicio: '2026-12-18', valorMensal: 0, desconto: 0 , fim: '2027-12-18', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-18' }] },
      { id: 'ct-pou-m', contaId: 'pousada', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-03', valorMensal: 0, desconto: 0, fim: '2027-12-03', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-03' }, { nome: 'Sílvia Ramos', papel: 'Pousada Serena', quando: '2026-12-03' }] },
      { id: 'ct-pou-crm', contaId: 'pousada', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: '2026-12-03', valorMensal: 247, desconto: 0 },
      { id: 'ct-pou-a1', contaId: 'pousada', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: '2026-12-03', valorMensal: 397, desconto: 0 },
      { id: 'ct-pou-a2', contaId: 'pousada', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial para o site', status: 'enviado', inicio: '2026-12-21', valorMensal: 197, desconto: 0, assinaturas: [{ nome: 'Sílvia Ramos', papel: 'Pousada Serena', quando: '2026-12-21' }] },
      { id: 'ct-esc-m', contaId: 'escola', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-04', valorMensal: 0, desconto: 0, fim: '2027-12-04', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-04' }, { nome: 'Cláudio Reis', papel: 'Escola Novo Rumo', quando: '2026-12-04' }] },
      { id: 'ct-esc-crm', contaId: 'escola', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: '2026-12-04', valorMensal: 247, desconto: 0 },
      { id: 'ct-esc-a1', contaId: 'escola', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente Pro', status: 'assinado', inicio: '2026-12-04', valorMensal: 997, desconto: 0 },
      { id: 'ct-pet-m', contaId: 'pet', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-05', valorMensal: 0, desconto: 0, fim: '2027-12-05', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-05' }, { nome: 'Nádia Lopes', papel: 'Pet Bicho Feliz', quando: '2026-12-05' }] },
      { id: 'ct-pet-crm', contaId: 'pet', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-05', valorMensal: 97, desconto: 0 },
      { id: 'ct-pet-a1', contaId: 'pet', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: '2026-12-05', valorMensal: 397, desconto: 0 },
      { id: 'ct-lim-m', contaId: 'lima', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-08', valorMensal: 0, desconto: 0, fim: '2027-12-08', renovacaoAutomatica: true, assinaturas: [{ nome: 'Pedro', papel: 'LN', quando: '2026-12-08' }, { nome: 'Otávio Lima', papel: 'Lima Advogados', quando: '2026-12-08' }] },
      { id: 'ct-lim-crm', contaId: 'lima', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-08', valorMensal: 97, desconto: 0 },
      { id: 'ct-lim-a1', contaId: 'lima', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial', status: 'assinado', inicio: '2026-12-08', valorMensal: 197, desconto: 0 },
    ],
    agentes,
    consumo: gerarConsumo(agentes),
    chamados: [
      { id: 'ch-1', contaId: 'loja', titulo: 'Agente que consulta estoque e manda orçamento', descricao: 'Cliente pergunta no WhatsApp se tem o produto; o agente consulta o estoque e manda orçamento com link de pagamento.', tipo: 'sob_medida', origem: 'externo', canal: 'portal', categoria: 'Novo agente', nivel: 2, solicitanteId: 'm-loja', status: 'proposta', prioridade: 'media', equipeId: 'eq-ia', responsavelId: 'u-leo', criadoEm: dia(3), primeiraRespostaEm: dia(3), prazo: dia(-4), valorProjeto: 4500, valorMensal: 697 },
      { id: 'ch-2', contaId: 'clinica', titulo: 'Agendar consulta direto na agenda', descricao: 'Hoje o agente só tira dúvidas. Queremos que ele marque na agenda da clínica.', tipo: 'sob_medida', origem: 'externo', canal: 'portal', categoria: 'Novo agente', nivel: 1, solicitanteId: 'm-cli-adm', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: hora(0, 10), prazo: dia(-2) },
      { id: 'ch-3', contaId: 'ana', titulo: 'Agente respondeu horário errado', descricao: 'No sábado ele disse que eu atendo até 18h, mas é até 12h.', tipo: 'suporte', origem: 'externo', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-ana', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-n2', responsavelId: 'u-leo', criadoEm: dia(2), primeiraRespostaEm: dia(2), prazo: dia(1) },
      { id: 'ch-4', contaId: 'uai', titulo: 'Novo relatório semanal do Agente de Pesquisa', descricao: 'Resumo da semana enviado toda segunda para os assinantes.', tipo: 'sob_medida', origem: 'externo', canal: 'email', categoria: 'Novo agente', nivel: 2, solicitanteId: 'm-uai-adm', status: 'aprovado', prioridade: 'baixa', equipeId: 'eq-ia', criadoEm: dia(5), primeiraRespostaEm: dia(5), prazo: dia(-10), valorProjeto: 0, valorMensal: 0 },
      { id: 'ch-5', contaId: 'clinica', titulo: 'Recepcionista não consegue entrar no portal', descricao: 'Ela diz que o link de acesso expirou.', tipo: 'suporte', origem: 'externo', canal: 'telefone', categoria: 'Acesso ao portal', nivel: 1, solicitanteId: 'm-cli-rec', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-atendimento', responsavelId: 'u-julia', criadoEm: dia(0), prazo: dia(0) },
      { id: 'ch-6', contaId: 'ana', titulo: 'Dúvida sobre a fatura de dezembro', descricao: 'A fatura veio com 10% de desconto, queria confirmar se vale para sempre.', tipo: 'suporte', origem: 'externo', canal: 'email', categoria: 'Cobrança', nivel: 1, solicitanteId: 'm-ana', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-atendimento', responsavelId: 'u-davi', criadoEm: dia(8), primeiraRespostaEm: dia(8), resolvidoEm: dia(7), avaliacao: 5, prazo: dia(1) },
      { id: 'ch-7', contaId: 'uai', titulo: 'Exportar conversas do mês para relatório', descricao: 'Precisamos das conversas do Agente de Atendimento em planilha.', tipo: 'suporte', origem: 'externo', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-uai-adm', status: 'entregue', prioridade: 'media', equipeId: 'eq-atendimento', responsavelId: 'u-julia', criadoEm: dia(12), primeiraRespostaEm: dia(12), resolvidoEm: dia(10), avaliacao: 4, prazo: dia(9) },
      { id: 'ch-8', contaId: 'escola', titulo: 'Alguns pais não recebem o boleto', descricao: 'O agente diz que enviou, mas o boleto não chega para quem tem o número antigo.', tipo: 'suporte', origem: 'externo', canal: 'whatsapp', categoria: 'Agente com erro', nivel: 2, solicitanteId: 'm-escola', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-n2', responsavelId: 'u-bruno', criadoEm: hora(1, 9), primeiraRespostaEm: hora(1, 10), prazo: dia(-2) },
      { id: 'ch-9', contaId: 'pousada', titulo: 'Trocar a foto do perfil no WhatsApp', descricao: 'Mudamos a logo da pousada.', tipo: 'suporte', origem: 'externo', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-pousada', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-atendimento', responsavelId: 'u-davi', criadoEm: hora(6, 11), primeiraRespostaEm: hora(6, 12), resolvidoEm: hora(6, 16), avaliacao: 5, prazo: dia(1) },
      { id: 'ch-10', contaId: 'pet', titulo: 'Incluir o preço da tosa por tamanho', descricao: 'Hoje ele passa um preço só. Queremos pequeno, médio e grande.', tipo: 'suporte', origem: 'externo', canal: 'portal', categoria: 'Dúvida', nivel: 1, solicitanteId: 'm-pet', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: hora(0, 7), prazo: dia(-3) },
      { id: 'ch-i1', contaId: 'ln', titulo: 'Acesso ao Financeiro para acompanhar comissões', descricao: 'Preciso ver as faturas pagas dos meus clientes para calcular comissão.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Acesso a sistema', nivel: 1, solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-central', criadoEm: hora(0, 13), prazo: dia(-1) },
      { id: 'ch-i2', contaId: 'ln', titulo: 'Notebook novo para o Bruno', descricao: 'Começou no N2 e ainda usa o computador pessoal.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Equipamento', nivel: 1, solicitanteId: 'u-pedro', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-central', responsavelId: 'u-davi', criadoEm: dia(4), primeiraRespostaEm: dia(4), prazo: dia(-3) },
      { id: 'ch-i3', contaId: 'ln', titulo: 'Como filtro oportunidades por responsável?', descricao: 'Não achei o filtro no Hub de Vendas.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Dúvida sobre o CRM', nivel: 1, solicitanteId: 'u-rafael', status: 'entregue', prioridade: 'baixa', equipeId: 'eq-central', responsavelId: 'u-davi', criadoEm: dia(6), primeiraRespostaEm: dia(6), resolvidoEm: dia(6), avaliacao: 5, prazo: dia(-1) },
      { id: 'ch-i4', contaId: 'ln', titulo: 'Revisar cláusula de multa da Imóveis Serra Azul', descricao: 'A Luana pediu multa menor se cancelar antes de 6 meses. Pode?', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Revisar contrato', nivel: 1, solicitanteId: 'u-rafael', status: 'triagem', prioridade: 'media', equipeId: 'eq-juridico', criadoEm: hora(0, 9), prazo: dia(-3) },
      { id: 'ch-i5', contaId: 'ln', titulo: 'Nota da Clínica Bem Viver saiu sem o CNPJ', descricao: 'O contador da clínica devolveu. Precisa emitir de novo com o CNPJ.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Nota fiscal', nivel: 1, solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-financeiro', criadoEm: hora(1, 15), prazo: dia(-2) },
      { id: 'ch-i6', contaId: 'ln', titulo: 'Ana Souza quer saber do plano com WhatsApp', descricao: 'Ela perguntou no atendimento quanto fica para trocar o Agente Essencial pelo Agente WhatsApp.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Pedido de proposta', nivel: 1, solicitanteId: 'u-davi', status: 'triagem', prioridade: 'media', equipeId: 'eq-comercial', criadoEm: hora(0, 8), prazo: dia(-3) },
      { id: 'ch-i7', contaId: 'ln', titulo: 'Arte para a proposta da Loja Ponto Certo', descricao: 'Uma capa com o agente de orçamento funcionando no celular.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Arte ou texto', nivel: 1, solicitanteId: 'u-bruna', status: 'triagem', prioridade: 'media', equipeId: 'eq-marketing', criadoEm: hora(0, 10), prazo: dia(-3) },
      { id: 'ch-i8', contaId: 'ln', titulo: 'Divulgar o agente de orçamento para lojas', descricao: 'A Loja Ponto Certo está testando e deu certo. Dá para anunciar para outras lojas?', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Divulgar projeto', nivel: 1, solicitanteId: 'u-leo', status: 'desenvolvimento', prioridade: 'media', equipeId: 'eq-marketing', responsavelId: 'u-livia', criadoEm: hora(2, 14), primeiraRespostaEm: hora(2, 16), prazo: dia(-1) },
      { id: 'ch-i9', contaId: 'ln', titulo: 'Tirar telefone do relatório de conversas', descricao: 'O relatório do Agente de Atendimento mostra o telefone inteiro. Precisa mascarar.', tipo: 'interno', origem: 'interno', canal: 'interno', categoria: 'Ajuste em agente', nivel: 1, solicitanteId: 'u-marina', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-ia', responsavelId: 'u-leo', criadoEm: hora(0, 9), primeiraRespostaEm: hora(0, 10), prazo: dia(-1) },
    ],
    faturas,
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
  }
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
      { id: 'pr-3', numero: 'PRO-0003', oportunidadeId: 'op-1', empresa: 'Loja Ponto Certo', itens: [{ planoId: 'crm-start', qtd: 1 }, { planoId: 'sob-medida', qtd: 1 }], desconto: 0, validade: dia(-12), status: 'enviada', donoId: 'u-bruna', criadaEm: dia(3) },
      { id: 'pr-4', numero: 'PRO-0004', oportunidadeId: 'op-4', empresa: 'Imóveis Serra Azul', itens: [{ planoId: 'crm-pro', qtd: 1 }, { planoId: 'agente-pro', qtd: 1 }], desconto: 0.05, validade: dia(-7), status: 'rascunho', donoId: 'u-rafael', criadaEm: dia(1) },
    ],
    metas: [
      { id: 'mt-1', donoId: 'u-bruna', mes: mes(0), valor: 2500 },
      { id: 'mt-2', donoId: 'u-rafael', mes: mes(0), valor: 2500 },
    ],
    artigos: [
      { id: 'kb-1', titulo: 'Cliente não consegue entrar no portal', categoria: 'Acesso', publico: true, autorId: 'u-davi', atualizadoEm: dia(3), usos: 14, conteudo: '1. Confira em Usuários dos clientes se a pessoa está Ativa (e não Esperando ou Bloqueada).\n2. Se estiver esperando, peça ao administrador da empresa para aprovar, ou aprove pelo atendimento.\n3. Use "Reenviar acesso" para mandar um novo link.\n4. Se ainda não der, abra o portal com "Ver como o cliente" e veja o que ele vê.' },
      { id: 'kb-2', titulo: 'Agente respondendo informação errada', categoria: 'Agentes', publico: false, autorId: 'u-leo', atualizadoEm: dia(2), usos: 6, conteudo: '1. Peça ao cliente o print da conversa e o horário.\n2. Abra um chamado de Suporte com prioridade Alta na fila do Técnico de IA.\n3. O técnico corrige a base de conhecimento do agente e sobe uma nova versão do prompt.\n4. Responda ao cliente com o que foi ajustado.' },
      { id: 'kb-3', titulo: 'Como funciona o excedente de respostas', categoria: 'Cobrança', publico: true, autorId: 'u-carla', atualizadoEm: dia(7), usos: 9, conteudo: 'Cada plano tem uma franquia de respostas por mês. Acima dela, cobramos R$ 0,05 por resposta no CRM/site e R$ 0,15 no WhatsApp. O cliente vê o uso em Meus agentes, e avisamos quando passar de 85%.' },
      { id: 'kb-4', titulo: 'Como convidar alguém da empresa para o portal', categoria: 'Acesso', publico: true, autorId: 'u-davi', atualizadoEm: dia(10), usos: 21, conteudo: 'O administrador da empresa vai em Membros, copia o código de convite e manda para a pessoa. Ela escolhe Sou cliente → Minha empresa já usa, digita o código, e o administrador aprova.' },
      { id: 'kb-5', titulo: 'Pedido de exclusão de dados (LGPD)', categoria: 'Jurídico', publico: false, autorId: 'u-marina', atualizadoEm: dia(15), usos: 3, conteudo: 'Registre o pedido em Contratos e Jurídico → LGPD. O prazo de resposta é de 15 dias. Nunca apague nada sem o jurídico confirmar quem é o titular e se há obrigação legal de guardar.' },
    ],
    mensagens: [
      { id: 'ms-1', chamadoId: 'ch-3', autor: 'Ana Souza', tipo: 'cliente', texto: 'No sábado o agente disse que eu atendo até 18h, mas é até 12h. Um cliente veio à tarde e encontrou fechado.', quando: hora(2, 11) },
      { id: 'ms-2', chamadoId: 'ch-3', autor: 'Leo Martins', tipo: 'resposta', texto: 'Oi Ana, desculpa pelo transtorno. Já achamos o problema: o horário de sábado estava errado na base do agente. Corrigimos hoje e avisamos quando estiver no ar.', quando: hora(2, 14) },
      { id: 'ms-3', chamadoId: 'ch-3', autor: 'Leo Martins', tipo: 'nota', texto: 'Base de horários atualizada. Falta testar e publicar a versão 3 do prompt.', quando: hora(1, 10) },
      { id: 'ms-4', chamadoId: 'ch-2', autor: 'Dra. Paula', tipo: 'cliente', texto: 'Queremos que o agente marque direto na agenda, sem a recepcionista precisar confirmar.', quando: hora(1, 14) },
      { id: 'ms-5', chamadoId: 'ch-1', autor: 'Gerente da loja', tipo: 'cliente', texto: 'Precisamos que ele consulte o estoque e mande orçamento com link de pagamento.', quando: hora(3, 9) },
      { id: 'ms-6', chamadoId: 'ch-1', autor: 'Leo Martins', tipo: 'resposta', texto: 'Recebido! Mandamos a proposta com escopo e prazo. Qualquer dúvida é só responder aqui.', quando: hora(3, 15) },
      { id: 'ms-7', chamadoId: 'ch-5', autor: 'Recepcionista', tipo: 'cliente', texto: 'Cliquei no link do e-mail e apareceu que expirou.', quando: hora(0, 8) },
      { id: 'ms-8', chamadoId: 'ch-i1', autor: 'Bruna Costa', tipo: 'cliente', texto: 'Só preciso ler, não mexer em nada.', quando: hora(1, 10) },
      { id: 'ms-9', chamadoId: 'ch-i2', autor: 'Davi Lopes', tipo: 'resposta', texto: 'Pedido feito ao fornecedor, chega na quinta.', quando: hora(3, 9) },
    ],
    lgpd: [
      { id: 'lg-1', contaId: 'clinica', titular: 'Roberto Faria', email: 'roberto@exemplo.com', tipo: 'exclusao', status: 'em_analise', abertaEm: dia(6), prazo: dia(-9), responsavelId: 'u-marina' },
      { id: 'lg-2', contaId: 'uai', titular: 'Carlos Menezes', email: 'carlos@exemplo.com', tipo: 'acesso', status: 'aberta', abertaEm: dia(1), prazo: dia(-14) },
    ],
    custos: [
      { id: 'cu-1', descricao: 'Supabase Pro (banco e login)', categoria: 'infra', valorMensal: 144.25, desde: '2026-12-01' },
      { id: 'cu-2', descricao: 'Servidor dos agentes', categoria: 'infra', valorMensal: 115.4, desde: '2026-12-01' },
      { id: 'cu-3', descricao: 'Domínio e e-mail', categoria: 'ferramenta', valorMensal: 45, desde: '2026-12-01' },
      { id: 'cu-4', descricao: 'Assinatura eletrônica de contratos', categoria: 'ferramenta', valorMensal: 89, desde: '2026-12-01' },
      { id: 'cu-5', descricao: 'Contador', categoria: 'outros', valorMensal: 450, desde: '2026-12-01' },
    ],
    implantacoes: [
      { id: 'im-1', contaId: 'loja', titulo: 'Agente de orçamento — Loja Ponto Certo', etapa: 'configurar', responsavelId: 'u-leo', criadaEm: dia(2), checklist: [
        { item: 'Contrato e anexo assinados', feito: false }, { item: 'Número de WhatsApp conectado', feito: false }, { item: 'Base de produtos e estoque importada', feito: true },
        { item: 'Prompt e tom de voz aprovados', feito: false }, { item: '20 conversas de teste sem erro', feito: false }, { item: 'Cliente homologou', feito: false } ] },
      { id: 'im-2', contaId: 'ana', agenteId: 'ag-ana-site', titulo: 'Correção de horários — Dúvidas do site', etapa: 'testar', responsavelId: 'u-leo', criadaEm: dia(1), checklist: [
        { item: 'Horários corrigidos na base', feito: true }, { item: 'Nova versão do prompt (v3)', feito: true }, { item: '20 conversas de teste sem erro', feito: false }, { item: 'Cliente homologou', feito: false } ] },
      { id: 'im-3', contaId: 'clinica', agenteId: 'ag-clinica-whats', titulo: 'Recepção no WhatsApp — Clínica Bem Viver', etapa: 'publicado', responsavelId: 'u-leo', criadaEm: dia(12), checklist: [
        { item: 'Contrato e anexo assinados', feito: true }, { item: 'Número de WhatsApp conectado', feito: true }, { item: 'Prompt e tom de voz aprovados', feito: true }, { item: 'Cliente homologou', feito: true } ] },
      { id: 'im-4', contaId: 'escola', agenteId: 'ag-escola-secretaria', titulo: 'Boleto pelo agente: Escola Novo Rumo', etapa: 'configurar', criadaEm: dia(1), checklist: [
        { item: 'Acesso ao sistema de boletos', feito: true }, { item: 'Envio de segunda via testado', feito: false }, { item: 'Cliente homologou', feito: false } ] },
    ],
    incidentes: [
      { id: 'in-1', agenteId: 'ag-ana-site', contaId: 'ana', quando: hora(2, 10), tipo: 'resposta_ruim', descricao: 'Informou horário de sábado errado (18h em vez de 12h).', resolvido: false },
      { id: 'in-2', agenteId: 'ag-clinica-whats', contaId: 'clinica', quando: hora(4, 19), tipo: 'lentidao', descricao: 'Respostas levando mais de 20 segundos entre 19h e 19h30.', resolvido: true },
      { id: 'in-3', agenteId: 'ag-uai-atendimento', contaId: 'uai', quando: hora(6, 3), tipo: 'erro', descricao: 'Falha ao enviar mensagem pelo WhatsApp (número desconectado por 12 min).', resolvido: true },
      { id: 'in-4', agenteId: 'ag-clinica-whats', contaId: 'clinica', quando: hora(0, 15), tipo: 'erro', descricao: 'Agente não conseguiu consultar a agenda (integração devolveu erro 500).', resolvido: false },
      { id: 'in-5', agenteId: 'ag-uai-pesquisa', contaId: 'uai', quando: hora(1, 9), tipo: 'lentidao', descricao: 'Relatório de pesquisa demorando mais de 1 minuto.', resolvido: false, responsavelId: 'u-leo' },
    ],
    exibicoes: exibicoesIniciais(),
    paineis: paineisIniciais(),
    config: {
      sla: { alta: { resposta: 2, solucao: 24 }, media: { resposta: 8, solucao: 72 }, baixa: { resposta: 24, solucao: 168 } },
      politicas: { aprovacaoInterna: true, dominioInterno: 'ln.exemplo', doisFatores: true, sessaoDias: 30, bloquearAposInatividadeDias: 60, revisaoAcessosMeses: 3 },
      marketing: configMarketing(),
    },
  }
}

export function gerarCodigoConvite(nome: string) {
  const letras = nome.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X')
  const sufixo = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${letras}-${sufixo}`
}
