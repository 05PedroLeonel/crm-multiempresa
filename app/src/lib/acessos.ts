// =====================================================================
// Motor de acessos — inspirado no modelo do Dynamics 365 / Dataverse:
//  • Aplicativos: cada área da empresa tem o seu (Hub de Vendas, Atendimento…)
//  • Tabelas: cada privilégio (ler, criar, editar…) tem um nível de alcance
//      Nenhum → Próprio (o que é dele) → Equipe (das equipes dele) → Tudo
//  • Campos sensíveis: Oculto → Mascarado → Ler → Editar
//  • Usuário recebe a SOMA do que as equipes dele dão + acessos individuais.
//    Vale sempre o maior nível (igual ao Dynamics: acesso é cumulativo).
//  • Administrador acessa tudo.
// Aqui fica o CATÁLOGO (o que existe para liberar) e a conta de quanto cada um tem.
// As regras de uso (quem pode criar, assumir, passar adiante…) ficam em regras.ts.
// O servidor confere tudo de novo com estes mesmos arquivos antes de gravar.
//
// Só entra na lista de privilégios o que existe de verdade no sistema:
// se a célula aparece no Painel de Acessos, algum botão depende dela.
// =====================================================================
import { escondida, UAI } from '../data/edicao'

export type AppId = 'gestao' | 'vendas' | 'marketing' | 'atendimento' | 'contratos' | 'financeiro' | 'ia' | 'acessos'

export type TabelaId =
  | 'contas'
  | 'oportunidades'
  | 'contratos'
  | 'planos'
  | 'agentes'
  | 'consumo'
  | 'chamados'
  | 'problemas'
  | 'faturas'
  | 'dadosclientes'
  | 'membrosclientes'
  | 'vercomo'
  | 'atividades'
  | 'propostas'
  | 'metas'
  | 'artigos'
  | 'lgpd'
  | 'custos'
  | 'implantacoes'
  | 'incidentes'
  | 'modelos'
  | 'execucoes'
  | 'conversas'
  | 'avaliacoes'
  | 'agendas'
  | 'fornecedores'
  | 'configuracoes'
  | 'personalizacao'
  | 'reunioes'
  | 'pessoas'
  | 'iniciativas'
  | 'sentinelas'
  | 'campanhas'
  | 'criativos'
  | 'leadsmkt'
  | 'verbamkt'
  | 'integracoes'
  | 'iniciogeral'
  | 'usuarios'
  | 'equipes'
  | 'auditoria'

export type Privilegio = 'ler' | 'criar' | 'editar' | 'apagar' | 'atribuir'
export type Nivel = 0 | 1 | 2 | 3
export type AcessoCampo = 0 | 1 | 2 | 3

export type CampoId =
  | 'contas.desconto'
  | 'oportunidades.valor'
  | 'contratos.valor'
  | 'planos.custo'
  | 'consumo.custo'
  | 'faturas.valor'
  | 'agentes.chave'
  | 'dadosclientes.telefone'
  | 'membrosclientes.email'
  | 'usuarios.email'
  | 'campanhas.gasto'
  | 'leadsmkt.contato'

export interface Acessos {
  apps: AppId[]
  tabelas: Partial<Record<TabelaId, Partial<Record<Privilegio, Nivel>>>>
  campos: Partial<Record<CampoId, AcessoCampo>>
}

export const ACESSO_VAZIO: Acessos = { apps: [], tabelas: {}, campos: {} }

// ---------- Catálogo ----------
export interface AreaApp {
  id: string
  nome: string
  tabela: TabelaId // precisa poder LER esta tabela para a área aparecer
  comFila?: boolean // e também estar numa equipe que tenha fila neste aplicativo
  grupo?: string // título na lateral. Sem grupo, segue o de cima
}

export interface InfoApp {
  id: AppId
  nome: string
  descricao: string
  sigla: string
  cor: string
  areas: AreaApp[]
}

