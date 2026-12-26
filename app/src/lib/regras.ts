// =====================================================================
// As regras de quem pode o quê, num lugar só.
//
//  • A tela usa estas funções para mostrar ou esconder cada botão e para
//    montar as listas ("para quem posso passar?").
//  • O guarda (conferir) usa as mesmas funções para recusar a gravação se
//    alguma tela deixar passar. Nada é salvo sem passar por ele.
//  • No sistema real quem confere é o servidor (servidor/), com este mesmo arquivo.
//
// Funções puras: recebem o banco e a pessoa, não dependem do React.
// =====================================================================
import type { Agendamento, Agente, Banco, Campanha, Chamado, Configuracoes, Conversa, Cobertura, Combinado, Equipe, EventoFila, Fala, Implantacao, Incidente, Iniciativa, LancamentoCaixa, Membro, Mensagem, ModeloAgente, PlanoPessoa, Reuniao, VersaoAgente } from '../types'
import {
  ACESSO_TOTAL, ACESSO_VAZIO, TABELAS, campoDe, nivelDe, passaDoTeto, somar,
  type Acessos, type AppId, type CampoId, type Nivel, type Origem, type Privilegio, type TabelaId,
} from './acessos'
import { podePortal, type AcaoPortal } from './permissoes'
import { EQUIPE_N1 } from './areas'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { agoraEm, ocupa, porqueNaoMarca } from './agenda'
import { configDe, ehVolta, interessados, porqueNaoEnvia, porqueNaoPublica, porqueNaoVaiAoAr } from './operacao'
import { META_INTERESSADOS } from '../data/modelosAgente'
import { igual } from './igual'
import { conferirCobertura, conferirCombinado, conferirIniciativa, conferirPlano, conferirReuniao } from './gestao'

// ---------------------------------------------------------------------
// Quem é a pessoa e quanto ela tem
// ---------------------------------------------------------------------
export interface Fonte { origem: Origem; acessos: Acessos }

export function fontesDe(b: Banco, m: Membro): Fonte[] {
  if (m.admin) return [{ origem: { tipo: 'admin', nome: 'Administrador' }, acessos: ACESSO_TOTAL }]
  const deEquipes = m.equipes
    .map((id) => b.equipes.find((e) => e.id === id))
    .filter((e): e is Equipe => !!e)
    .map((e) => ({ origem: { tipo: 'equipe' as const, nome: e.nome }, acessos: e.acessos }))
  return [...deEquipes, { origem: { tipo: 'individual', nome: 'Acesso individual' }, acessos: m.acessos }]
}

export const efetivoDe = (b: Banco, m: Membro): Acessos => somar(...fontesDe(b, m).map((f) => f.acessos))

export interface Quem {
  b: Banco
  eu: Membro
  efetivo: Acessos
  colegas: Set<string> // quem divide alguma equipe comigo (e eu)
  destinos: Set<string> // equipes para quem as minhas equipes podem mandar
}

export function quemE(b: Banco, eu: Membro): Quem {
  const interno = eu.tipo === 'interno'
  const colegas = new Set([eu.id])
  if (interno) for (const m of b.membros) if (m.equipes.some((e) => eu.equipes.includes(e))) colegas.add(m.id)
  return {
    b, eu, colegas,
    efetivo: interno ? efetivoDe(b, eu) : ACESSO_VAZIO,
    destinos: new Set(b.equipes.filter((e) => eu.equipes.includes(e.id)).flatMap((e) => e.enviaPara)),
  }
}

export const nivelQ = (q: Quem, t: TabelaId, p: Privilegio): Nivel => nivelDe(q.efetivo, t, p)
const naEquipe = (q: Quem, id?: string) => !!id && q.eu.equipes.includes(id)

// ---------------------------------------------------------------------
// Alcance: um nível chega neste registro?
// ---------------------------------------------------------------------
export type Registro = { id?: string; donoId?: string; responsavelId?: string; contaId?: string; equipeId?: string }

// Nestas, quem manda é a fila: ser responsável pela conta do cliente não dá direito de mexer no chamado
const COM_FILA: TabelaId[] = ['chamados', 'problemas']
const donoDireto = (r: Registro) => r.responsavelId ?? r.donoId
function donoDe(q: Quem, t: TabelaId, r: Registro) {
  if (t === 'contas') return r.donoId
  return donoDireto(r) ?? (COM_FILA.includes(t) ? undefined : q.b.contas.find((c) => c.id === r.contaId)?.donoId)
}

export function alcanca(q: Quem, n: Nivel, t: TabelaId, r: Registro): boolean {
  if (n === 3) return true
  if (n === 0) return false
  const dono = donoDe(q, t, r)
  if (dono === q.eu.id) return true
  if (n === 1) return false
  // Se o registro está na fila de uma equipe, vale a equipe. Dividir outra equipe com o responsável não abre a fila dele.
  if (r.equipeId) return naEquipe(q, r.equipeId)
  return dono !== undefined && q.colegas.has(dono)
}

export function pode(q: Quem, t: TabelaId, p: Privilegio, r?: Registro): boolean {
  if (!r) return nivelQ(q, t, p) > 0
  if (p === 'atribuir') return podeAtribuir(q, t, r)
  if (p === 'criar') return podeCriar(q, t, r)
  const n = nivelQ(q, t, p)
  return alcanca(q, n, t, r) || (t === 'problemas' && p === 'ler' && n > 0 && acompanhaProblema(q, r))
}

