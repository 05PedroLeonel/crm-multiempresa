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
  outroCrm?: string // endereço, quando a empresa tem um CRM igual a este só para ela
  segmento?: Segmento // muda os cuidados do agente (saúde, jurídico, investimento…)
  guardaDias?: number // por quanto tempo guardamos as conversas. Vazio = o padrão da LN
}

export type Segmento = 'saude' | 'juridico' | 'investimentos' | 'educacao' | 'pet' | 'hospedagem' | 'loja' | 'servicos'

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
  liderId?: string // quem conversa com cada pessoa desta equipe e acompanha o desenvolvimento dela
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
  modeloId?: string // qual agente a empresa quer: é assim que sabemos o que vale construir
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
  implantacao?: number // cobrado uma vez só
  implantacaoCobrada?: boolean
  fim?: string
  renovacaoAutomatica?: boolean
  assinaturas?: { nome: string; papel: string; quando: string }[]
}

export type Canal = 'whatsapp' | 'crm' | 'site' | 'crm+whatsapp'

// rascunho = sendo montado · teste = pronto para o cliente experimentar · ativo = no ar
export type StatusAgente = 'rascunho' | 'teste' | 'ativo' | 'pausado'

export interface Agente {
  id: string
  contaId: string // da própria empresa = uso próprio, sem contrato nem plano
  contratoId: string
  planoId: string
  nome: string
  canal: Canal
  status: StatusAgente
  chave: string
  chaveTrocadaEm?: string
  modeloId?: string // de qual modelo de agente ele foi copiado
  externo?: boolean // roda no código de outro sistema: aqui só chega o que ele avisa pelo contrato de integração
  versao: number // a que está no ar (0 = nenhuma ainda)
  modelo: string // modelo de IA da versão no ar. É configuração, nunca fica fixo no código
  horario?: string
  limiteGasto: number // R$ por mês em IA e WhatsApp. Chegou nele, o agente para e chama uma pessoa
  pausadoPor?: 'ln' | 'cliente' | 'limite'
  ultimoSinal?: string // último aviso que ele mandou para o CRM
  codigoPublico?: string // endereço da página de conversa. Quem cria é o servidor
}

// ---------------- Motor de agentes ----------------
export type FerramentaId = 'consultar_agenda' | 'marcar_horario' | 'buscar_produto' | 'montar_orcamento' | 'gerar_cobranca' | 'lancar_financeiro' | 'pesquisar_fontes' | 'abrir_chamado' | 'chamar_pessoa'

export interface ItemBase { id: string; titulo: string; texto: string }

// Tudo que muda o jeito de o agente responder fica na versão
export interface ConfigAgente {
  instrucoes: string
  tom: string
  modelo: string
  horario: string
  ferramentas: FerramentaId[]
  transferir: string // quando chamar uma pessoa, além dos casos fixos
  base: ItemBase[]
}

export interface VersaoAgente extends ConfigAgente {
  id: string
  agenteId: string
  contaId: string
  numero: number
  situacao: 'rascunho' | 'publicada' | 'anterior'
  autor: string
  motivo: string
  criadaEm: string
  publicadaEm?: string
  resultado?: { certos: number; total: number }
  rodada?: Rodada
}

// Os testes respondidos pela IA de verdade. Quem escreve é o servidor. "marca" diz para qual texto e quais perguntas ela vale
export interface Rodada { quando: string; marca: string; custo: number; linhas: { caso: string; certo: boolean; resposta: string; porque: string }[] }

export interface CasoTeste {
  id: string
  agenteId: string
  contaId: string
  pergunta: string
  espera: 'responder' | 'transferir' | 'recusar' | 'agendar'
  deve: string[] // palavras que precisam aparecer na resposta
}

export interface ModeloAgente {
  id: string
  nome: string
  resumo: string
  paraQuem: string
  interno: boolean // trabalha para a LN, não é vendido
  dificuldade: 'simples' | 'media' | 'alta'
  situacao: 'pronto' | 'construindo' | 'planejado'
  ordem: number
  planoId: string
  implantacao: number // sugestão de valor único
  prazoDias: number
  instrucoes: string
  ferramentas: FerramentaId[]
  checklist: string[]
  testes: Pick<CasoTeste, 'pergunta' | 'espera' | 'deve'>[]
  medidas: string[] // como o cliente vê que valeu a pena
}

export type ResultadoExecucao = 'respondida' | 'transferida' | 'recusada' | 'erro'