const TODOS_APPS: InfoApp[] = [
  {
    id: 'gestao', nome: 'Gestão e Liderança', sigla: 'GL', cor: '#A8431C',
    descricao: 'O seu dia, reuniões com a pauta pronta, o que ficou combinado, pessoas e iniciativas.',
    areas: [
      { id: 'meudia', nome: 'Meu dia', tabela: 'reunioes', grupo: 'Hoje' },
      { id: 'reunioes', nome: 'Reuniões', tabela: 'reunioes' },
      { id: 'combinados', nome: 'Combinados', tabela: 'reunioes' },
      { id: 'pessoas', nome: 'Pessoas', tabela: 'pessoas', grupo: 'Liderança' },
      { id: 'iniciativas', nome: 'Iniciativas', tabela: 'iniciativas' },
      { id: 'saude', nome: 'Saúde da semana', tabela: 'pessoas' },
      { id: 'novidades', nome: 'Novidades', tabela: 'iniciativas', grupo: 'Mercado' },
    ],
  },
  {
    id: 'vendas', nome: 'Hub de Vendas', sigla: 'HV', cor: '#185FA5',
    descricao: 'Atividades, funil, propostas, contas, metas, agentes para vender e preços.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'oportunidades', grupo: 'Trabalho' },
      { id: 'resumo', nome: 'Resumo de vendas', tabela: 'oportunidades' },
      { id: 'atividades', nome: 'Atividades', tabela: 'atividades' },
      { id: 'oportunidades', nome: 'Oportunidades', tabela: 'oportunidades' },
      { id: 'propostas', nome: 'Propostas', tabela: 'propostas' },
      { id: 'contas', nome: 'Contas', tabela: 'contas', grupo: 'Clientes' },
      { id: 'metas', nome: 'Metas', tabela: 'metas', grupo: 'Referência' },
      { id: 'modelos', nome: 'Agentes e pacotes', tabela: 'modelos' },
      { id: 'catalogo', nome: 'Catálogo e preços', tabela: 'planos' },
    ],
  },
  {
    id: 'marketing', nome: 'Hub de Marketing', sigla: 'HM', cor: '#993556',
    descricao: 'Campanhas, anúncios no Meta (Facebook e Instagram), criativos, leads e verba.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'campanhas', grupo: 'Trabalho' },
      { id: 'resumo', nome: 'Resumo das campanhas', tabela: 'campanhas' },
      { id: 'projetos', nome: 'O que divulgamos', tabela: 'campanhas' },
      { id: 'campanhas', nome: 'Campanhas', tabela: 'campanhas' },
      { id: 'meta', nome: 'Visão do Meta', tabela: 'campanhas' },
      { id: 'criativos', nome: 'Criativos', tabela: 'criativos' },
      { id: 'publicos', nome: 'Públicos', tabela: 'campanhas', grupo: 'Anúncios' },
      { id: 'leads', nome: 'Leads', tabela: 'leadsmkt' },
      { id: 'verba', nome: 'Verba', tabela: 'verbamkt', grupo: 'Dinheiro' },
      { id: 'conexao', nome: 'Conexão com o Meta', tabela: 'integracoes' },
    ],
  },
  {
    id: 'atendimento', nome: 'Atendimento', sigla: 'AT', cor: '#0F6E56',
    descricao: 'Painel do Agente por equipe, chamados, problemas, visão completa de cada cliente e “ver como o cliente”.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'chamados', comFila: true, grupo: 'Trabalho' },
      { id: 'painel', nome: 'Atendimento de hoje', tabela: 'chamados', comFila: true },
      { id: 'fila', nome: 'Fila de chamados', tabela: 'chamados', comFila: true },
      { id: 'problemas', nome: 'Problemas', tabela: 'problemas' },
      { id: 'clientes', nome: 'Clientes', tabela: 'contas', grupo: 'Clientes' },
      { id: 'usuarios', nome: 'Usuários dos clientes', tabela: 'membrosclientes' },
      { id: 'conhecimento', nome: 'Base de conhecimento', tabela: 'artigos', grupo: 'Referência' },
      { id: 'sla', nome: 'Prazos (SLA)', tabela: 'chamados' },
      { id: 'dados', nome: 'Dados dos clientes', tabela: 'dadosclientes', grupo: 'Dados e agentes' },
      { id: 'conversas', nome: 'Conversas dos agentes', tabela: 'conversas' },
      { id: 'agendas', nome: 'Agendas dos clientes', tabela: 'agendas' },
    ],
  },
  {
    id: 'contratos', nome: 'Contratos e Jurídico', sigla: 'CJ', cor: '#854F0B',
    descricao: 'Contratos, assinaturas, renovações, pedidos de LGPD e quem recebe os dados.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'contratos', grupo: 'Trabalho' },
      { id: 'painel', nome: 'Pendências jurídicas', tabela: 'contratos' },
      { id: 'contratos', nome: 'Contratos', tabela: 'contratos' },
      { id: 'renovacoes', nome: 'Renovações', tabela: 'contratos' },
      { id: 'lgpd', nome: 'LGPD: pedidos de titulares', tabela: 'lgpd', grupo: 'Dados pessoais' },
      { id: 'fornecedores', nome: 'Fornecedores e guarda', tabela: 'fornecedores' },
      { id: 'modelos', nome: 'Modelos de documento', tabela: 'contratos', grupo: 'Referência' },
    ],
  },
  {
    id: 'financeiro', nome: 'Financeiro', sigla: 'FI', cor: '#3B6D11',
    descricao: 'Receita recorrente, faturas, inadimplência, custos e margem.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'faturas', grupo: 'Trabalho' },
      { id: 'resultado', nome: 'Resultado', tabela: 'faturas' },
      { id: 'recorrente', nome: 'Receita recorrente', tabela: 'faturas' },
      { id: 'faturas', nome: 'Faturas', tabela: 'faturas', grupo: 'Cobrança' },
      { id: 'inadimplencia', nome: 'Inadimplência', tabela: 'faturas' },
      { id: 'caixa', nome: 'Caixa', tabela: 'custos', grupo: 'Gastos' },
      { id: 'custos', nome: 'Custos fixos', tabela: 'custos' },
      { id: 'consumo', nome: 'Consumo de IA', tabela: 'consumo' },
    ],
  },
  {
    id: 'ia', nome: 'Operação de IA', sigla: 'IA', cor: '#534AB7',
    descricao: 'Modelos, versões e testes dos agentes, implantações, conversas, agendas, erros, incidentes e consumo.',
    areas: [
      { id: 'paineis', nome: 'Painéis', tabela: 'agentes', grupo: 'Acompanhar' },
      { id: 'saude', nome: 'Saúde dos agentes', tabela: 'agentes' },
      { id: 'sentinelas', nome: 'Sentinelas', tabela: 'sentinelas' },
      { id: 'agentes', nome: 'Agentes', tabela: 'agentes', grupo: 'Montar' },
      { id: 'modelos', nome: 'Modelos de agente', tabela: 'modelos' },
      { id: 'implantacoes', nome: 'Implantações', tabela: 'implantacoes' },
      { id: 'desenvolvimento', nome: 'Desenvolvimento', tabela: 'personalizacao' },
      { id: 'conversas', nome: 'Conversas', tabela: 'conversas', grupo: 'No ar' },
      { id: 'auditor', nome: 'Auditor de conversas', tabela: 'avaliacoes' },
      { id: 'agendas', nome: 'Agendas', tabela: 'agendas' },
      { id: 'execucoes', nome: 'Execuções e erros', tabela: 'execucoes' },
      { id: 'incidentes', nome: 'Incidentes', tabela: 'incidentes' },
      { id: 'consumo', nome: 'Consumo de tokens', tabela: 'consumo', grupo: 'Custos' },
      { id: 'catalogo', nome: 'Planos e custos', tabela: 'planos' },
    ],
  },
  {
    id: 'acessos', nome: 'Painel de Acessos', sigla: 'PA', cor: '#26215C',
    descricao: 'Usuários, equipes, pedidos de acesso, regras de segurança e auditoria.',
    areas: [
      { id: 'usuarios', nome: 'Usuários', tabela: 'usuarios', grupo: 'Gente' },
      { id: 'equipes', nome: 'Equipes', tabela: 'equipes' },
      { id: 'solicitacoes', nome: 'Pedidos de acesso', tabela: 'usuarios' },
      { id: 'seguranca', nome: 'Regras de segurança', tabela: 'configuracoes', grupo: 'Sistema' },
      { id: 'conexoes', nome: 'Conexões', tabela: 'configuracoes' },
      { id: 'auditoria', nome: 'Auditoria', tabela: 'auditoria' },
    ],
  },
]

