import type { Acessos } from './lib/acessos'

export type TipoConta = 'principal' | 'parceiro' | 'cliente' | 'direto'
export type PapelCliente = 'admin_cliente' | 'gestor' | 'operador' | 'leitura'
export type CorEquipe = 'roxo' | 'azul' | 'teal' | 'verde' | 'ambar' | 'coral' | 'rosa' | 'cinza'

export interface Conta {
  id: string
  nome: string
  tipo: TipoConta
  status: 'ativa' | 'negociacao' | 'pausada'
  desconto: number
  criadaEm: string
  donoId?: string // responsável da LN pela conta
  codigoConvite: string
  documento?: string
  observacao?: string
}

export interface Equipe {
  id: string
  nome: string
  descricao: string
  cor: CorEquipe
  acessos: Acessos
  criadaEm: string
}

export interface Membro {
  id: string
  contaId: string
  tipo: 'interno' | 'cliente'
  nome: string
  email: string
  telefone?: string
  cargo?: string
  status: 'ativo' | 'pendente' | 'bloqueado'
  admin?: boolean
  equipes: string[] // só internos
  acessos: Acessos // acessos individuais (além das equipes)
  papel?: PapelCliente // só membros de cliente
  areaPedida?: string // o que a pessoa disse no cadastro
  criadoEm: string
  ultimoAcesso?: string
}

export type EtapaOportunidade = 'lead' | 'qualificacao' | 'proposta' | 'negociacao' | 'ganha' | 'perdida'

export interface Oportunidade {
  id: string
  titulo: string
  contaId?: string
  empresa: string
  contato: string
  email: string
  etapa: EtapaOportunidade
  valorMensal: number
  planoId?: string
  origem: 'cadastro' | 'indicacao' | 'site' | 'manual'
  donoId?: string
  equipeId?: string // fila da equipe enquanto não tem dono
  criadaEm: string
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

export type StatusChamado = 'triagem' | 'proposta' | 'aprovado' | 'desenvolvimento' | 'entregue' | 'recusado'

export interface Chamado {
  id: string
  contaId: string
  titulo: string
  descricao: string
  tipo: 'sob_medida' | 'suporte'
  status: StatusChamado
  prioridade: 'baixa' | 'media' | 'alta'
  equipeId?: string // fila
  responsavelId?: string
  criadoEm: string
  prazo: string
  valorProjeto?: number
  valorMensal?: number
}

export interface Fatura {
  id: string
  contaId: string
  competencia: string // AAAA-MM
  valor: number
  status: 'aberta' | 'paga' | 'vencida'
  vencimento: string
  itens: string[]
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
  categoria?: 'acesso' | 'dados'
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
  equipes: Equipe[]
  membros: Membro[]
  oportunidades: Oportunidade[]
  contratos: Contrato[]
  agentes: Agente[]
  consumo: Consumo[]
  chamados: Chamado[]
  faturas: Fatura[]
  contatos: Contato[]
  vendas: Venda[]
  auditoria: Auditoria[]
}