// Cada resposta de um agente, do jeito que ele manda pelo contrato de integração
export interface Execucao {
  id: string
  chaveUnica: string // o mesmo aviso duas vezes conta uma vez só
  contaId: string
  agenteId: string
  conversaId?: string
  quando: string
  versao: number
  modelo: string
  modeloNome?: string // agente de outro sistema: a versão que ele usou, que pode não ser a nossa
  tokensEntrada: number
  tokensCache: number
  tokensSaida: number
  mensagensWhats: number // três balões = três mensagens cobradas
  custo: number
  duracaoMs: number
  resultado: ResultadoExecucao
  ferramentas: FerramentaId[]
}

// Fila de trabalho: o que falhou tenta de novo sozinho e, se não der, para aqui até alguém ver
export interface EventoFila {
  id: string
  chaveUnica: string
  contaId: string
  agenteId?: string
  tipo: 'mensagem_recebida' | 'enviar_mensagem' | 'consultar_agenda' | 'lembrete' | 'cobranca'
  detalhe: string
  erro: string
  criadoEm: string
  tentativas: number
  situacao: 'tentando' | 'parado' | 'resolvido' | 'descartado'
  proximaEm?: string
  resolvidoPor?: string
  repetidos: number // quantas vezes o mesmo aviso chegou e foi ignorado
}

// ---------------- Conversas ----------------
export type MotivoTransferencia = 'pediu_pessoa' | 'nao_soube' | 'assunto_sensivel' | 'reclamacao' | 'erro' | 'limite'
export type SituacaoConversa = 'agente' | 'esperando' | 'pessoa' | 'encerrada'

export interface Conversa {
  id: string
  contaId: string
  agenteId: string
  pessoa: string
  telefone: string
  canal: 'whatsapp' | 'site' | 'crm'
  situacao: SituacaoConversa
  motivo?: MotivoTransferencia
  assumidaPor?: string // membro da empresa do cliente ou da LN
  contatoId?: string
  iniciadaEm: string
  ultimaEm: string
  ultimaDoClienteEm: string // abre a janela de 24 horas do WhatsApp
  transferidaEm?: string
  autorizou?: string // quando a pessoa aceitou receber mensagem nossa
  pediuParar?: string
  nota?: number
  agendamentoId?: string
  quemId?: string // quando a pessoa está logada no CRM ou no portal
}

export interface Fala {
  id: string
  conversaId: string
  contaId: string
  de: 'cliente' | 'agente' | 'pessoa' | 'nota' | 'sistema'
  autor: string
  texto: string
  quando: string
  tipo?: 'texto' | 'audio' | 'imagem'
  modeloMsgId?: string // mensagem com modelo aprovado pela Meta
}

export interface ModeloMensagem {
  id: string
  contaId: string
  nome: string
  categoria: 'utilidade' | 'marketing'
  texto: string
  situacao: 'em_analise' | 'aprovado' | 'reprovado'
}

export interface RespostaPronta { id: string; contaId: string; titulo: string; texto: string }

// Nota do auditor. Ele só sugere: quem aprova é uma pessoa
export interface Avaliacao {
  id: string
  conversaId: string
  contaId: string
  agenteId: string
  nota: number // 1 a 5
  achados: string[]
  sugestao?: { titulo: string; texto: string; pergunta: string }
  situacao: 'nova' | 'aprovada' | 'descartada'
  criadaEm: string
  revisadaPor?: string
}

// ---------------- Agenda ----------------
// Horários sempre no relógio do cliente (AAAA-MM-DDTHH:mm), sem converter fuso
export interface ServicoAgenda { id: string; nome: string; duracaoMin: number; preco?: number }
export interface UnidadeAgenda { id: string; nome: string; endereco: string }
export interface ProfissionalAgenda {
  id: string
  nome: string
  unidadeId: string
  servicos: string[]
  horarios: { dia: number; de: string; ate: string }[] // dia 0 = domingo
}

export interface Agenda {
  id: string
  contaId: string
  agenteId?: string
  fuso: string
  passoMin: number // de quanto em quanto tempo oferece horário
  folgaMin: number // descanso entre um atendimento e outro
  antecedenciaHoras: number
  ateDias: number
  seguraMin: number // quanto tempo o horário fica reservado durante a conversa
  cancelarHoras: number
  lembreteHoras: number
  politica: string
  foraDoAr?: boolean // a agenda externa caiu: o agente não promete horário
  servicos: ServicoAgenda[]
  unidades: UnidadeAgenda[]
  profissionais: ProfissionalAgenda[]
  feriados: { data: string; nome: string }[]
}