// O CRM da uAIInvest não tem algumas áreas (data/edicao.ts)
const DESCRICAO_UAI: Partial<Record<AppId, string>> = {
  vendas: 'Atividades, funil, propostas, contas, metas e preços.',
  ia: 'Saúde dos agentes, conversas, erros, incidentes e consumo.',
}
/** Cada área fica sabendo o grupo dela, mesmo que a primeira do grupo não esteja liberada para a pessoa. */
function agrupar(l: AreaApp[]): AreaApp[] { let g: string | undefined; return l.map((a) => ({ ...a, grupo: (g = a.grupo ?? g) })) }
export const APPS: InfoApp[] = TODOS_APPS.map((a) => ({ ...a, descricao: (UAI && DESCRICAO_UAI[a.id]) || a.descricao, areas: agrupar(a.areas).filter((ar) => !escondida(ar.tabela)) }))

export const appPorId = (id: AppId) => APPS.find((a) => a.id === id)!

interface InfoTabela { id: TabelaId; nome: string; descricao: string; privilegios: Privilegio[] }
const TODAS_TABELAS: InfoTabela[] = [
  { id: 'contas', nome: 'Contas', descricao: 'Empresas e pessoas clientes', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'oportunidades', nome: 'Oportunidades', descricao: 'Funil de vendas', privilegios: ['ler', 'criar', 'editar', 'apagar', 'atribuir'] },
  { id: 'contratos', nome: 'Contratos', descricao: 'Contrato-mestre e anexos. Nascem sozinhos da venda; quem edita envia, assina, renova e encerra', privilegios: ['ler', 'editar'] },
  { id: 'planos', nome: 'Planos', descricao: 'Catálogo e preços', privilegios: ['ler'] },
  { id: 'agentes', nome: 'Agentes', descricao: 'Agentes das contas, com versões e testes. Nascem sozinhos do contrato. Quem edita muda, publica, volta versão e pausa', privilegios: ['ler', 'editar'] },
  { id: 'consumo', nome: 'Consumo', descricao: 'Tokens e mensagens por agente', privilegios: ['ler'] },
  { id: 'chamados', nome: 'Chamados e ocorrências', descricao: 'Pedidos de clientes e pedidos entre as áreas da LN. Criar e atribuir seguem também a lista de equipes para quem a equipe pode mandar', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'problemas', nome: 'Problemas', descricao: 'Várias ocorrências com a mesma causa', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'faturas', nome: 'Faturas', descricao: 'Cobrança mensal', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'dadosclientes', nome: 'Dados dos clientes', descricao: 'Contatos e vendas dentro do CRM de cada cliente (LGPD)', privilegios: ['ler'] },
  { id: 'membrosclientes', nome: 'Usuários dos clientes', descricao: 'Quem entra no portal de cada cliente: aprovar, bloquear, trocar perfil', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'vercomo', nome: 'Ver como o cliente', descricao: 'Abrir o portal de um cliente em modo só leitura (fica na auditoria)', privilegios: ['ler'] },
  { id: 'usuarios', nome: 'Usuários', descricao: 'Pessoas da LN. Criar = liberar cadastro novo. Editar = bloquear e desbloquear. Atribuir = entregar acesso', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'equipes', nome: 'Equipes', descricao: 'Equipes, o que cada uma acessa e para quem pode mandar ocorrência', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'auditoria', nome: 'Auditoria', descricao: 'Registro de quem fez o quê', privilegios: ['ler'] },
  { id: 'atividades', nome: 'Atividades', descricao: 'Ligações, reuniões e tarefas de vendas', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'propostas', nome: 'Propostas', descricao: 'Propostas comerciais enviadas aos clientes', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'metas', nome: 'Metas', descricao: 'Metas mensais de venda por pessoa', privilegios: ['ler', 'editar'] },
  { id: 'artigos', nome: 'Base de conhecimento', descricao: 'Artigos de ajuda e respostas prontas', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'lgpd', nome: 'Pedidos de titulares', descricao: 'Pedidos de acesso, correção e exclusão de dados (LGPD)', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'custos', nome: 'Custos e caixa', descricao: 'Despesas mensais fixas e o caixa da empresa. Criar = lançar no caixa e conversar com o agente que cuida dele', privilegios: ['ler', 'criar', 'apagar'] },
  { id: 'implantacoes', nome: 'Implantações', descricao: 'Colocar um agente no ar para um cliente. Nascem sozinhas da proposta aceita', privilegios: ['ler', 'editar', 'atribuir'] },
  { id: 'incidentes', nome: 'Incidentes', descricao: 'Erros e falhas dos agentes', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'modelos', nome: 'Modelos de agente', descricao: 'O catálogo que é copiado em cada venda: instruções, ferramentas, checklist e testes', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'execucoes', nome: 'Execuções e erros', descricao: 'Cada resposta dos agentes e a lista do que falhou. Editar = tentar de novo ou descartar', privilegios: ['ler', 'editar'] },
  { id: 'conversas', nome: 'Conversas dos agentes', descricao: 'O que os clientes dos clientes escreveram (LGPD). Editar = assumir, responder e devolver ao agente', privilegios: ['ler', 'editar'] },
  { id: 'avaliacoes', nome: 'Auditor de conversas', descricao: 'Notas e sugestões do auditor. Editar = aprovar ou descartar', privilegios: ['ler', 'editar'] },
  { id: 'agendas', nome: 'Agendas dos clientes', descricao: 'Horários, marcações e lista de espera de cada cliente. Editar = marcar, remarcar e configurar', privilegios: ['ler', 'editar'] },
  { id: 'fornecedores', nome: 'Fornecedores e guarda de dados', descricao: 'Quem mais recebe os dados dos clientes e por quanto tempo guardamos (LGPD)', privilegios: ['ler', 'editar'] },
  { id: 'personalizacao', nome: 'Personalização do sistema', descricao: 'Exibições e painéis. Próprio = só para si. Equipe = para a equipe dela. Tudo = para todos da LN. Ler abre a área Desenvolvimento', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'campanhas', nome: 'Campanhas', descricao: 'Campanhas, conjuntos, anúncios, públicos e projetos divulgados', privilegios: ['ler', 'criar', 'editar', 'apagar', 'atribuir'] },
  { id: 'criativos', nome: 'Criativos', descricao: 'Imagens, vídeos e textos dos anúncios', privilegios: ['ler', 'criar', 'editar', 'apagar', 'atribuir'] },
  { id: 'leadsmkt', nome: 'Leads dos anúncios', descricao: 'Contatos que chegaram pelas campanhas', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'verbamkt', nome: 'Verba de marketing', descricao: 'Ver o teto do mês. Quem edita muda o teto e aprova campanha antes de gastar', privilegios: ['ler', 'editar'] },
  { id: 'integracoes', nome: 'Conexões externas', descricao: 'Ligação com o Meta e outros serviços', privilegios: ['ler', 'editar'] },
  { id: 'reunioes', nome: 'Reuniões e combinados', descricao: 'Quem participa sempre vê a própria reunião. Conversa a dois e de carreira só os dois veem, em qualquer nível, inclusive administrador', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'pessoas', nome: 'Pessoas', descricao: 'Plano de desenvolvimento e quem cobre quem. Próprio = só o seu. Quem lidera uma equipe vê o das pessoas dela', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'iniciativas', nome: 'Iniciativas e novidades', descricao: 'O que está sendo testado, com prazo para provar valor, e o que o Agente de Pesquisa separou', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'sentinelas', nome: 'Sentinelas', descricao: 'As rondas automáticas de cada área. Mostram nomes e valores de todas elas: libere só para quem pode ver tudo. Editar = ligar, desligar e rodar', privilegios: ['ler', 'editar'] },
  { id: 'iniciogeral', nome: 'Início: geral da empresa', descricao: 'Resumo da empresa inteira na tela inicial, só com números somados', privilegios: ['ler'] },
  { id: 'configuracoes', nome: 'Regras e conexões', descricao: 'Políticas de acesso, prazos, sessões, gasto da IA e situação do sistema. A chave da IA e as cópias são só do administrador', privilegios: ['ler', 'editar'] },
]
const TABELA_UAI: Partial<Record<TabelaId, string>> = {
  agentes: 'Os agentes da LN. Quem edita pausa e muda o limite de gasto',
  conversas: 'O que os assinantes escreveram (LGPD). Editar = assumir, responder e devolver ao agente',
}
export const TABELAS: InfoTabela[] = TODAS_TABELAS.filter((t) => !escondida(t.id)).map((t) => ({ ...t, descricao: (UAI && TABELA_UAI[t.id]) || t.descricao }))

