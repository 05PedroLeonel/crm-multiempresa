import planosJson from './planos.json'
import type { Agente, Banco, Consumo, Contato, Equipe, Fatura, Membro, Plano } from '../types'
import { ACESSO_VAZIO, type Acessos, type AppId, type CampoId, type Nivel, type Privilegio, type TabelaId } from '../lib/acessos'

export const PLANOS = planosJson.planos as Plano[]
export const META = planosJson.meta
export const planoPorId = (id: string) => PLANOS.find((p) => p.id === id)

export const EMPRESA_PRINCIPAL = 'ln'
export const NOME_EMPRESA = 'LN'
export const VERSAO_BANCO = 3

function aleatorio(semente: number) {
  let s = semente
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

export function dia(diasAtras: number) {
  const d = new Date()
  d.setDate(d.getDate() - diasAtras)
  return d.toISOString().slice(0, 10)
}

function acessos(apps: AppId[], tabelas: Partial<Record<TabelaId, Partial<Record<Privilegio, Nivel>>>>, campos: Partial<Record<CampoId, 0 | 1 | 2 | 3>> = {}): Acessos {
  return { apps, tabelas, campos }
}

const USO: Record<string, number> = {
  'ag-uai-pesquisa': 0.8,
  'ag-uai-atendimento': 0.55,
  'ag-uai-financeiro': 0.35,
  'ag-clinica-whats': 0.9,
  'ag-ana-site': 0.4,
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
    descricao: 'Visão de tudo, sem mexer no dia a dia das áreas.',
    acessos: acessos(['vendas', 'atendimento', 'contratos', 'financeiro', 'ia'], {
      contas: { ler: 3 }, oportunidades: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 }, agentes: { ler: 3 },
      consumo: { ler: 3 }, chamados: { ler: 3 }, faturas: { ler: 3 }, auditoria: { ler: 3 },
    }, { 'contas.desconto': 2, 'oportunidades.valor': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 2 }),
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
      chamados: { ler: 2, criar: 3 },
    }, { 'contas.desconto': 3, 'oportunidades.valor': 3, 'contratos.valor': 2 }),
  },
  {
    id: 'eq-atendimento', nome: 'Atendimento', cor: 'teal', criadaEm: '2026-12-01',
    descricao: 'Primeiro contato do cliente: recebe chamados, resolve ou encaminha.',
    acessos: acessos(['atendimento'], {
      contas: { ler: 3 }, agentes: { ler: 3 },
      chamados: { ler: 2, criar: 3, editar: 2, atribuir: 2 },
    }, { 'agentes.chave': 1 }),
  },
  {
    id: 'eq-ia', nome: 'Técnico de IA', cor: 'roxo', criadaEm: '2026-12-01',
    descricao: 'Constrói, implanta e mantém agentes e automações.',
    acessos: acessos(['ia', 'atendimento'], {
      contas: { ler: 3 }, planos: { ler: 3 },
      agentes: { ler: 3, criar: 3, editar: 3 },
      consumo: { ler: 3 },
      chamados: { ler: 3, editar: 2, atribuir: 2 },
    }, { 'agentes.chave': 3, 'consumo.custo': 1 }),
  },
  {
    id: 'eq-financeiro', nome: 'Financeiro', cor: 'verde', criadaEm: '2026-12-01',
    descricao: 'Faturas, recebimentos, custo de IA e margem por cliente.',
    acessos: acessos(['financeiro', 'contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3 }, planos: { ler: 3 },
      consumo: { ler: 3 }, faturas: { ler: 3, criar: 3, editar: 3 },
    }, { 'contas.desconto': 2, 'contratos.valor': 2, 'planos.custo': 2, 'consumo.custo': 2, 'faturas.valor': 3 }),
  },
  {
    id: 'eq-juridico', nome: 'Jurídico', cor: 'ambar', criadaEm: '2026-12-01',
    descricao: 'Contrato-mestre, anexos, LGPD e assinaturas.',
    acessos: acessos(['contratos'], {
      contas: { ler: 3 }, contratos: { ler: 3, criar: 3, editar: 3, apagar: 3 },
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

function competencia(mesesAtras: number) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - mesesAtras)
  return d.toISOString().slice(0, 7)
}

export function bancoInicial(): Banco {
  const agentes: Agente[] = [
    { id: 'ag-uai-pesquisa', contaId: 'uai', contratoId: 'ct-uai-a1', planoId: 'agente-pro', nome: 'Agente de Pesquisa', canal: 'crm', status: 'ativo', chave: 'agt_live_9f2c4e7c21' },
    { id: 'ag-uai-atendimento', contaId: 'uai', contratoId: 'ct-uai-a2', planoId: 'agente-pro', nome: 'Agente de Atendimento', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_3b8d0119ae' },
    { id: 'ag-uai-financeiro', contaId: 'uai', contratoId: 'ct-uai-a3', planoId: 'agente-pro', nome: 'Agente Financeiro', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_77aa21b04d' },
    { id: 'ag-clinica-whats', contaId: 'clinica', contratoId: 'ct-cli-a1', planoId: 'agente-whatsapp', nome: 'Recepção no WhatsApp', canal: 'whatsapp', status: 'ativo', chave: 'agt_live_c1d2e35f3e' },
    { id: 'ag-ana-site', contaId: 'ana', contratoId: 'ct-ana-a1', planoId: 'agente-essencial', nome: 'Dúvidas do site', canal: 'site', status: 'ativo', chave: 'agt_live_0e9a6688c1' },
  ]

  const faturas: Fatura[] = []
  for (const [contaId, valor, itens] of [
    ['clinica', 494, ['CRM Start', 'Agente WhatsApp']],
    ['ana', 264.6, ['CRM Start', 'Agente Essencial', 'Desconto 10%']],
    ['uai', 0, ['CRM Pro', '3x Agente Pro', 'Desconto parceiro fundador 100%']],
  ] as [string, number, string[]][]) {
    faturas.push({ id: `fat-${contaId}-1`, contaId, competencia: competencia(1), valor, status: 'paga', vencimento: dia(20), itens })
    faturas.push({ id: `fat-${contaId}-0`, contaId, competencia: competencia(0), valor, status: contaId === 'ana' ? 'vencida' : 'aberta', vencimento: contaId === 'ana' ? dia(2) : dia(-9), itens })
  }

  return {
    versao: VERSAO_BANCO,
    contas: [
      { id: EMPRESA_PRINCIPAL, nome: NOME_EMPRESA, tipo: 'principal', status: 'ativa', desconto: 0, criadaEm: '2026-12-01', codigoConvite: '' },
      { id: 'uai', nome: 'uAIInvest', tipo: 'parceiro', status: 'ativa', desconto: 1, criadaEm: '2026-12-21', donoId: 'u-pedro', codigoConvite: 'UAI-7K2P', observacao: 'Parceiro fundador: 100% de desconto na mensalidade. Consumo medido normalmente.' },
      { id: 'clinica', nome: 'Clínica Bem Viver (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-10', donoId: 'u-bruna', codigoConvite: 'CBV-4M9Q' },
      { id: 'ana', nome: 'Ana Souza Consultoria (exemplo)', tipo: 'direto', status: 'ativa', desconto: 0.1, criadaEm: '2026-12-12', donoId: 'u-rafael', codigoConvite: 'ASC-2T8W' },
      { id: 'loja', nome: 'Loja Ponto Certo (exemplo)', tipo: 'cliente', status: 'negociacao', desconto: 0, criadaEm: '2026-12-18', donoId: 'u-bruna', codigoConvite: 'LPC-6H3R' },
    ],
    equipes: EQUIPES,
    membros: [
      interno('u-pedro', 'Pedro', 'pedro@ln.exemplo', 'CEO', ['eq-diretoria'], { admin: true }),
      interno('u-bruna', 'Bruna Costa', 'bruna@ln.exemplo', 'Executiva de vendas', ['eq-comercial']),
      interno('u-rafael', 'Rafael Mendes', 'rafael@ln.exemplo', 'Executivo de vendas', ['eq-comercial']),
      interno('u-davi', 'Davi Lopes', 'davi@ln.exemplo', 'Analista de atendimento', ['eq-atendimento']),
      interno('u-leo', 'Leo Martins', 'leo@ln.exemplo', 'Engenheiro de IA', ['eq-ia', 'eq-atendimento']),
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
    ],
    oportunidades: [
      { id: 'op-1', titulo: 'Agente de orçamento no WhatsApp', contaId: 'loja', empresa: 'Loja Ponto Certo', contato: 'Gerente da loja', email: 'gerente@loja.exemplo', etapa: 'proposta', valorMensal: 697, origem: 'indicacao', donoId: 'u-bruna', criadaEm: dia(4) },
      { id: 'op-2', titulo: 'Recepção no WhatsApp', contaId: 'clinica', empresa: 'Clínica Bem Viver', contato: 'Dra. Paula', email: 'paula@clinica.exemplo', etapa: 'ganha', valorMensal: 494, planoId: 'agente-whatsapp', origem: 'site', donoId: 'u-bruna', criadaEm: dia(15) },
      { id: 'op-3', titulo: 'Atendimento para escritório de contabilidade', empresa: 'Contábil Horizonte', contato: 'Sérgio', email: 'sergio@horizonte.exemplo', etapa: 'qualificacao', valorMensal: 594, planoId: 'agente-whatsapp', origem: 'site', donoId: 'u-rafael', criadaEm: dia(2) },
      { id: 'op-4', titulo: 'Copiloto para imobiliária', empresa: 'Imóveis Serra Azul', contato: 'Luana', email: 'luana@serraazul.exemplo', etapa: 'negociacao', valorMensal: 1244, planoId: 'agente-pro', origem: 'indicacao', donoId: 'u-rafael', criadaEm: dia(8) },
      { id: 'op-5', titulo: 'Site + agente de dúvidas', empresa: 'Academia Movimento', contato: 'Caio', email: 'caio@movimento.exemplo', etapa: 'lead', valorMensal: 294, origem: 'site', equipeId: 'eq-comercial', criadaEm: dia(0) },
      { id: 'op-6', titulo: 'Automação de cobrança', empresa: 'Escola Aprender', contato: 'Rita', email: 'rita@aprender.exemplo', etapa: 'perdida', valorMensal: 397, origem: 'manual', donoId: 'u-bruna', criadaEm: dia(20) },
      { id: 'op-7', titulo: 'Consultoria com agente essencial', contaId: 'ana', empresa: 'Ana Souza Consultoria', contato: 'Ana Souza', email: 'ana@consultoria.exemplo', etapa: 'ganha', valorMensal: 294, planoId: 'agente-essencial', origem: 'cadastro', donoId: 'u-rafael', criadaEm: dia(12) },
    ],
    contratos: [
      { id: 'ct-uai-m', contaId: 'uai', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-21', valorMensal: 0, desconto: 1 },
      { id: 'ct-uai-crm', contaId: 'uai', tipo: 'anexo', planoId: 'crm-pro', titulo: 'Anexo: CRM Pro', status: 'assinado', inicio: '2026-12-21', valorMensal: 247, desconto: 1 },
      { id: 'ct-uai-a1', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Pesquisa', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a2', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente de Atendimento', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-uai-a3', contaId: 'uai', tipo: 'anexo', planoId: 'agente-pro', titulo: 'Anexo: Agente Financeiro', status: 'assinado', inicio: '2026-12-21', valorMensal: 997, desconto: 1 },
      { id: 'ct-cli-m', contaId: 'clinica', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-10', valorMensal: 0, desconto: 0 },
      { id: 'ct-cli-crm', contaId: 'clinica', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-10', valorMensal: 97, desconto: 0 },
      { id: 'ct-cli-a1', contaId: 'clinica', tipo: 'anexo', planoId: 'agente-whatsapp', titulo: 'Anexo: Agente WhatsApp', status: 'assinado', inicio: '2026-12-10', valorMensal: 397, desconto: 0 },
      { id: 'ct-ana-m', contaId: 'ana', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'assinado', inicio: '2026-12-12', valorMensal: 0, desconto: 0.1 },
      { id: 'ct-ana-crm', contaId: 'ana', tipo: 'anexo', planoId: 'crm-start', titulo: 'Anexo: CRM Start', status: 'assinado', inicio: '2026-12-12', valorMensal: 97, desconto: 0.1 },
      { id: 'ct-ana-a1', contaId: 'ana', tipo: 'anexo', planoId: 'agente-essencial', titulo: 'Anexo: Agente Essencial', status: 'assinado', inicio: '2026-12-12', valorMensal: 197, desconto: 0.1 },
      { id: 'ct-loja-m', contaId: 'loja', tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'enviado', inicio: '2026-12-18', valorMensal: 0, desconto: 0 },
    ],
    agentes,
    consumo: gerarConsumo(agentes),
    chamados: [
      { id: 'ch-1', contaId: 'loja', titulo: 'Agente que consulta estoque e manda orçamento', descricao: 'Cliente pergunta no WhatsApp se tem o produto; o agente consulta o estoque e manda orçamento com link de pagamento.', tipo: 'sob_medida', status: 'proposta', prioridade: 'media', equipeId: 'eq-ia', responsavelId: 'u-leo', criadoEm: dia(3), prazo: dia(-4), valorProjeto: 4500, valorMensal: 697 },
      { id: 'ch-2', contaId: 'clinica', titulo: 'Agendar consulta direto na agenda', descricao: 'Hoje o agente só tira dúvidas. Queremos que ele marque na agenda da clínica.', tipo: 'sob_medida', status: 'triagem', prioridade: 'media', equipeId: 'eq-atendimento', criadoEm: dia(1), prazo: dia(-2) },
      { id: 'ch-3', contaId: 'ana', titulo: 'Agente respondeu horário errado', descricao: 'No sábado ele disse que eu atendo até 18h, mas é até 12h.', tipo: 'suporte', status: 'desenvolvimento', prioridade: 'alta', equipeId: 'eq-ia', responsavelId: 'u-leo', criadoEm: dia(2), prazo: dia(1) },
      { id: 'ch-4', contaId: 'uai', titulo: 'Novo relatório semanal do Agente de Pesquisa', descricao: 'Resumo da semana enviado toda segunda para os assinantes.', tipo: 'sob_medida', status: 'aprovado', prioridade: 'baixa', equipeId: 'eq-ia', criadoEm: dia(5), prazo: dia(-10), valorProjeto: 0, valorMensal: 0 },
    ],
    faturas,
    contatos: [
      ...contatosBase.map((c, i) => ({ ...c, id: `ctt-uai-${i}`, contaId: 'uai' })),
      ...contatosBase.slice(0, 4).map((c, i) => ({ ...c, nome: ['Sônia Prado', 'Tiago Alves', 'Helena Dias', 'Roberto Faria'][i], id: `ctt-cli-${i}`, contaId: 'clinica' })),
      ...contatosBase.slice(0, 2).map((c, i) => ({ ...c, nome: ['Fernanda Luz', 'Paulo Reis'][i], origem: 'site' as const, id: `ctt-ana-${i}`, contaId: 'ana' })),
    ],
    vendas: [
      { id: 'v-1', contaId: 'uai', contatoId: 'ctt-uai-1', descricao: 'Assinatura anual (exemplo)', valor: 358.8, data: dia(1), registradaPor: 'Agente de Atendimento' },
      { id: 'v-2', contaId: 'clinica', contatoId: 'ctt-cli-1', descricao: 'Pacote 5 sessões', valor: 900, data: dia(2), registradaPor: 'Recepcionista' },
      { id: 'v-3', contaId: 'ana', contatoId: 'ctt-ana-1', descricao: 'Consultoria inicial', valor: 450, data: dia(4), registradaPor: 'Ana Souza' },
    ],
    auditoria: [
      { id: 'au-1', quando: new Date().toISOString(), quem: 'Sistema', contaId: EMPRESA_PRINCIPAL, acao: 'Banco criado', detalhe: 'Maquete iniciada com dados de exemplo.', categoria: 'dados' },
    ],
  }
}

export function gerarCodigoConvite(nome: string) {
  const letras = nome.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3).padEnd(3, 'X')
  const sufixo = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${letras}-${sufixo}`
}
