export type TipoConta = 'principal' | 'parceiro' | 'cliente' | 'direto'
export type PapelInterno = 'dono' | 'comercial' | 'tecnico' | 'financeiro' | 'suporte'
export type PapelCliente = 'admin_cliente' | 'gestor' | 'operador' | 'leitura'
export type Papel = PapelInterno | PapelCliente

export interface Conta {
  id: string
  nome: string
  tipo: TipoConta
  status: 'ativa' | 'negociacao' | 'pausada'
  desconto: number // 0 a 1 (1 = 100%)
  criadaEm: string
  responsavel: string
  observacao?: string
}

export interface Membro {
  id: string
  contaId: string
  nome: string
  email: string
  papel: Papel
  ativo: boolean
}

export interface Contrato {
  id: string
  contaId: string
  tipo: 'mestre' | 'anexo'
  planoId?: string
  titulo: string
  status: 'rascunho' | 'enviado' | 'assinado' | 'encerrado'
  inicio: string
  valorMensal: number
  desconto: number
}

export type Canal = 'whatsapp' | 'crm' | 'site' | 'crm+whatsapp'

export interface Agente {
  id: string
  contaId: string
  contratoId: string
  planoId: string
  nome: string
  canal: Canal
  status: 'ativo' | 'ativando' | 'pausado'
  chave: string
}

export interface Consumo {
  id: string
  agenteId: string
  contaId: string
  data: string
  respostas: number
  tokensEntrada: number
  tokensCache: number
  tokensSaida: number
  custoIA: number
  custoWhats: number
}

export type StatusChamado =
  | 'triagem'
  | 'proposta'
  | 'aprovado'
  | 'desenvolvimento'
  | 'entregue'
  | 'recusado'

export interface Chamado {
  id: string
  contaId: string
  titulo: string
  descricao: string
  tipo: 'sob_medida' | 'suporte'
  status: StatusChamado
  criadoEm: string
  valorProjeto?: number
  valorMensal?: number
}

export type EtapaContato = 'novo' | 'conversando' | 'proposta' | 'cliente' | 'perdido'

export interface Contato {
  id: string
  contaId: string
  nome: string
  telefone: string
  origem: 'whatsapp' | 'site' | 'manual' | 'crm'
  etapa: EtapaContato
  criadoPor: string
  atualizadoEm: string
}

export interface Venda {
  id: string
  contaId: string
  contatoId: string
  descricao: string
  valor: number
  data: string
  registradaPor: string
}

export interface Auditoria {
  id: string
  quando: string
  quem: string
  contaId: string
  acao: string
  detalhe: string
}

export interface Plano {
  id: string
  grupo: string
  nome: string
  inclui: string
  preco_mensal: number
  respostas_incluidas: number
  whatsapp: boolean
  modelos: string[]
  tokens_medios_por_resposta: { entrada: number; em_cache: number; saida: number } | null
  custo_ia_por_resposta: number
  custo_whatsapp_por_resposta: number
  custo_consumo_franquia_cheia: number
  rateio_plataforma: number
  impostos_e_taxas: number
  custo_total_mes: number
  margem_mes: number
  margem_pct: number
}

export interface Banco {
  versao: number
  contas: Conta[]
  membros: Membro[]
  contratos: Contrato[]
  agentes: Agente[]
  consumo: Consumo[]
  chamados: Chamado[]
  contatos: Contato[]
  vendas: Venda[]
  auditoria: Auditoria[]
}