// Mesmas tabelas, agrupadas por assunto para a matriz não virar uma lista sem fim
const TODOS_GRUPOS: { nome: string; tabelas: TabelaId[] }[] = [
  { nome: 'Tela inicial', tabelas: ['iniciogeral'] },
  { nome: 'Gestão e liderança', tabelas: ['reunioes', 'pessoas', 'iniciativas'] },
  { nome: 'Clientes e vendas', tabelas: ['contas', 'oportunidades', 'propostas', 'atividades', 'metas', 'planos'] },
  { nome: 'Marketing', tabelas: ['campanhas', 'criativos', 'leadsmkt', 'verbamkt', 'integracoes'] },
  { nome: 'Atendimento', tabelas: ['chamados', 'problemas', 'membrosclientes', 'dadosclientes', 'vercomo', 'artigos'] },
  { nome: 'Contratos e jurídico', tabelas: ['contratos', 'lgpd', 'fornecedores'] },
  { nome: 'Financeiro', tabelas: ['faturas', 'custos'] },
  { nome: 'Operação de IA', tabelas: ['agentes', 'modelos', 'implantacoes', 'conversas', 'avaliacoes', 'agendas', 'execucoes', 'incidentes', 'sentinelas', 'consumo', 'personalizacao'] },
  { nome: 'Pessoas e segurança', tabelas: ['usuarios', 'equipes', 'auditoria', 'configuracoes'] },
]