// Problema de outra equipe: acompanham, sem mexer, quem registrou, a equipe que passou adiante e a que tem ocorrência ligada
const acompanhaProblema = (q: Quem, r: Registro & { criadoPorId?: string; passouPor?: string[] }) => r.criadoPorId === q.eu.id || !!r.passouPor?.some((e) => naEquipe(q, e)) || q.b.chamados.some((c) => c.problemaId === r.id && naEquipe(q, c.equipeId))

// ---------------------------------------------------------------------
// Criar: o nível diz para quem o registro novo pode ir
// ---------------------------------------------------------------------
export function podeMandarPara(q: Quem, equipeId: string, p: 'criar' | 'atribuir', t: TabelaId = 'chamados'): boolean {
  const n = nivelQ(q, t, p)
  if (n === 3) return true
  if (n === 0) return false
  return naEquipe(q, equipeId) || (n === 2 && q.destinos.has(equipeId))
}

export function podeCriar(q: Quem, t: TabelaId, r?: Registro): boolean {
  const n = nivelQ(q, t, 'criar')
  if (!r || n === 0 || n === 3) return n > 0
  if (r.equipeId && !podeMandarPara(q, r.equipeId, 'criar', t)) return false
  const dono = donoDireto(r)
  if (!dono || dono === q.eu.id) return true
  return n === 2 && q.colegas.has(dono)
}

// Pedir ajuda: além do que a equipe libera, todo colaborador pode abrir ocorrência para as equipes
// marcadas em Regras de segurança (para ninguém ficar sem ter a quem pedir).
export const podePedirAjuda = (q: Quem, equipeId: string) => q.eu.tipo === 'interno' && (q.b.config.politicas.ajudaPara.includes(equipeId) || podeMandarPara(q, equipeId, 'criar'))

export const equipesParaAjuda = (q: Quem) => q.b.equipes.filter((e) => e.fila && e.fila.atende !== 'clientes' && podePedirAjuda(q, e.id))
export const equipesParaCliente = (q: Quem) => q.b.equipes.filter((e) => e.fila && e.fila.atende !== 'interno' && podeMandarPara(q, e.id, 'criar'))

// ---------------------------------------------------------------------
// Atribuir: assumir para si, passar para outra pessoa ou para outra equipe
// ---------------------------------------------------------------------
export function podeAtribuir(q: Quem, t: TabelaId, r: Registro): boolean {
  const n = nivelQ(q, t, 'atribuir')
  if (n === 0) return false
  if (n === 3) return true
  const dono = donoDireto(r)
  if (dono === q.eu.id) return true
  if (dono && n === 1) return false // está com outra pessoa
  if (r.equipeId) return naEquipe(q, r.equipeId)
  if (dono) return q.colegas.has(dono)
  return alcanca(q, nivelQ(q, t, 'ler'), t, r) // sem ninguém e sem fila: basta enxergar
}

export const podeAssumir = (q: Quem, t: TabelaId, r: Registro) => !donoDireto(r) && podeAtribuir(q, t, r)

const ativos = (b: Banco) => b.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')

// Para quem esta pessoa pode passar o registro. Só entra na lista quem consegue trabalhar nele.
export function pessoasPara(q: Quem, t: TabelaId, r: Registro): Membro[] {
  if (!podeAtribuir(q, t, r)) return []
  const n = nivelQ(q, t, 'atribuir')
  return ativos(q.b).filter((m) => {
    if (n === 1 && m.id !== q.eu.id) return false
    if (n === 2 && !q.colegas.has(m.id)) return false
    if (m.admin) return true
    if (r.equipeId && COM_FILA.includes(t)) return m.equipes.includes(r.equipeId)
    return nivelDe(efetivoDe(q.b, m), t, 'editar') > 0
  })
}

export function equipesParaPassar(q: Quem, r: Registro, t: TabelaId = 'chamados'): Equipe[] {
  if (!podeAtribuir(q, t, r)) return []
  return q.b.equipes.filter((e) => e.fila && (e.id === r.equipeId || podeMandarPara(q, e.id, 'atribuir', t)))
}

// ---------------------------------------------------------------------
// Filas: quais equipes a pessoa enxerga em cada aplicativo
// ---------------------------------------------------------------------
export function equipesDoApp(q: Quem, app: AppId): Equipe[] {
  const n = nivelQ(q, 'chamados', 'ler')
  if (n === 0) return []
  return q.b.equipes.filter((e) => e.fila?.app === app && (n === 3 || naEquipe(q, e.id)))
}

// Acompanhar um chamado sem poder mexer: quem pediu, a equipe que já cuidou dele e quem é dono da conta do cliente
export function porqueAcompanha(q: Quem, c: Chamado): 'fila' | 'passou' | 'pediu' | 'conta' | null {
  if (q.eu.tipo !== 'interno') return null
  if (alcanca(q, nivelQ(q, 'chamados', 'ler'), 'chamados', c)) return 'fila'
  if ((c.passouPor ?? []).some((e) => naEquipe(q, e))) return 'passou'
  if (c.origem === 'interno' && c.solicitanteId === q.eu.id) return 'pediu'
  const dono = c.origem === 'externo' ? q.b.contas.find((x) => x.id === c.contaId)?.donoId : undefined
  const n = nivelQ(q, 'chamados', 'ler')
  if (dono && n > 0 && (dono === q.eu.id || (n === 2 && q.colegas.has(dono)))) return 'conta'
  return null
}

