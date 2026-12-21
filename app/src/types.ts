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
  fim?: string
  renovacaoAutomatica?: boolean
  assinaturas?: { nome: string; papel: string; quando: string }[]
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
  modelo?: string
  promptVersao?: number
  tom?: string
  horario?: string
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
  tipo: 'sob_medida' | 'suporte' | 'interno'
  origem: 'externo' | 'interno'
  canal: 'portal' | 'whatsapp' | 'email' | 'telefone' | 'interno'
  categoria: string
  nivel: 1 | 2
  solicitanteId?: string // quem pediu (membro do cliente ou colaborador da LN)
  status: StatusChamado
  prioridade: 'baixa' | 'media' | 'alta'
  equipeId?: string // fila
  responsavelId?: string
  criadoEm: string
  prazo: string
  primeiraRespostaEm?: string
  resolvidoEm?: string
  avaliacao?: number // 1 a 5, dada pelo solicitante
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

export interface Atividade {
  id: string
  tipo: 'tarefa' | 'ligacao' | 'reuniao' | 'email'
  titulo: string
  contaId?: string
  oportunidadeId?: string
  donoId: string
  quando: string // AAAA-MM-DD
  concluida: boolean
  notas?: string
}

export interface Proposta {
  id: string
  numero: string
  oportunidadeId: string
  empresa: string
  itens: { planoId: string; qtd: number }[]
  desconto: number
  validade: string
  status: 'rascunho' | 'enviada' | 'aceita' | 'recusada'
  donoId?: string
  criadaEm: string
}

export interface Meta {
  id: string
  donoId: string
  mes: string // AAAA-MM
  valor: number
}

export interface Artigo {
  id: string
  titulo: string
  categoria: string
  conteudo: string
  publico: boolean
  autorId: string
  atualizadoEm: string
  usos: number
}

export interface Mensagem {
  id: string
  chamadoId: string
  autor: string
  tipo: 'cliente' | 'resposta' | 'nota'
  texto: string
  quando: string
}

export interface SolicitacaoLgpd {
  id: string
  contaId: string
  titular: string
  email: string
  tipo: 'acesso' | 'correcao' | 'exclusao' | 'portabilidade'
  status: 'aberta' | 'em_analise' | 'concluida' | 'negada'
  abertaEm: string
  prazo: string
  responsavelId?: string
}

export interface Custo {
  id: string
  descricao: string
  categoria: 'infra' | 'ferramenta' | 'pessoal' | 'outros'
  valorMensal: number
  desde: string
}

export interface Implantacao {
  id: string
  contaId: string
  agenteId?: string
  titulo: string
  etapa: 'configurar' | 'testar' | 'homologar' | 'publicado'
  responsavelId?: string
  checklist: { item: string; feito: boolean }[]
  criadaEm: string
}

export interface Incidente {
  id: string
  agenteId: string
  contaId: string
  quando: string
  tipo: 'erro' | 'lentidao' | 'fora_do_ar' | 'resposta_ruim'
  descricao: string
  resolvido: boolean
}

export interface Configuracoes {
  sla: Record<'alta' | 'media' | 'baixa', { resposta: number; solucao: number }> // horas
  politicas: {
    aprovacaoInterna: boolean
    dominioInterno: string
    doisFatores: boolean
    sessaoDias: number
    bloquearAposInatividadeDias: number
    revisaoAcessosMeses: number
  }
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
  atividades: Atividade[]
  propostas: Proposta[]
  metas: Meta[]
  artigos: Artigo[]
  mensagens: Mensagem[]
  lgpd: SolicitacaoLgpd[]
  custos: Custo[]
  implantacoes: Implantacao[]
  incidentes: Incidente[]
  config: Configuracoes
}