export const GRUPOS_TABELAS = TODOS_GRUPOS.map((g) => ({ ...g, tabelas: g.tabelas.filter((t) => !escondida(t)) }))

export const NOME_PRIVILEGIO: Record<Privilegio, string> = {
  ler: 'Ler', criar: 'Criar', editar: 'Editar', apagar: 'Apagar', atribuir: 'Atribuir',
}
export const PRIVILEGIOS: Privilegio[] = ['ler', 'criar', 'editar', 'apagar', 'atribuir']

export const NIVEIS: { valor: Nivel; nome: string; explicacao: string }[] = [
  { valor: 0, nome: 'Nenhum', explicacao: 'Sem acesso' },
  { valor: 1, nome: 'Próprio', explicacao: 'Só os registros de que a pessoa é dona' },
  { valor: 2, nome: 'Equipe', explicacao: 'Registros de qualquer pessoa das mesmas equipes' },
  { valor: 3, nome: 'Tudo', explicacao: 'Todos os registros da empresa' },
]

// O que cada nível quer dizer em cada privilégio (aparece ao passar o mouse na matriz)
const EXPLICA: Record<Privilegio, [string, string, string, string]> = {
  ler: ['Não vê', 'Vê só o que é da própria pessoa', 'Vê o que é das equipes dela', 'Vê tudo da empresa'],
  criar: ['Não cria', 'Cria só para si', 'Cria para as equipes dela e para as equipes liberadas', 'Cria para qualquer pessoa ou equipe'],
  editar: ['Não muda', 'Muda só o que é da própria pessoa', 'Muda o que é das equipes dela', 'Muda tudo da empresa'],
  apagar: ['Não apaga', 'Apaga só o que é da própria pessoa', 'Apaga o que é das equipes dela', 'Apaga qualquer um'],
  atribuir: ['Não assume nem passa adiante', 'Só assume para si', 'Passa para colegas das equipes dela e para as equipes liberadas', 'Passa para qualquer pessoa ou equipe'],
}
const EXPLICA_USUARIOS: Partial<Record<Privilegio, [string, string, string, string]>> = {
  criar: ['Não libera cadastro novo', 'Libera cadastro novo nas equipes dela', 'Libera cadastro novo nas equipes dela', 'Libera cadastro novo em qualquer equipe que não seja protegida'],
  editar: ['Não bloqueia ninguém', 'Bloqueia gente das equipes dela', 'Bloqueia gente das equipes dela', 'Bloqueia qualquer pessoa, menos administrador e equipe protegida'],
  atribuir: ['Não entrega acesso', 'Coloca e tira gente só das equipes dela', 'Coloca e tira gente só das equipes dela', 'Entrega acesso de qualquer equipe que não seja protegida'],
}
export const explicarNivel = (t: TabelaId, p: Privilegio, n: Nivel) => ((t === 'usuarios' && EXPLICA_USUARIOS[p]) || EXPLICA[p])[n]

