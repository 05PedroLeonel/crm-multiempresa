// =====================================================================
// Motor de acessos — inspirado no modelo do Dynamics 365 / Dataverse:
//  • Aplicativos: cada área da empresa tem o seu (Hub de Vendas, Atendimento…)
//  • Tabelas: cada privilégio (ler, criar, editar…) tem um nível de alcance
//      Nenhum → Próprio (o que é dele) → Equipe (das equipes dele) → Tudo
//  • Campos sensíveis: Oculto → Mascarado → Ler → Editar
//  • Usuário recebe a SOMA do que as equipes dele dão + acessos individuais.
//    Vale sempre o maior nível (igual ao Dynamics: acesso é cumulativo).
//  • Administrador acessa tudo.
// No sistema real, essas mesmas regras são aplicadas pelo banco de dados.
// =====================================================================

export type AppId = 'vendas' | 'atendimento' | 'contratos' | 'financeiro' | 'ia' | 'acessos'

export type TabelaId =
  | 'contas'
  | 'oportunidades'
  | 'contratos'
  | 'planos'
  | 'agentes'
  | 'consumo'
  | 'chamados'
  | 'faturas'
  | 'dadosclientes'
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
  | 'usuarios.email'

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
}

export interface InfoApp {
  id: AppId
  nome: string
  descricao: string
  sigla: string
  cor: string
  areas: AreaApp[]
}

export const APPS: InfoApp[] = [
  {
    id: 'vendas', nome: 'Hub de Vendas', sigla: 'HV', cor: '#185FA5',
    descricao: 'Funil de oportunidades, contas de clientes e catálogo de planos.',
    areas: [
      { id: 'resumo', nome: 'Resumo de vendas', tabela: 'oportunidades' },
      { id: 'oportunidades', nome: 'Oportunidades', tabela: 'oportunidades' },
      { id: 'contas', nome: 'Contas', tabela: 'contas' },
      { id: 'catalogo', nome: 'Catálogo e preços', tabela: 'planos' },
    ],
  },
  {
    id: 'atendimento', nome: 'Atendimento', sigla: 'AT', cor: '#0F6E56',
    descricao: 'Fila de chamados por equipe, prazos e casos de sob medida.',
    areas: [
      { id: 'fila', nome: 'Fila de chamados', tabela: 'chamados' },
      { id: 'clientes', nome: 'Clientes', tabela: 'contas' },
      { id: 'dados', nome: 'Dados dos clientes', tabela: 'dadosclientes' },
    ],
  },
  {
    id: 'contratos', nome: 'Contratos e Jurídico', sigla: 'CJ', cor: '#854F0B',
    descricao: 'Contrato-mestre, anexos por plano, assinaturas e modelos.',
    areas: [
      { id: 'contratos', nome: 'Contratos', tabela: 'contratos' },
      { id: 'modelos', nome: 'Modelos de documento', tabela: 'contratos' },
    ],
  },
  {
    id: 'financeiro', nome: 'Financeiro', sigla: 'FI', cor: '#3B6D11',
    descricao: 'Resultado por conta, faturas e custo de IA e WhatsApp.',
    areas: [
      { id: 'resultado', nome: 'Resultado', tabela: 'faturas' },
      { id: 'faturas', nome: 'Faturas', tabela: 'faturas' },
      { id: 'consumo', nome: 'Consumo e custos', tabela: 'consumo' },
    ],
  },
  {
    id: 'ia', nome: 'Operação de IA', sigla: 'IA', cor: '#534AB7',
    descricao: 'Agentes ativos, chaves, consumo de tokens e implantação.',
    areas: [
      { id: 'agentes', nome: 'Agentes', tabela: 'agentes' },
      { id: 'consumo', nome: 'Consumo de tokens', tabela: 'consumo' },
      { id: 'catalogo', nome: 'Planos e modelos', tabela: 'planos' },
    ],
  },
  {
    id: 'acessos', nome: 'Painel de Acessos', sigla: 'PA', cor: '#26215C',
    descricao: 'Usuários, equipes, o que cada um acessa e pedidos de cadastro.',
    areas: [
      { id: 'usuarios', nome: 'Usuários', tabela: 'usuarios' },
      { id: 'equipes', nome: 'Equipes', tabela: 'equipes' },
      { id: 'solicitacoes', nome: 'Pedidos de acesso', tabela: 'usuarios' },
      { id: 'auditoria', nome: 'Auditoria', tabela: 'auditoria' },
    ],
  },
]

