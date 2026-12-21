import planosJson from './planos.json'
import type { Agente, Banco, Consumo, Contato, Plano } from '../types'

export const PLANOS = planosJson.planos as Plano[]
export const META = planosJson.meta
export const planoPorId = (id: string) => PLANOS.find((p) => p.id === id)

export const EMPRESA_PRINCIPAL = 'principal'
export const VERSAO_BANCO = 1

// Gerador de números "aleatórios" sempre iguais, pra maquete abrir igual em todo lugar.
function aleatorio(semente: number) {
  let s = semente
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

function dia(diasAtras: number) {
  const d = new Date()
  d.setDate(d.getDate() - diasAtras)
  return d.toISOString().slice(0, 10)
}

// Uso médio de cada agente em relação à franquia do plano (1 = usa a franquia toda)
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
        id: `cs-${ag.id}-${i}`,
        agenteId: ag.id,
        contaId: ag.contaId,
        data: dia(i),
        respostas,
        tokensEntrada: respostas * t.entrada,
        tokensCache: respostas * t.em_cache,
        tokensSaida: respostas * t.saida,
        custoIA: respostas * plano.custo_ia_por_resposta,
        custoWhats: respostas * plano.custo_whatsapp_por_resposta,
      })
    }
  }
  return linhas
}