const TODOS_CAMPOS: { id: CampoId; tabela: TabelaId; nome: string; porque: string }[] = [
  { id: 'contas.desconto', tabela: 'contas', nome: 'Desconto da conta', porque: 'Negociação comercial' },
  { id: 'oportunidades.valor', tabela: 'oportunidades', nome: 'Valor da oportunidade', porque: 'Previsão de receita' },
  { id: 'contratos.valor', tabela: 'contratos', nome: 'Valor do contrato', porque: 'Condição comercial' },
  { id: 'planos.custo', tabela: 'planos', nome: 'Custo e margem dos planos', porque: 'Estratégia de preço' },
  { id: 'consumo.custo', tabela: 'consumo', nome: 'Custo de IA e WhatsApp', porque: 'Custo interno' },
  { id: 'faturas.valor', tabela: 'faturas', nome: 'Valor das faturas', porque: 'Financeiro' },
  { id: 'agentes.chave', tabela: 'agentes', nome: 'Chave do agente', porque: 'Segredo técnico' },
  { id: 'dadosclientes.telefone', tabela: 'dadosclientes', nome: 'Telefone dos contatos, conversas e agendas dos clientes', porque: 'Dado pessoal (LGPD)' },
  { id: 'membrosclientes.email', tabela: 'membrosclientes', nome: 'E-mail dos usuários dos clientes', porque: 'Dado pessoal' },
  { id: 'usuarios.email', tabela: 'usuarios', nome: 'E-mail dos usuários', porque: 'Dado pessoal' },
  { id: 'campanhas.gasto', tabela: 'campanhas', nome: 'Valor investido em anúncios', porque: 'Custo interno' },
  { id: 'leadsmkt.contato', tabela: 'leadsmkt', nome: 'Telefone e e-mail dos leads', porque: 'Dado pessoal (LGPD)' },
]