export type StatusAgendamento = 'reservado' | 'marcado' | 'confirmado' | 'atendido' | 'faltou' | 'cancelado'

export interface Agendamento {
  id: string
  contaId: string
  servicoId: string
  profissionalId: string
  pessoa: string
  telefone: string
  inicio: string
  fim: string
  status: StatusAgendamento
  seguraAte?: string // só na reserva
  origem: 'agente' | 'pessoa'
  criadoEm: string
  conversaId?: string
  remarcacoes: number
  daEspera?: boolean // vaga cancelada que foi para quem esperava
  lembreteEm?: string
}

export interface EsperaAgenda {
  id: string
  contaId: string
  servicoId: string
  profissionalId?: string
  pessoa: string
  telefone: string
  periodo: 'manha' | 'tarde' | 'qualquer'
  situacao: 'esperando' | 'encaixado' | 'desistiu'
  criadoEm: string
}

// ---------------- O que os agentes guardam ----------------
export type FormaPagamento = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'outra'
// O que o Agente Financeiro anotou. Em centavos, para a soma nunca errar
export interface LancamentoCaixa {
  id: string
  numero: number // o que aparece na conversa: "apague o 12"
  contaId: string
  agenteId: string
  conversaId?: string
  tipo: 'entrada' | 'gasto'
  centavos: number
  categoria: string
  descricao: string
  forma: FormaPagamento
  dia: string // AAAA-MM-DD
  quem: string
  criadoEm: string
  apagadoEm?: string // some da soma, mas não da história
}

// Uma novidade que o Agente de Pesquisa separou, sempre com a origem
export interface Achado {
  id: string
  contaId: string
  agenteId: string
  titulo: string
  leitura: string // por que importa
  temas: string[]
  fontes: { nome: string; endereco: string }[]
  confianca: 'alta' | 'media' | 'baixa'
  quando: string
}

// ---------------- Gestão e liderança ----------------
export type TipoReuniao = 'um_a_um' | 'carreira' | 'equipe' | 'diretoria' | 'cliente' | 'geral'
export interface ItemPauta { id: string; texto: string; quem: string; visto?: boolean } // quem = quem pôs na pauta
export interface Reuniao {
  id: string
  contaId: string
  tipo: TipoReuniao
  titulo: string
  quando: string // AAAA-MM-DDTHH:MM, hora de quem marcou
  duracaoMin: number
  donoId: string // quem conduz e fecha a ata
  pessoas: string[] // os outros, da equipe
  clienteId?: string
  equipeId?: string
  repete?: 'semanal' | 'quinzenal' | 'mensal'
  situacao: 'marcada' | 'feita' | 'cancelada'
  pauta: ItemPauta[]
  fatos: string[]
  decisoes: string[]
  anotacoes?: string // só quem conduz lê
  fechadaEm?: string
}
export interface Combinado {
  id: string
  contaId: string
  texto: string
  donoId: string // quem vai fazer
  prazo?: string
  situacao: 'aberto' | 'feito' | 'cancelado'
  origem: 'pessoa' | 'sentinela'
  reuniaoId?: string
  clienteId?: string
  criadoPorId: string
  criadoEm: string
  feitoEm?: string
  adiado?: number // quantas vezes o prazo mudou
}
// O plano de desenvolvimento de uma pessoa: um objetivo por vez, em passos pequenos
export interface PlanoPessoa {
  id: string
  contaId: string
  pessoaId: string
  liderId: string
  objetivo: string
  porque: string
  passos: { id: string; texto: string; feito: boolean }[]
  ate: string
  situacao: 'andando' | 'concluido' | 'pausado'
  criadoEm: string
}
// Quem cuida do quê, e quem assume se a pessoa faltar
export interface Cobertura {
  id: string
  contaId: string
  oque: string
  principalId: string
  reservaId?: string
  situacao: 'coberto' | 'treinando' | 'descoberto'
  obs?: string
  revistoEm: string
}
export interface Iniciativa {
  id: string
  contaId: string
  titulo: string
  porque: string
  medida: string // como vamos saber se deu certo
  alvo: string
  agora?: string // o que a medida mostra hoje
  donoId: string
  provarAte: string // até quando precisa mostrar valor
  situacao: 'ideia' | 'validando' | 'valeu' | 'parada'
  aprendizado?: string
  criadaEm: string
}