// O caixa da própria empresa é do Financeiro. O de um cliente, só de quem atende as conversas dele.
export const veCaixa = (q: Quem, contaId?: string) => nivelQ(q, contaId === EMPRESA_PRINCIPAL ? 'custos' : 'conversas', 'ler') > 0
export const mexeNoCaixa = (q: Quem, contaId?: string) => (contaId === EMPRESA_PRINCIPAL ? nivelQ(q, 'custos', 'criar') : nivelQ(q, 'conversas', 'editar')) > 0

// ---------------------------------------------------------------------
// Entregar acesso
// ---------------------------------------------------------------------
const PODER: [TabelaId, Privilegio][] = [['usuarios', 'criar'], ['usuarios', 'atribuir'], ['equipes', 'criar'], ['equipes', 'editar'], ['configuracoes', 'editar']]
// Equipe marcada como protegida, ou que dá poder sobre os acessos: só um administrador coloca ou tira gente
export const ehProtegida = (e: Equipe) => !!e.protegida || PODER.some(([t, p]) => nivelDe(e.acessos, t, p) > 0)

export function podeEntregarEquipe(q: Quem, e: Equipe): boolean {
  if (q.eu.admin) return true
  const n = nivelQ(q, 'usuarios', 'atribuir')
  if (n === 0 || ehProtegida(e)) return false
  return n === 3 || naEquipe(q, e.id)
}

// Devolve o motivo de NÃO poder mexer no acesso desta pessoa (null = pode)
export function porqueNaoMexe(q: Quem, m: Membro, p: 'atribuir' | 'editar' = 'atribuir'): string | null {
  if (m.id === q.eu.id) return 'Ninguém muda o próprio acesso. Peça a outra pessoa.'
  if (q.eu.admin) return null
  const n = nivelQ(q, 'usuarios', p)
  if (n === 0) return p === 'atribuir' ? 'Você não entrega acesso.' : 'Você não bloqueia usuários.'
  if (m.admin) return 'Só um administrador mexe em outro administrador.'
  const trava = q.b.equipes.find((e) => m.equipes.includes(e.id) && ehProtegida(e))
  if (trava) return `${m.nome.split(' ')[0]} está na equipe ${trava.nome}, que é protegida. Só um administrador mexe.`
  if (n < 3 && m.status !== 'pendente' && !m.equipes.some((e) => naEquipe(q, e))) return 'Essa pessoa não é das suas equipes.'
  return null
}

// O máximo que dá para entregar como acesso individual: o que alguma equipe que ela pode entregar já dá
export function tetoDeEntrega(q: Quem): Acessos {
  if (q.eu.admin) return ACESSO_TOTAL
  if (nivelQ(q, 'usuarios', 'atribuir') < 3) return ACESSO_VAZIO
  return somar(...q.b.equipes.filter((e) => podeEntregarEquipe(q, e)).map((e) => e.acessos))
}

// ---------------------------------------------------------------------
// Exibições e painéis: só para mim (1), para uma equipe minha (2), para todos (3)
// ---------------------------------------------------------------------
export type Personalizavel = { sistema: boolean; donoId?: string; equipeId?: string }
export const vePersonalizado = (q: Quem, x: Personalizavel) => x.sistema || x.donoId === q.eu.id || naEquipe(q, x.equipeId) || (!!x.equipeId && !!q.eu.admin)
export function podePersonalizar(q: Quem, p: 'criar' | 'editar' | 'apagar', x: Personalizavel): boolean {
  const n = nivelQ(q, 'personalizacao', p)
  if (n === 3) return true
  if (x.sistema) return false
  if (x.equipeId) return n === 2 && naEquipe(q, x.equipeId)
  return n >= 1 && x.donoId === q.eu.id
}

// =====================================================================
// O guarda: compara o antes e o depois e devolve o motivo da recusa
// (null = tudo permitido). "efeitos" são as tabelas em que o próprio
// sistema mexe sozinho por causa da ação (automação declarada no código).
// =====================================================================
type ListaBanco = { [K in keyof Banco]: Banco[K] extends { id: string }[] ? K : never }[keyof Banco]
type Linha = { id: string } & Registro & Record<string, unknown>

const TABELA_DA_LISTA: Partial<Record<ListaBanco, TabelaId>> = {
  contas: 'contas', oportunidades: 'oportunidades', contratos: 'contratos', agentes: 'agentes', chamados: 'chamados', problemas: 'problemas',
  faturas: 'faturas', atividades: 'atividades', propostas: 'propostas', artigos: 'artigos', lgpd: 'lgpd', custos: 'custos',
  implantacoes: 'implantacoes', incidentes: 'incidentes', projetos: 'campanhas', campanhas: 'campanhas', conjuntos: 'campanhas', anuncios: 'campanhas',
  publicos: 'campanhas', criativos: 'criativos', leadsmkt: 'leadsmkt',
  modelosagente: 'modelos', versoes: 'agentes', testes: 'agentes', eventos: 'execucoes', conversas: 'conversas', modelosmsg: 'conversas', prontas: 'conversas',
  avaliacoes: 'avaliacoes', agendas: 'agendas', agendamentos: 'agendas', esperas: 'agendas', fornecedores: 'fornecedores',
}
// Fazem parte de outro registro: criar uma versão ou um horário é "editar" o agente ou a agenda
const PARTES = new Set<string>(['versoes', 'testes', 'modelosmsg', 'prontas', 'agendamentos', 'esperas', 'fornecedores'])
const DE_DESTINO = ['responsavelId', 'donoId', 'equipeId']
// Mudam junto quando alguém assume ou passa adiante
const JUNTO_DO_DESTINO: Partial<Record<TabelaId, string[]>> = { chamados: ['status', 'nivel', 'passouPor', 'pausadoEm', 'pausaMs', 'categoria', 'primeiraRespostaEm'], problemas: ['passouPor'], criativos: ['status'], leadsmkt: ['status'] }
const CAMPO_SENSIVEL: Partial<Record<TabelaId, Record<string, CampoId>>> = {
  contas: { desconto: 'contas.desconto' }, oportunidades: { valorMensal: 'oportunidades.valor' }, contratos: { valorMensal: 'contratos.valor', desconto: 'contratos.valor' },
  faturas: { valor: 'faturas.valor' }, agentes: { chave: 'agentes.chave' },
}