export const appPorId = (id: AppId) => APPS.find((a) => a.id === id)!

export const TABELAS: { id: TabelaId; nome: string; descricao: string; privilegios: Privilegio[] }[] = [
  { id: 'contas', nome: 'Contas', descricao: 'Empresas e pessoas clientes', privilegios: ['ler', 'criar', 'editar', 'apagar', 'atribuir'] },
  { id: 'oportunidades', nome: 'Oportunidades', descricao: 'Funil de vendas', privilegios: ['ler', 'criar', 'editar', 'apagar', 'atribuir'] },
  { id: 'contratos', nome: 'Contratos', descricao: 'Contrato-mestre e anexos', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'planos', nome: 'Planos', descricao: 'Catálogo e preços', privilegios: ['ler', 'editar'] },
  { id: 'agentes', nome: 'Agentes', descricao: 'Agentes ativos nas contas', privilegios: ['ler', 'criar', 'editar', 'apagar'] },
  { id: 'consumo', nome: 'Consumo', descricao: 'Tokens e mensagens por agente', privilegios: ['ler'] },
  { id: 'chamados', nome: 'Chamados', descricao: 'Suporte e sob medida', privilegios: ['ler', 'criar', 'editar', 'atribuir'] },
  { id: 'faturas', nome: 'Faturas', descricao: 'Cobrança mensal', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'dadosclientes', nome: 'Dados dos clientes', descricao: 'Contatos e vendas dentro do CRM de cada cliente (LGPD)', privilegios: ['ler'] },
  { id: 'usuarios', nome: 'Usuários', descricao: 'Pessoas da empresa e pedidos de cadastro', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'equipes', nome: 'Equipes', descricao: 'Equipes e os acessos delas', privilegios: ['ler', 'criar', 'editar'] },
  { id: 'auditoria', nome: 'Auditoria', descricao: 'Registro de quem fez o quê', privilegios: ['ler'] },
]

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

export const CAMPOS: { id: CampoId; tabela: TabelaId; nome: string; porque: string }[] = [
  { id: 'contas.desconto', tabela: 'contas', nome: 'Desconto da conta', porque: 'Negociação comercial' },
  { id: 'oportunidades.valor', tabela: 'oportunidades', nome: 'Valor da oportunidade', porque: 'Previsão de receita' },
  { id: 'contratos.valor', tabela: 'contratos', nome: 'Valor do contrato', porque: 'Condição comercial' },
  { id: 'planos.custo', tabela: 'planos', nome: 'Custo e margem dos planos', porque: 'Estratégia de preço' },
  { id: 'consumo.custo', tabela: 'consumo', nome: 'Custo de IA e WhatsApp', porque: 'Custo interno' },
  { id: 'faturas.valor', tabela: 'faturas', nome: 'Valor das faturas', porque: 'Financeiro' },
  { id: 'agentes.chave', tabela: 'agentes', nome: 'Chave do agente', porque: 'Segredo técnico' },
  { id: 'dadosclientes.telefone', tabela: 'dadosclientes', nome: 'Telefone dos contatos dos clientes', porque: 'Dado pessoal (LGPD)' },
  { id: 'usuarios.email', tabela: 'usuarios', nome: 'E-mail dos usuários', porque: 'Dado pessoal' },
]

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

// Limita o que alguém pode conceder ao que ele mesmo tem (o Dynamics faz igual:
// ninguém dá a outra pessoa mais acesso do que possui).
export function limitar(a: Acessos, teto: Acessos): Acessos {
  return {
    apps: a.apps.filter((x) => teto.apps.includes(x)),
    tabelas: Object.fromEntries(
      Object.entries(a.tabelas).map(([t, privs]) => [
        t,
        Object.fromEntries(Object.entries(privs ?? {}).map(([p, n]) => [p, Math.min(n ?? 0, nivelDe(teto, t as TabelaId, p as Privilegio))])),
      ]),
    ),
    campos: Object.fromEntries(Object.entries(a.campos).map(([c, n]) => [c, Math.min(n ?? 0, campoDe(teto, c as CampoId))])),
  }
}

export function mascarar(valor: string) {
  if (valor.length <= 4) return '••••'
  return '•'.repeat(Math.max(4, valor.length - 4)).slice(0, 8) + valor.slice(-4)
}