export const CAMPOS = TODOS_CAMPOS.map((c) => (escondida(c.tabela) ? { ...c, tabela: 'conversas' as const, nome: 'Telefone nas conversas' } : c))

export const NIVEIS_CAMPO: { valor: AcessoCampo; nome: string }[] = [
  { valor: 0, nome: 'Oculto' },
  { valor: 1, nome: 'Mascarado' },
  { valor: 2, nome: 'Ler' },
  { valor: 3, nome: 'Editar' },
]

// ---------- Cálculo do acesso efetivo ----------
export const ACESSO_TOTAL: Acessos = {
  apps: APPS.map((a) => a.id),
  tabelas: Object.fromEntries(TABELAS.map((t) => [t.id, Object.fromEntries(t.privilegios.map((p) => [p, 3]))])),
  campos: Object.fromEntries(CAMPOS.map((c) => [c.id, 3])),
}

export function somar(...lista: Acessos[]): Acessos {
  const r: Acessos = { apps: [], tabelas: {}, campos: {} }
  for (const a of lista) {
    for (const app of a.apps) if (!r.apps.includes(app)) r.apps.push(app)
    for (const [t, privs] of Object.entries(a.tabelas) as [TabelaId, Partial<Record<Privilegio, Nivel>>][]) {
      const atual = (r.tabelas[t] ??= {})
      for (const [p, n] of Object.entries(privs) as [Privilegio, Nivel][]) atual[p] = Math.max(atual[p] ?? 0, n) as Nivel
    }
    for (const [c, n] of Object.entries(a.campos) as [CampoId, AcessoCampo][]) r.campos[c] = Math.max(r.campos[c] ?? 0, n) as AcessoCampo
  }
  return r
}