const nomeTabela = (t: TabelaId) => TABELAS.find((x) => x.id === t)?.nome ?? t
const mudados = (a: object, d: object) => [...new Set([...Object.keys(a), ...Object.keys(d)])].filter((k) => !igual((a as Record<string, unknown>)[k], (d as Record<string, unknown>)[k]))

function diferencas(antes: { id: string }[], depois: { id: string }[]) {
  if (antes === depois) return []
  const m = new Map(antes.map((x) => [x.id, x]))
  const r: { a?: Linha; d?: Linha }[] = []
  for (const d of depois) {
    const a = m.get(d.id)
    if (a !== d) r.push({ a: a as Linha | undefined, d: d as Linha })
    m.delete(d.id)
  }
  for (const a of m.values()) r.push({ a: a as Linha })
  return r
}

// O que quem pediu pode fazer no próprio chamado: dar a nota e, respondendo, tirar da pausa
const soRespondeu = (a: Linha, d: Linha, campos: string[]) => campos.every((c) => ['avaliacao', 'status', 'pausadoEm', 'pausaMs'].includes(c))
  && (!campos.includes('status') || (a.status === 'aguardando' && ['desenvolvimento', 'triagem'].includes(String(d.status))))

function conferirLinha(q: Quem, t: TabelaId, a?: Linha, d?: Linha): string | null {
  const nome = nomeTabela(t)
  if (!a && d) {
    // Pedido de ajuda: aberto pela própria pessoa, para uma equipe liberada a todos
    if (t === 'chamados' && (d as unknown as Chamado).origem === 'interno' && (d as unknown as Chamado).solicitanteId === q.eu.id && !d.responsavelId && podePedirAjuda(q, d.equipeId ?? '')) return null
    if (nivelQ(q, t, 'criar') === 0) return `Você não pode criar em ${nome}.`
    return podeCriar(q, t, d) ? null : d.equipeId && !podeMandarPara(q, d.equipeId, 'criar', t)
      ? `Você não pode mandar para a equipe ${q.b.equipes.find((e) => e.id === d.equipeId)?.nome ?? ''}.`
      : `Você não pode criar em ${nome} para outra pessoa.`
  }
  if (a && !d) return pode(q, t, 'apagar', a) ? null : `Você não pode apagar em ${nome}.`
  if (!a || !d) return null

  let campos = mudados(a, d)
  if (!campos.length) return null
  // Prazo de guarda das conversas é decisão de quem cuida da LGPD, não de quem vende
  if (t === 'contas' && campos.length === 1 && campos[0] === 'guardaDias') return nivelQ(q, 'fornecedores', 'editar') > 0 ? null : 'Só quem cuida da guarda dos dados muda esse prazo.'

  if (t === 'chamados' && campos.includes('avaliacao') && (a as unknown as Chamado).solicitanteId !== q.eu.id) return 'Só quem pediu dá a nota do atendimento.'
  // Quem pediu a ocorrência pode responder (o que tira da pausa) e dar a nota, sem mexer no resto
  if (t === 'chamados' && (a as unknown as Chamado).solicitanteId === q.eu.id && soRespondeu(a, d, campos)) return null

  // Verba: aprovar ou devolver campanha e subir o valor de campanha já aprovada é de quem cuida da verba
  if (t === 'campanhas' && 'orcamentoDiario' in d) {
    const x = a as unknown as Campanha, y = d as unknown as Campanha
    const decide = nivelQ(q, 'verbamkt', 'editar') > 0
    const antesDeAprovar = ['rascunho', 'aprovacao'].includes(x.status)
    const libera = antesDeAprovar && ['pronta', 'ativa'].includes(y.status)
    const sobe = !antesDeAprovar && y.orcamentoDiario > x.orcamentoDiario
    if ((libera || sobe) && !decide) return libera ? 'Só quem aprova a verba libera a campanha.' : 'Só quem aprova a verba aumenta o valor por dia.'
    if (decide && (libera || sobe || (x.status === 'aprovacao' && y.status === 'rascunho'))) {
      campos = campos.filter((c) => !['status', 'aprovadaPor', 'orcamentoDiario'].includes(c))
      if (!campos.length) return null
    }
  }

  const destino = campos.filter((c) => DE_DESTINO.includes(c))
  if (destino.length && TABELAS.find((x) => x.id === t)?.privilegios.includes('atribuir')) {
    if (!podeAtribuir(q, t, a)) return `Você não pode assumir nem passar adiante em ${nome}.`
    if (campos.includes('equipeId') && d.equipeId && !podeMandarPara(q, d.equipeId, 'atribuir', t)) return `Você não pode passar para a equipe ${q.b.equipes.find((e) => e.id === d.equipeId)?.nome ?? ''}.`
    const novo = donoDireto(d)
    if (novo && novo !== donoDireto(a) && novo !== q.eu.id && !pessoasPara(q, t, { ...a, equipeId: d.equipeId }).some((m) => m.id === novo)) return `Você não pode passar para ${q.b.membros.find((m) => m.id === novo)?.nome ?? 'essa pessoa'}.`
    campos = campos.filter((c) => !DE_DESTINO.includes(c) && !(JUNTO_DO_DESTINO[t] ?? []).includes(c))
    if (!campos.length) return null
  }
  if (!pode(q, t, 'editar', a)) return `Você não pode mudar este registro de ${nome}.`
  for (const c of campos) {
    const s = CAMPO_SENSIVEL[t]?.[c]
    if (s && campoDe(q.efetivo, s) < 3) return 'Esse valor é restrito para o seu acesso.'
  }
  return null
}

