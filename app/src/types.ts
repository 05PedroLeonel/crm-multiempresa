import type { Acessos, AppId } from './lib/acessos'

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

// O que a equipe recebe. Sem fila, ela não aparece como destino de chamado nem de ocorrência.
export interface FilaEquipe {
  app: AppId // em qual aplicativo a fila aparece
  atende: 'clientes' | 'interno' | 'ambos'
  ajuda: string // uma linha dizendo com o que ela ajuda (aparece na Central de ajuda)
  assuntos: string[] // opções de assunto das ocorrências internas
}

export interface Equipe {
  id: string
  nome: string
  descricao: string
  cor: CorEquipe
  acessos: Acessos
  criadaEm: string
  fila?: FilaEquipe
  enviaPara: string[] // além dela mesma, para quais equipes pode mandar (nível "Equipe" em Criar e Atribuir)
  protegida?: boolean // só um administrador coloca ou tira gente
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
  origem: 'cadastro' | 'indicacao' | 'site' | 'manual' | 'anuncio'
  campanhaId?: string // veio de qual campanha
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

// triagem = ninguém pegou · desenvolvimento = alguém está cuidando · aguardando = falta o solicitante responder
export type StatusChamado = 'triagem' | 'desenvolvimento' | 'aguardando' | 'proposta' | 'aprovado' | 'entregue' | 'recusado'

export interface Chamado {
  id: string
  numero: string // CH-0001 (cliente) ou OC-0001 (ocorrência interna)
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
  passouPor?: string[] // equipes que já cuidaram dele: continuam acompanhando, sem mexer
  responsavelId?: string
  criadoEm: string
  prazo: string
  primeiraRespostaEm?: string
  resolvidoEm?: string
  pausadoEm?: string // desde quando espera o solicitante (o prazo para de correr)
  pausaMs?: number // quanto tempo já ficou parado esperando o solicitante
  avaliacao?: number // 1 a 5, dada pelo solicitante
  valorProjeto?: number
  valorMensal?: number
  problemaId?: string // faz parte de um problema conhecido
  membroId?: string // pedido de acesso: quem vai receber (quando não é o próprio solicitante)
}

// Várias ocorrências com a mesma causa
export type StatusProblema = 'identificado' | 'aguardando' | 'assistida' | 'resolvido'

export interface Problema {
  id: string
  numero: string // PB-0001
  titulo: string
  descricao: string
  causa?: string
  contorno?: string // o que dizer ou fazer enquanto não resolve
  status: StatusProblema
  prioridade: 'baixa' | 'media' | 'alta'
  equipeId: string
  responsavelId?: string
  passouPor?: string[] // equipes que já cuidaram: continuam acompanhando
  criadoPorId?: string
  criadoEm: string
  resolvidoEm?: string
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
  responsavelId?: string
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
    ajudaPara: string[] // equipes para quem qualquer colaborador pode abrir ocorrência, mesmo sem outro acesso
  }
  marketing: ConfigMarketing
}

// ---------------- Marketing e tráfego pago ----------------
export interface ProjetoMkt {
  id: string
  nome: string
  descricao: string
  link?: string // página para onde o anúncio leva
  cor: CorEquipe
  ativo: boolean
  contaId?: string // preenchido = os leads vão para o CRM desta conta, e não para o Hub de Vendas da LN
  atencao?: string // cuidado ao anunciar
}

export type ObjetivoCampanha = 'reconhecimento' | 'trafego' | 'engajamento' | 'leads' | 'vendas'
export type DestinoCampanha = 'whatsapp' | 'site' | 'formulario'
export type StatusCampanha = 'rascunho' | 'aprovacao' | 'pronta' | 'ativa' | 'pausada' | 'encerrada'

export interface Campanha {
  id: string
  nome: string
  projetoId: string
  objetivo: ObjetivoCampanha
  destino: DestinoCampanha
  status: StatusCampanha
  orcamentoDiario: number
  inicio: string
  fim?: string
  custoLeadMax?: number // quanto aceitamos pagar por contato
  responsavelId?: string
  criadaEm: string
  aprovadaPor?: string
  observacao?: string
}

// Mesma estrutura do Meta: Campanha → Conjunto de anúncios → Anúncio
export interface ConjuntoAnuncios {
  id: string
  campanhaId: string
  nome: string
  publicoId: string
}

export interface Anuncio {
  id: string
  campanhaId: string
  conjuntoId: string
  criativoId: string
  nome: string
  status: 'ativo' | 'pausado' | 'em_analise' | 'reprovado'
}

// Uma linha por anúncio por dia: é o formato em que o Meta devolve os números
export interface DesempenhoAnuncio {
  id: string
  data: string
  campanhaId: string
  conjuntoId: string
  anuncioId: string
  gasto: number // sem imposto, igual ao que aparece no Meta
  impressoes: number
  cliques: number
  leads: number
}