const contatosBase: Omit<Contato, 'id' | 'contaId'>[] = [
  { nome: 'Marcos Lima', telefone: '(31) 9 8812-4410', origem: 'whatsapp', etapa: 'conversando', criadoPor: 'Agente', atualizadoEm: dia(0) },
  { nome: 'Juliana Rocha', telefone: '(31) 9 9201-7731', origem: 'whatsapp', etapa: 'cliente', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Rafael Teixeira', telefone: '(11) 9 7340-2290', origem: 'site', etapa: 'novo', criadoPor: 'Agente', atualizadoEm: dia(1) },
  { nome: 'Beatriz Nunes', telefone: '(31) 9 9115-0087', origem: 'manual', etapa: 'proposta', criadoPor: 'Membro', atualizadoEm: dia(3) },
  { nome: 'Carlos Menezes', telefone: '(21) 9 8455-6612', origem: 'whatsapp', etapa: 'perdido', criadoPor: 'Agente', atualizadoEm: dia(6) },
]

export function bancoInicial(): Banco {
  const agentes: Agente[] = [
    { id: 'ag-uai-pesquisa', contaId: 'uai', contratoId: 'ct-uai-a1', planoId: 'agente-pro', nome: 'Agente de Pesquisa', canal: 'crm', status: 'ativo', chave: 'agt_••••7c21' },
    { id: 'ag-uai-atendimento', contaId: 'uai', contratoId: 'ct-uai-a2', planoId: 'agente-pro', nome: 'Agente de Atendimento', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_••••19ae' },
    { id: 'ag-uai-financeiro', contaId: 'uai', contratoId: 'ct-uai-a3', planoId: 'agente-pro', nome: 'Agente Financeiro', canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_••••b04d' },
    { id: 'ag-clinica-whats', contaId: 'clinica', contratoId: 'ct-cli-a1', planoId: 'agente-whatsapp', nome: 'Recepção no WhatsApp', canal: 'whatsapp', status: 'ativo', chave: 'agt_••••5f3e' },
    { id: 'ag-ana-site', contaId: 'ana', contratoId: 'ct-ana-a1', planoId: 'agente-essencial', nome: 'Dúvidas do site', canal: 'site', status: 'ativo', chave: 'agt_••••88c1' },
  ]

  return {
    versao: VERSAO_BANCO,
    contas: [
      { id: EMPRESA_PRINCIPAL, nome: 'Empresa principal', tipo: 'principal', status: 'ativa', desconto: 0, criadaEm: '2026-12-01', responsavel: 'Pedro' },
      { id: 'uai', nome: 'uAIInvest', tipo: 'parceiro', status: 'ativa', desconto: 1, criadaEm: '2026-12-21', responsavel: 'Pedro', observacao: 'Parceiro fundador: 100% de desconto na mensalidade. Consumo medido normalmente.' },
      { id: 'clinica', nome: 'Clínica Bem Viver (exemplo)', tipo: 'cliente', status: 'ativa', desconto: 0, criadaEm: '2026-12-10', responsavel: 'Comercial' },
      { id: 'ana', nome: 'Ana Souza Consultoria (exemplo)', tipo: 'direto', status: 'ativa', desconto: 0.1, criadaEm: '2026-12-12', responsavel: 'Comercial' },
      { id: 'loja', nome: 'Loja Ponto Certo (exemplo)', tipo: 'cliente', status: 'negociacao', desconto: 0, criadaEm: '2026-12-18', responsavel: 'Comercial' },
    ],
    membros: [
      { id: 'm-pedro', contaId: EMPRESA_PRINCIPAL, nome: 'Pedro', email: 'pedro@empresa.exemplo', papel: 'dono', ativo: true },
      { id: 'm-com', contaId: EMPRESA_PRINCIPAL, nome: 'Bruna (comercial)', email: 'comercial@empresa.exemplo', papel: 'comercial', ativo: true },
      { id: 'm-tec', contaId: EMPRESA_PRINCIPAL, nome: 'Leo (técnico)', email: 'tecnico@empresa.exemplo', papel: 'tecnico', ativo: true },
      { id: 'm-fin', contaId: EMPRESA_PRINCIPAL, nome: 'Carla (financeiro)', email: 'financeiro@empresa.exemplo', papel: 'financeiro', ativo: true },
      { id: 'm-sup', contaId: EMPRESA_PRINCIPAL, nome: 'Davi (suporte)', email: 'suporte@empresa.exemplo', papel: 'suporte', ativo: true },
      { id: 'm-uai-adm', contaId: 'uai', nome: 'Admin uAIInvest', email: 'admin@uai.exemplo', papel: 'admin_cliente', ativo: true },
      { id: 'm-uai-op', contaId: 'uai', nome: 'Atendente uAIInvest', email: 'atendimento@uai.exemplo', papel: 'operador', ativo: true },
      { id: 'm-cli-adm', contaId: 'clinica', nome: 'Dra. Paula', email: 'paula@clinica.exemplo', papel: 'admin_cliente', ativo: true },
      { id: 'm-cli-rec', contaId: 'clinica', nome: 'Recepcionista', email: 'recepcao@clinica.exemplo', papel: 'operador', ativo: true },
      { id: 'm-ana', contaId: 'ana', nome: 'Ana Souza', email: 'ana@consultoria.exemplo', papel: 'admin_cliente', ativo: true },
      { id: 'm-loja', contaId: 'loja', nome: 'Gerente da loja', email: 'gerente@loja.exemplo', papel: 'admin_cliente', ativo: true },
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
      { id: 'ch-1', contaId: 'loja', titulo: 'Agente que consulta estoque e manda orçamento', descricao: 'Cliente pergunta no WhatsApp se tem o produto; o agente consulta o estoque e manda orçamento com link de pagamento.', tipo: 'sob_medida', status: 'proposta', criadoEm: dia(3), valorProjeto: 4500, valorMensal: 697 },
      { id: 'ch-2', contaId: 'clinica', titulo: 'Agendar consulta direto na agenda', descricao: 'Hoje o agente só tira dúvidas. Queremos que ele marque na agenda da clínica.', tipo: 'sob_medida', status: 'triagem', criadoEm: dia(1) },
      { id: 'ch-3', contaId: 'ana', titulo: 'Agente respondeu horário errado', descricao: 'No sábado ele disse que eu atendo até 18h, mas é até 12h.', tipo: 'suporte', status: 'desenvolvimento', criadoEm: dia(2) },
    ],
    contatos: [
      ...contatosBase.map((c, i) => ({ ...c, id: `ct-uai-${i}`, contaId: 'uai' })),
      ...contatosBase.slice(0, 4).map((c, i) => ({ ...c, nome: ['Sônia Prado', 'Tiago Alves', 'Helena Dias', 'Roberto Faria'][i], id: `ct-cli-${i}`, contaId: 'clinica' })),
      ...contatosBase.slice(0, 2).map((c, i) => ({ ...c, nome: ['Fernanda Luz', 'Paulo Reis'][i], origem: 'site' as const, id: `ct-ana-${i}`, contaId: 'ana' })),
    ],
    vendas: [
      { id: 'v-1', contaId: 'uai', contatoId: 'ct-uai-1', descricao: 'Assinatura anual (exemplo)', valor: 358.8, data: dia(1), registradaPor: 'Agente de Atendimento' },
      { id: 'v-2', contaId: 'clinica', contatoId: 'ct-cli-1', descricao: 'Pacote 5 sessões', valor: 900, data: dia(2), registradaPor: 'Recepcionista' },
      { id: 'v-3', contaId: 'ana', contatoId: 'ct-ana-1', descricao: 'Consultoria inicial', valor: 450, data: dia(4), registradaPor: 'Ana Souza' },
    ],
    auditoria: [
      { id: 'au-1', quando: new Date().toISOString(), quem: 'Sistema', contaId: EMPRESA_PRINCIPAL, acao: 'Banco criado', detalhe: 'Maquete iniciada com dados de exemplo.' },
    ],
  }
}