function conferirMembro(q: Quem, a?: Membro, d?: Membro): string | null {
  if ((a ?? d)!.tipo === 'cliente') return conferirLinha(q, 'membrosclientes', a as unknown as Linha, d as unknown as Linha)
  if (!a || !d) return 'Usuário da LN entra pelo cadastro e nunca é apagado, só bloqueado.'
  const campos = mudados(a, d).filter((c) => c !== 'ultimoAcesso')
  if (!campos.length) return null
  if (campos.includes('admin') && !q.eu.admin) return 'Só um administrador escolhe outro administrador.'
  if (a.id === q.eu.id) return 'Ninguém muda o próprio acesso.'
  if (campos.includes('equipes') || campos.includes('acessos')) {
    const nao = porqueNaoMexe(q, a)
    if (nao) return nao
    const trocadas = [...a.equipes.filter((e) => !d.equipes.includes(e)), ...d.equipes.filter((e) => !a.equipes.includes(e))]
    const presa = q.b.equipes.find((e) => trocadas.includes(e.id) && !podeEntregarEquipe(q, e))
    if (presa) return `Você não pode colocar nem tirar gente da equipe ${presa.nome}.`
    if (passaDoTeto(a.acessos, d.acessos, tetoDeEntrega(q))) return 'Esse acesso individual passa do que você pode entregar.'
  }
  if (campos.includes('status')) {
    if (a.status === 'pendente') { if (nivelQ(q, 'usuarios', 'criar') === 0) return 'Você não pode liberar nem recusar cadastro novo.' }
    else { const nao = porqueNaoMexe(q, a, 'editar'); if (nao) return nao }
  }
  return campos.some((c) => !['admin', 'equipes', 'acessos', 'status'].includes(c)) && !q.eu.admin ? 'Só um administrador muda os dados do usuário.' : null
}

function conferirEquipe(q: Quem, a?: Equipe, d?: Equipe): string | null {
  if (!a && d) return nivelQ(q, 'equipes', 'criar') === 0 ? 'Você não pode criar equipe.' : passaDoTeto(ACESSO_VAZIO, d.acessos, q.efetivo) ? 'A equipe nova não pode ter mais acesso do que você tem.' : null
  if (a && !d) return nivelQ(q, 'equipes', 'apagar') === 0 || (ehProtegida(a) && !q.eu.admin) ? `Você não pode apagar a equipe ${a.nome}.` : null
  if (!a || !d) return null
  if (nivelQ(q, 'equipes', 'editar') === 0) return 'Você não pode mudar o que uma equipe acessa.'
  if (q.eu.admin) return null
  if (ehProtegida(a) || !!a.protegida !== !!d.protegida) return `${a.nome} é uma equipe protegida. Só um administrador mexe.`
  return passaDoTeto(a.acessos, d.acessos, q.efetivo) ? 'Você só libera até o nível que você mesmo tem.' : null
}

function conferirConfig(q: Quem, a: Configuracoes, d: Configuracoes): string | null {
  if (!igual(a.sla, d.sla) || !igual(a.politicas, d.politicas)) if (nivelQ(q, 'configuracoes', 'editar') === 0) return 'Você não pode mudar as regras de segurança nem os prazos.'
  const ag = mudados(a.agentes, d.agentes)
  if (ag.includes('guardaDias') && nivelQ(q, 'fornecedores', 'editar') === 0) return 'Só quem cuida da guarda dos dados muda esse prazo.'
  if (ag.includes('sentinelas') && nivelQ(q, 'sentinelas', 'editar') === 0) return 'Você não liga nem desliga sentinela.'
  if (!igual(a.gestao, d.gestao) && nivelQ(q, 'reunioes', 'editar') < 3) return 'Só quem cuida de todas as reuniões muda essa regra.'
  if (ag.some((c) => !['guardaDias', 'sentinelas'].includes(c)) && nivelQ(q, 'configuracoes', 'editar') === 0) return 'Você não pode mudar as regras dos agentes.'
  const mk = mudados(a.marketing, d.marketing)
  if (mk.some((c) => ['etapas', 'conectado'].includes(c)) && nivelQ(q, 'integracoes', 'editar') === 0) return 'Você não pode mudar as conexões externas.'
  if (mk.includes('encaminharSozinho') && nivelQ(q, 'leadsmkt', 'editar') === 0) return 'Você não pode mudar a regra dos leads.'
  if (mk.some((c) => !['etapas', 'conectado', 'encaminharSozinho'].includes(c)) && nivelQ(q, 'verbamkt', 'editar') === 0) return 'Só quem cuida da verba muda os limites.'
  return null
}