export interface PublicoMkt {
  id: string
  nome: string
  tipo: 'interesse' | 'parecido' | 'quente'
  local: string
  idadeMin: number
  idadeMax: number
  interesses: string[]
  tamanho: number // estimativa de pessoas
}

export type ArteCriativo = 'chat' | 'agenda' | 'grafico' | 'planilha' | 'loja' | 'marca'
export type StatusCriativo = 'ideia' | 'producao' | 'aprovacao' | 'aprovado' | 'reprovado'

export interface Criativo {
  id: string
  nome: string
  projetoId: string
  formato: 'imagem' | 'video' | 'carrossel' | 'story'
  titulo: string
  texto: string
  botao: string
  arte: ArteCriativo
  status: StatusCriativo
  responsavelId?: string
  criadoEm: string
  comentario?: string
}

export interface LeadMkt {
  id: string
  nome: string
  telefone: string
  email: string
  cidade: string
  campanhaId: string
  anuncioId: string
  canal: DestinoCampanha
  recebidoEm: string
  status: 'novo' | 'conversa' | 'encaminhado' | 'descartado'
  motivo?: string // por que foi descartado
  mensagem?: string
  responsavelId?: string
  oportunidadeId?: string // virou oportunidade no Hub de Vendas
  contaDestino?: string // foi para o CRM de uma conta (ex.: uAIInvest)
}

export interface ConfigMarketing {
  tetoMensal: number // verba máxima por mês, sem imposto
  alertaPct: number // avisar quando passar desta parte do teto
  custoLeadMax: number // alvo padrão
  impostoMeta: number // o Meta soma os impostos brasileiros na fatura
  encaminharSozinho: boolean // lead novo já vira oportunidade sem ninguém clicar
  conectado: boolean // na maquete é sempre falso
  etapas: { id: string; feita: boolean }[]
}

// ---------------- Exibições e painéis (personalização) ----------------
export type Operador =
  | 'igual' | 'diferente' | 'contem' | 'nao_contem' | 'comeca' | 'termina'
  | 'maior' | 'maior_igual' | 'menor' | 'menor_igual' | 'entre'
  | 'em' | 'antes' | 'depois' | 'hoje' | 'ontem' | 'amanha' | 'ultimos_dias' | 'proximos_dias' | 'mais_de_dias'
  | 'esta_semana' | 'este_mes' | 'mes_passado' | 'proximo_mes' | 'este_ano'
  | 'um_de' | 'nenhum_de' | 'sou_eu' | 'minhas_equipes'
  | 'sim' | 'nao' | 'vazio' | 'preenchido'

export interface Condicao {
  tipo: 'condicao'
  id: string
  campo: string
  operador: Operador
  valor?: string | number | string[]
  valor2?: string | number
}

export interface GrupoFiltro {
  tipo: 'grupo'
  id: string
  juncao: 'e' | 'ou'
  itens: (Condicao | GrupoFiltro)[]
}

export interface Exibicao {
  id: string
  nome: string
  descricao?: string
  tabela: string // id da tabela no catálogo de metadados
  colunas: string[]
  filtro: GrupoFiltro
  ordem?: { campo: string; direcao: 'asc' | 'desc' }
  sistema: boolean // true = vale para todos; false = pessoal ou de uma equipe
  donoId?: string
  equipeId?: string // preenchido = só esta equipe vê
  atualizadaEm: string
}

export type TipoVisual = 'fila' | 'numero' | 'lista' | 'barras' | 'colunas' | 'rosca' | 'linha'
export type Agregacao = 'contagem' | 'soma' | 'media' | 'minimo' | 'maximo'

export interface ComponentePainel {
  id: string
  titulo: string
  exibicaoId?: string // vazio = espaço reservado do formato
  visual: TipoVisual
  agruparPor?: string
  periodo?: 'dia' | 'semana' | 'mes'
  agregacao: Agregacao
  campoValor?: string
  limite?: number
  largura: 1 | 2 | 3 | 4
}

export type FormatoPainel = 'fila' | 'visao4' | 'regular3' | 'destaque3' | 'duas2' | 'branco'

export interface Painel {
  id: string
  nome: string
  descricao?: string
  app: AppId
  formato: FormatoPainel
  colunas: 2 | 3 | 4
  componentes: ComponentePainel[]
  sistema: boolean
  donoId?: string
  equipeId?: string // preenchido = só esta equipe vê
  atualizadoEm: string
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
  problemas: Problema[]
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
  projetos: ProjetoMkt[]
  campanhas: Campanha[]
  conjuntos: ConjuntoAnuncios[]
  anuncios: Anuncio[]
  desempenho: DesempenhoAnuncio[]
  publicos: PublicoMkt[]
  criativos: Criativo[]
  leadsmkt: LeadMkt[]
  exibicoes: Exibicao[]
  paineis: Painel[]
  config: Configuracoes
}