// ---------------- Sentinelas ----------------
// Olham os números de tempos em tempos sem gastar com IA. Só chamam a IA quando aparece coisa nova.
export interface PontoRonda { chave: string; texto: string; detalhe: string; ir: string; tom: 'vermelho' | 'ambar'; n: number }
export interface Ronda {
  id: string
  contaId: string
  sentinela: string
  quando: string
  pontos: PontoRonda[]
  novos: string[] // chaves dos pontos que não existiam, ou pioraram, desde a ronda anterior
  resumo?: string
  passos?: string[]
  custo: number // 0 = não acordou a IA
}

// ---------------- Dados pessoais ----------------
export interface Fornecedor {
  id: string
  nome: string
  paraQue: string
  dados: string
  onde: string
  situacao: 'em_uso' | 'previsto'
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
  conversas: number
  resolvidas: number // sem precisar de pessoa
  erros: number
  tempoMs: number // tempo médio até responder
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
  itens: ItemFatura[]
}

export interface ItemFatura { nome: string; valor: number }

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
  autorizou?: string // quando aceitou receber mensagem
  pediuParar?: string // não mandamos mais nada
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
  itens: { planoId: string; qtd: number; modeloId?: string }[]
  desconto: number
  implantacao?: number // valor único
  piloto?: { meta: string; alvo: number; medida: MedidaPiloto; dias: number }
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

export type MedidaPiloto = 'marcados' | 'resolvidas' | 'conversas'

export interface Implantacao {
  id: string
  contaId: string
  agenteId?: string
  titulo: string
  etapa: 'configurar' | 'testar' | 'homologar' | 'publicado'
  responsavelId?: string
  checklist: { item: string; feito: boolean }[]
  criadaEm: string
  prazo: string
  publicadaEm?: string
  // Só o cliente aprova, pelo portal
  homologacao?: { situacao: 'pedida' | 'aprovada' | 'ajustes'; quando: string; por?: string; comentario?: string }
  acompanhamento?: { dia: number; item: string; feito: boolean }[] // primeiros dias no ar
  piloto?: { meta: string; alvo: number; medida: MedidaPiloto; inicio: string; fim: string; resultado?: 'atingiu' | 'nao_atingiu' }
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
  // Roteiro: pausar, avisar, corrigir e registrar
  vezes?: number // o mesmo erro de novo soma aqui, não abre outro
  aviso?: { texto: string; quando: string } // o que o cliente lê no portal
  correcao?: string // a causa e o que mudou
  resolvidoEm?: string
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
    cadastroAberto?: boolean // false = cliente só entra por convite, não pela página de entrada
    ajudaPara: string[] // equipes para quem qualquer colaborador pode abrir ocorrência, mesmo sem outro acesso
  }
  marketing: ConfigMarketing
  agentes: {
    avisosFranquia: [number, number] // avisa o cliente e a LN ao passar destas partes (%)
    limitePadrao: number // limite de gasto de um agente novo, em R$ por mês
    guardaDias: number // conversas e execuções apagadas depois disso
    horaSuporte: number // R$ por hora de gente, para a margem
    horasPorChamado: number
    avisoIA: string // primeira frase de toda conversa
    iaLigada?: boolean // o servidor tem a chave da IA. Quem diz é ele, nunca a tela
    tetoDiaIA?: number // R$ por dia somando todos os agentes. Passou, ninguém gasta mais até o dia virar
    sentinelas?: Record<string, { ligada: boolean; ia: boolean }>
  }
  gestao?: { umAUmDias: number; carreiraDias: number } // de quanto em quanto tempo cada pessoa conversa com o líder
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
  conectado: boolean // falso até a ligação com o Meta existir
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
  modelosagente: ModeloAgente[]
  versoes: VersaoAgente[]
  testes: CasoTeste[]
  execucoes: Execucao[]
  eventos: EventoFila[]
  conversas: Conversa[]
  falas: Fala[]
  modelosmsg: ModeloMensagem[]
  prontas: RespostaPronta[]
  avaliacoes: Avaliacao[]
  agendas: Agenda[]
  agendamentos: Agendamento[]
  esperas: EsperaAgenda[]
  caixa: LancamentoCaixa[]
  achados: Achado[]
  reunioes: Reuniao[]
  combinados: Combinado[]
  desenvolvimento: PlanoPessoa[]
  coberturas: Cobertura[]
  iniciativas: Iniciativa[]
  rondas: Ronda[]
  fornecedores: Fornecedor[]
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