function conferirMensagem(q: Quem, a: Mensagem | undefined, d: Mensagem | undefined, depois: Banco): string | null {
  if (a || !d) return 'Mensagem enviada não muda nem some.'
  const c = q.b.chamados.find((x) => x.id === d.chamadoId) ?? depois.chamados.find((x) => x.id === d.chamadoId)
  if (!c) return 'Esse chamado não existe.'
  if (c.solicitanteId === q.eu.id && d.tipo === 'cliente') return null
  return pode(q, 'chamados', 'editar', c) ? null : 'Você não atende este chamado, então não pode responder.'
}

export function conferir(antes: Banco, depois: Banco, eu: Membro, efeitos: (keyof Banco)[] = []): string | null {
  if (antes === depois) return null
  return (eu.tipo === 'cliente' ? conferirCliente(antes, depois, eu, efeitos) : conferirInterno(antes, depois, eu, efeitos)) ?? conferirConsequencias(antes, depois, eu, efeitos)
}

function conferirInterno(antes: Banco, depois: Banco, eu: Membro, efeitos: (keyof Banco)[]): string | null {
  const q = quemE(antes, eu)
  const automatica = new Set<string>(efeitos)
  for (const chave of Object.keys(depois) as (keyof Banco)[]) {
    if (antes[chave] === depois[chave] || automatica.has(chave) || chave === 'auditoria' || chave === 'versao') continue
    if (chave === 'config') { const n = conferirConfig(q, antes.config, depois.config); if (n) return n; continue }
    for (const { a, d } of diferencas(antes[chave] as { id: string }[], depois[chave] as { id: string }[])) {
      let nao: string | null
      const t = TABELA_DA_LISTA[chave as ListaBanco]
      if (chave === 'membros') nao = conferirMembro(q, a as unknown as Membro, d as unknown as Membro)
      else if (chave === 'equipes') nao = conferirEquipe(q, a as unknown as Equipe, d as unknown as Equipe)
      else if (chave === 'mensagens') nao = conferirMensagem(q, a as unknown as Mensagem, d as unknown as Mensagem, depois)
      else if (chave === 'metas') nao = nivelQ(q, 'metas', 'editar') > 0 ? null : 'Você não pode definir metas.'
      else if (chave === 'exibicoes' || chave === 'paineis') {
        const oque = chave === 'paineis' ? 'painel' : 'exibição'
        const x = (d ?? a) as unknown as Personalizavel
        const acao = !a ? 'criar' : !d ? 'apagar' : 'editar'
        // Mudar quem vê também precisa caber no nível de quem muda
        nao = podePersonalizar(q, acao, x) && (!a || podePersonalizar(q, acao, a as unknown as Personalizavel)) ? null : `Você não pode ${acao} ${oque}${x.sistema ? ' para todos da LN' : x.equipeId ? ' para essa equipe' : ''}.`
      } else if (chave === 'falas') nao = nivelQ(q, 'conversas', 'editar') > 0 ? null : 'Você não atende conversas, então não pode escrever nelas.'
      else if (chave === 'reunioes') nao = conferirReuniao(q, a as unknown as Reuniao, d as unknown as Reuniao)
      else if (chave === 'combinados') nao = conferirCombinado(q, a as unknown as Combinado, d as unknown as Combinado)
      else if (chave === 'desenvolvimento') nao = conferirPlano(q, a as unknown as PlanoPessoa, d as unknown as PlanoPessoa)
      else if (chave === 'coberturas') nao = conferirCobertura(q, a as unknown as Cobertura, d as unknown as Cobertura)
      else if (chave === 'iniciativas') nao = conferirIniciativa(q, a as unknown as Iniciativa, d as unknown as Iniciativa)
      else if (chave === 'caixa') nao = mexeNoCaixa(q, (a ?? d)!.contaId) ? null : 'Você não mexe no caixa desta empresa.'
      else if (t && PARTES.has(chave)) nao = pode(q, t, 'editar', (a ?? d)!) ? null : `Você não pode mudar ${nomeTabela(t)}.`
      else if (t) nao = conferirLinha(q, t, a, d)
      else nao = `Ninguém mexe em ${chave} por aqui.` // consumo, desempenho, contatos e vendas dos clientes: só o sistema
      if (nao) return nao
    }
  }
  return null
}