export function nivelDe(a: Acessos, t: TabelaId, p: Privilegio): Nivel {
  return a.tabelas[t]?.[p] ?? 0
}

export function campoDe(a: Acessos, c: CampoId): AcessoCampo {
  return a.campos[c] ?? 0
}

// Onde cada acesso veio (para mostrar "via equipe Comercial")
export interface Origem {
  tipo: 'equipe' | 'individual' | 'admin'
  nome: string
}

export function origensTabela(fontes: { origem: Origem; acessos: Acessos }[], t: TabelaId, p: Privilegio) {
  return fontes.filter((f) => nivelDe(f.acessos, t, p) > 0).map((f) => ({ ...f.origem, nivel: nivelDe(f.acessos, t, p) }))
}

export function contarAcessos(a: Acessos) {
  const tabelas = Object.values(a.tabelas).filter((p) => p && Object.values(p).some((n) => (n ?? 0) > 0)).length
  const campos = Object.values(a.campos).filter((n) => (n ?? 0) > 0).length
  return { apps: a.apps.length, tabelas, campos }
}

// O que há em "novo" acima do teto, comparado com o que já existia (só o que AUMENTA conta)
export function passaDoTeto(antes: Acessos, novo: Acessos, teto: Acessos): boolean {
  if (novo.apps.some((x) => !antes.apps.includes(x) && !teto.apps.includes(x))) return true
  for (const [t, privs] of Object.entries(novo.tabelas) as [TabelaId, Partial<Record<Privilegio, Nivel>>][]) {
    for (const [p, n] of Object.entries(privs) as [Privilegio, Nivel][]) if (n > nivelDe(antes, t, p) && n > nivelDe(teto, t, p)) return true
  }
  return (Object.entries(novo.campos) as [CampoId, AcessoCampo][]).some(([c, n]) => n > campoDe(antes, c) && n > campoDe(teto, c))
}

export function mascarar(valor: string) {
  if (valor.length <= 4) return '••••'
  return '•'.repeat(Math.max(4, valor.length - 4)).slice(0, 8) + valor.slice(-4)
}