// ---------------------------------------------------------------------
// Ação com consequência é validada pelo código, seja quem for: colaborador,
// cliente, administrador ou o próprio agente. Nenhum nível de acesso passa por cima.
// ---------------------------------------------------------------------
function conferirConsequencias(antes: Banco, depois: Banco, eu: Membro, efeitos: (keyof Banco)[]): string | null {
  const cada = <T,>(chave: keyof Banco, f: (a: T | undefined, d: T | undefined) => string | null): string | null => {
    if (antes[chave] === depois[chave]) return null
    for (const { a, d } of diferencas(antes[chave] as { id: string }[], depois[chave] as { id: string }[])) { const nao = f(a as unknown as T, d as unknown as T); if (nao) return nao }
    return null
  }
  const agenteDe = (b: Banco, id: string) => b.agentes.find((x) => x.id === id)

  return cada<VersaoAgente>('versoes', (a, d) => {
    if (!d) return a!.situacao === 'rascunho' ? null : 'Versão que já foi ao ar não é apagada.'
    if (!igual(a?.rodada, d.rodada)) return 'O resultado dos testes é escrito pelo sistema.'
    if (a && a.situacao !== 'rascunho' && !igual(configDe(a), configDe(d))) return 'Versão que já foi ao ar não muda. Crie outra.'
    if (d.situacao !== 'publicada' || a?.situacao === 'publicada') return null
    if (!a) return ehVolta(antes, d) ? (d.motivo.replace(/^Volta para a v\d+:/, '').trim() ? null : 'Escreva o motivo para voltar.') : 'Versão nova começa como rascunho.'
    const ag = agenteDe(antes, d.agenteId)
    return ag ? porqueNaoPublica(antes, ag, { ...d, situacao: a.situacao }) : null
  })
  ?? cada<Agente>('agentes', (a, d) => {
    if (!d) return 'Agente não é apagado, só pausado.'
    if (!(d.limiteGasto > 0)) return 'Todo agente precisa de um limite de gasto.'
    if (!a) return d.status === 'rascunho' ? null : 'Agente novo começa como rascunho.'
    if (d.status === 'ativo' && ['rascunho', 'teste'].includes(a.status) && !depois.implantacoes.some((i) => i.agenteId === d.id && i.etapa === 'publicado')) return 'O agente só entra no ar quando a implantação termina.'
    if (d.versao !== a.versao && !depois.versoes.some((v) => v.agenteId === d.id && v.situacao === 'publicada' && v.numero === d.versao)) return 'A versão no ar só muda publicando.'
    return null
  })
  ?? cada<Implantacao>('implantacoes', (a, d) => {
    if (!d) return 'Implantação não é apagada.'
    const decidiu = ['aprovada', 'ajustes'].includes(d.homologacao?.situacao ?? '') && !igual(a?.homologacao, d.homologacao)
    if (decidiu && eu.tipo !== 'cliente') return 'Só o cliente aprova o agente, pelo portal dele.'
    return a && d.etapa === 'publicado' && a.etapa !== 'publicado' ? porqueNaoVaiAoAr(antes, a) : null
  })
  ?? cada<Incidente>('incidentes', (a, d) => {
    if (!d) return 'Incidente não é apagado.'
    if (a?.aviso && !igual(a.aviso, d.aviso)) return 'O aviso que o cliente já leu não muda.'
    if (a?.resolvido && !igual(a, d)) return 'Incidente resolvido não muda. Se voltou, registre outro.'
    return d.resolvido && !d.correcao?.trim() ? 'Escreva o que foi corrigido antes de resolver.' : null
  })
  ?? cada<Agendamento>('agendamentos', (a, d) => {
    if (!d) return 'Horário não é apagado, só cancelado.'
    const ag = depois.agendas.find((x) => x.contaId === d.contaId)
    if (!ag) return 'Essa empresa não tem agenda.'
    const agora = agoraEm(ag.fuso)
    if (!ocupa(d, agora) || (a && ocupa(a, agora) && a.inicio === d.inicio && a.fim === d.fim && a.profissionalId === d.profissionalId)) return null
    return porqueNaoMarca(ag, depois.agendamentos, d, agora, d.origem === 'pessoa' || !efeitos.includes('agendamentos'))
  })
  ?? cada<Conversa>('conversas', (a, d) => {
    if (!d) return 'Conversa não é apagada na mão. Ela sai sozinha no prazo de guarda.'
    if (a && a.pediuParar && !d.pediuParar) return 'Só a própria pessoa volta a aceitar mensagem.'
    return a && d.situacao === 'pessoa' && d.assumidaPor !== a.assumidaPor && d.assumidaPor !== eu.id ? 'Cada um assume a conversa para si.' : null
  })
  ?? cada<Fala>('falas', (a, d) => {
    if (a || !d) return 'Mensagem enviada não muda nem some.'
    if (efeitos.includes('falas')) return null
    if (d.de === 'sistema') return null
    if (!['pessoa', 'nota'].includes(d.de) || d.autor !== eu.nome) return 'Ninguém escreve em nome de outra pessoa.'
    const c = antes.conversas.find((x) => x.id === d.conversaId)
    if (!c || d.de === 'nota') return null
    if (depois.conversas.find((x) => x.id === c.id)?.assumidaPor !== eu.id) return 'Assuma a conversa antes de responder.'
    return porqueNaoEnvia(c, d.modeloMsgId ? antes.modelosmsg.find((m) => m.id === d.modeloMsgId) : undefined)
  })
  ?? cada<LancamentoCaixa>('caixa', (a, d) => {
    if (!d) return 'Lançamento não some: ele é marcado como apagado.'
    if (!a) return efeitos.includes('caixa') ? null : 'Use Lançar, no Caixa, ou conte ao agente.'
    return d.centavos > 0 && Number.isInteger(d.centavos) && a.contaId === d.contaId && a.numero === d.numero ? null : 'Confira o valor.'
  })
  ?? cada<EventoFila>('eventos', (a, d) => (a && d ? (mudados(a, d).every((c) => ['situacao', 'tentativas', 'proximaEm', 'resolvidoPor', 'erro'].includes(c)) ? null : 'O que falhou não é reescrito, só tentado de novo ou descartado.') : efeitos.includes('eventos') ? null : 'A lista de erros é escrita pelo sistema.'))
  ?? cada<ModeloAgente>('modelosagente', (a, d) => (!d ? 'Modelo não é apagado: já pode ter sido vendido.' : a?.situacao === 'planejado' && d.situacao === 'construindo' && !d.interno && interessados(antes, d.id).length < META_INTERESSADOS ? `Antes de construir, confirme com ${META_INTERESSADOS} empresas que pagariam. Hoje são ${interessados(antes, d.id).length}.` : null))
}

// O que o cliente pode gravar em cada tabela, já dentro da própria conta
function linhaDoPortal(chave: keyof Banco, eu: Membro, a: Linha | undefined, d: Linha): string | null {
  const campos = a ? mudados(a, d) : []
  if (chave === 'chamados') {
    if (!a) return d.origem === 'externo' && d.status === 'triagem' && !d.responsavelId && d.equipeId === EQUIPE_N1 ? null : 'Chamado novo vai para a fila do atendimento.'
    if (campos.includes('avaliacao') && a.solicitanteId !== eu.id) return 'Só quem pediu dá a nota do atendimento.'
    return soRespondeu(a, d, campos) ? null : 'Quem muda o chamado é o atendimento.'
  }
  if (chave === 'mensagens') return !a && d.tipo === 'cliente' ? null : 'Isso é escrito pela LN.'
  if (chave === 'membros') {
    if (!a) return 'A pessoa entra na empresa com o código de convite.'
    if (a.id === eu.id && campos.some((c) => ['papel', 'status'].includes(c))) return 'Ninguém muda o próprio acesso.'
    return campos.every((c) => ['papel', 'status', 'nome', 'telefone'].includes(c)) ? null : 'Isso é mudado pela LN.'
  }
  if (chave === 'contratos') return !a && d.tipo === 'anexo' && d.status === 'enviado' ? null : 'Isso é mudado pela LN.'
  if (chave === 'agentes') {
    if (!a) return d.status === 'rascunho' ? null : 'Isso é mudado pela LN.'
    if (!campos.every((c) => ['status', 'pausadoPor'].includes(c))) return 'Isso é mudado pela LN.'
    if (a.status === 'ativo' && d.status === 'pausado') return d.pausadoPor === 'cliente' ? null : 'Isso é mudado pela LN.'
    return a.status === 'pausado' && d.status === 'ativo' && a.pausadoPor === 'cliente' ? null : 'Quem pausou foi a LN. Abra um chamado.'
  }
  if (chave === 'implantacoes') {
    const h = (d as unknown as Implantacao).homologacao
    return a && a.etapa === 'homologar' && campos.length === 1 && campos[0] === 'homologacao' && h?.por === eu.nome && ['aprovada', 'ajustes'].includes(h.situacao) ? null : 'Quem cuida da implantação é a LN.'
  }
  if (chave === 'conversas') return a && campos.every((c) => ['situacao', 'assumidaPor', 'ultimaEm'].includes(c)) ? null : 'Isso é escrito pelo sistema.'
  if (chave === 'agendas') return a && !campos.some((c) => ['contaId', 'agenteId', 'foraDoAr'].includes(c)) ? null : 'Isso é mudado pela LN.'
  if (chave === 'lgpd') return !a && d.status === 'aberta' && !d.responsavelId ? null : 'Quem responde o pedido é a LN.'
  return null
}

// Portal do cliente: só a própria conta, e só o que o perfil da pessoa deixa
const ACAO_DO_PORTAL: Partial<Record<keyof Banco, AcaoPortal>> = {
  contatos: 'editar_crm', vendas: 'editar_crm', chamados: 'abrir_chamado', mensagens: 'abrir_chamado', contratos: 'contratar', agentes: 'contratar', membros: 'gerir_membros',
  conversas: 'atender_conversas', falas: 'atender_conversas', prontas: 'atender_conversas', agendamentos: 'usar_agenda', esperas: 'usar_agenda', agendas: 'configurar_agenda', implantacoes: 'homologar', lgpd: 'privacidade', caixa: 'ver_caixa',
}

function conferirCliente(antes: Banco, depois: Banco, eu: Membro, efeitos: (keyof Banco)[]): string | null {
  for (const chave of Object.keys(depois) as (keyof Banco)[]) {
    if (antes[chave] === depois[chave] || chave === 'auditoria') continue
    if (!Array.isArray(depois[chave])) return 'As regras são da LN.'
    // O que o sistema grava sozinho também fica preso à conta de quem agiu
    if (efeitos.includes(chave)) {
      if (diferencas(antes[chave] as { id: string }[], depois[chave] as { id: string }[]).some(({ a, d }) => (d ?? a)!.contaId !== eu.contaId || (a && a.contaId !== eu.contaId))) return 'Isso é de outra empresa.'
      continue
    }
    for (const { a, d } of diferencas(antes[chave] as { id: string }[], depois[chave] as { id: string }[])) {
      const acao = chave === 'agentes' && a ? 'pausar_agente' : ACAO_DO_PORTAL[chave]
      if (!acao || !podePortal(eu.papel, acao)) return 'O seu perfil não permite isso. Fale com o administrador da sua empresa.'
      const conta = (x?: Linha) => (chave === 'mensagens' ? antes.chamados.find((c) => c.id === x?.chamadoId)?.contaId : x?.contaId)
      if ((a && conta(a) !== eu.contaId) || (d && conta(d) !== eu.contaId)) return 'Isso é de outra empresa.'
      if (!d) return 'Aqui nada é apagado.'
      const nao = linhaDoPortal(chave, eu, a, d)
      if (nao) return nao
    }
  }
  return null
}
