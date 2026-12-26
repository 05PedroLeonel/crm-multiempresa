// O que sai do servidor para cada pessoa. O navegador só recebe o que ela pode ver: esconder na tela não basta.
//  • Cliente: só a própria empresa (visivel.ts) e só o que o perfil dele abre.
//  • Equipe: o que o nível de "Ler" alcança, com os campos sensíveis já apagados ou mascarados.
// De registros que ela não abre, mas que aparecem citados em outros (o nome do cliente num chamado), vai só o nome.
import type { Agente, Banco, Conta, Membro } from '../types'
import { campoDe, mascarar, type CampoId, type TabelaId } from './acessos'
import { podePortal, type AcaoPortal } from './permissoes'
import { nivelQ, pode, porqueAcompanha, quemE, veCaixa, vePersonalizado, type Registro } from './regras'
import { EMPRESA_PRINCIPAL } from '../data/base'
import { semAnotacoes, veCombinado, vePlano, veReuniao } from './gestao'
import { PUBLICAS, SO_DA_LN, visivelPara } from './visivel'

// Registros mascarados guardados por objeto: sem isto cada envio pareceria mudança
const guardados = new WeakMap<object, Map<string, object>>()
function refazer<T extends object>(r: T, jeito: string, f: (r: T) => T): T {
  let m = guardados.get(r)
  if (!m) guardados.set(r, (m = new Map()))
  let n = m.get(jeito) as T | undefined
  if (!n) m.set(jeito, (n = f(r)))
  return n
}

const DO_PORTAL: Partial<Record<keyof Banco, AcaoPortal>> = { contratos: 'ver_contratos', faturas: 'ver_contratos', consumo: 'ver_consumo', auditoria: 'ver_auditoria', lgpd: 'privacidade', contatos: 'usar_crm', vendas: 'usar_crm', conversas: 'ver_conversas', falas: 'ver_conversas', agendas: 'ver_agenda', agendamentos: 'ver_agenda', esperas: 'ver_agenda', caixa: 'ver_caixa' }

function recortarCliente(b: Banco, u: Membro): Banco {
  const v = visivelPara(b, u) as Banco & Record<string, unknown>
  for (const [t, acao] of Object.entries(DO_PORTAL)) if (!podePortal(u.papel, acao)) (v as Record<string, unknown>)[t] = []
  // Dos colegas da LN citados nas mensagens vai só o nome, que já está na mensagem
  const vazou = (Object.keys(v) as (keyof Banco)[]).find((t) => Array.isArray(v[t]) && !(t in SO_DA_LN) && !PUBLICAS.includes(t) && t !== 'mensagens'
    && (v[t] as unknown as { id: string; contaId?: string }[]).some((x) => (t === 'contas' ? x.id : x.contaId) !== u.contaId))
  if (vazou) throw new Error(`Recorte errado em ${vazou}`) // prefere não responder a mostrar dado de outra empresa
  return v
}

// Listas que crescem todo dia: vai o que é recente. O resto continua no banco, e a cópia de segurança leva tudo.
const curtas = new WeakMap<object, unknown[]>()
const recentes = <T,>(l: T[], n: number): T[] => { if (l.length <= n) return l; let c = curtas.get(l); if (!c) curtas.set(l, (c = l.slice(0, n))); return c as T[] }

export function recortar(todo: Banco, u: Membro): Banco {
  if (u.tipo === 'cliente') return recortarCliente(todo, u)
  const b: Banco = { ...todo, auditoria: recentes(todo.auditoria, 1500), execucoes: recentes(todo.execucoes, 1500) }
  const q = quemE(b, u)
  // Conversa a dois é só dos dois. Vale até para o administrador, e as anotações são só de quem conduz
  const gestao = {
    reunioes: b.reunioes.filter((r) => veReuniao(q, r)).map((r) => (r.donoId === u.id || !r.anotacoes ? r : refazer(r, 'semAnotacoes', (x) => semAnotacoes(x, u.id)))),
    combinados: b.combinados.filter((c) => veCombinado(q, c)), desenvolvimento: b.desenvolvimento.filter((p) => vePlano(q, p)),
    coberturas: nivelQ(q, 'pessoas', 'ler') > 0 ? b.coberturas : [], iniciativas: nivelQ(q, 'iniciativas', 'ler') > 0 ? b.iniciativas : [], rondas: nivelQ(q, 'sentinelas', 'ler') === 3 ? b.rondas : [],
  }
  if (u.admin) return { ...b, ...gestao }
  const ve = (t: TabelaId) => nivelQ(q, t, 'ler')
  const campo = (c: CampoId) => campoDe(q.efetivo, c)
  const lista = <T extends object>(t: TabelaId, l: T[]) => (ve(t) === 3 ? l : ve(t) === 0 ? [] : l.filter((r) => pode(q, t, 'ler', r as Registro)))
  const semValor = <T extends object>(l: T[], c: CampoId, ...campos: (keyof T)[]) => (campo(c) >= 2 ? l : l.map((r) => refazer(r, `0${String(campos)}`, (x) => ({ ...x, ...Object.fromEntries(campos.map((k) => [k, 0])) }))))
  const semTexto = <T extends object>(l: T[], c: CampoId, ...campos: (keyof T)[]) => {
    const n = campo(c)
    return n >= 2 ? l : l.map((r) => refazer(r, `${n}${String(campos)}`, (x) => ({ ...x, ...Object.fromEntries(campos.filter((k) => x[k]).map((k) => [k, n ? mascarar(String(x[k])) : ''])) })))
  }

  const chamados = b.chamados.filter((c) => porqueAcompanha(q, c)), meus = new Set(chamados.map((c) => c.id)), citados = new Set(chamados.map((c) => c.solicitanteId))
  const veAgente = (a: Agente) => ve('agentes') === 3 || (ve('agentes') > 0 && pode(q, 'agentes', 'ler', a))
  const contaAberta = (c: Conta) => ve('contas') === 3 || (ve('contas') > 0 && pode(q, 'contas', 'ler', c))
  const deAgente = <T extends { contaId: string }>(l: T[]) => lista('agentes', l)
  // Conversa com o agente que cuida do caixa da casa: só o Financeiro e quem conversou
  const doCaixa = new Set(b.versoes.filter((v) => v.contaId === EMPRESA_PRINCIPAL && v.ferramentas.includes('lancar_financeiro')).map((v) => v.agenteId))
  const conversas = b.conversas.filter((c) => c.quemId === u.id || (ve('conversas') > 0 && pode(q, 'conversas', 'ler', c) && (!doCaixa.has(c.agenteId) || veCaixa(q, c.contaId)))), minhas = new Set(conversas.map((c) => c.id))
  const campanhas = lista('campanhas', b.campanhas), cps = new Set(campanhas.map((c) => c.id))
  const conjuntos = b.conjuntos.filter((x) => cps.has(x.campanhaId)), cjs = new Set(conjuntos.map((x) => x.id))
  const anuncios = b.anuncios.filter((x) => cjs.has(x.conjuntoId)), ans = new Set(anuncios.map((x) => x.id))
  const veUso = ve('consumo') > 0 || ve('agentes') > 0

  return {
    ...b, ...gestao,
    contas: semValor(b.contas.map((c) => (contaAberta(c) ? c : refazer(c, 'nome', () => ({ id: c.id, nome: c.nome, tipo: c.tipo, status: c.status, desconto: 0, criadaEm: c.criadaEm, donoId: c.donoId, codigoConvite: '', segmento: c.segmento })))), 'contas.desconto', 'desconto'),
    membros: b.membros.flatMap((m) => {
      if (m.id === u.id) return [m]
      if (m.tipo === 'interno') {
        if (m.status !== 'ativo' && ve('usuarios') === 0) return m.status === 'pendente' ? [] : [refazer(m, 'colega', () => ({ ...m, email: '', telefone: undefined, acessos: { apps: [], tabelas: {}, campos: {} } }))]
        return ve('usuarios') > 0 ? semTexto([m], 'usuarios.email', 'email') : [refazer(m, 'colega', () => ({ ...m, email: '', telefone: undefined, areaPedida: undefined, ultimoAcesso: undefined, acessos: { apps: [], tabelas: {}, campos: {} } }))]
      }
      if (ve('membrosclientes') > 0 && pode(q, 'membrosclientes', 'ler', m)) return semTexto([m], 'membrosclientes.email', 'email', 'telefone')
      return citados.has(m.id) ? [refazer(m, 'nome', () => ({ id: m.id, contaId: m.contaId, tipo: m.tipo, nome: m.nome, email: '', papel: m.papel, status: m.status, equipes: [], acessos: m.acessos, criadoEm: m.criadoEm }))] : []
    }),
    oportunidades: semValor(lista('oportunidades', b.oportunidades), 'oportunidades.valor', 'valorMensal'),
    propostas: lista('propostas', b.propostas), atividades: lista('atividades', b.atividades), metas: ve('metas') ? b.metas : [],
    contratos: semValor(lista('contratos', b.contratos), 'contratos.valor', 'valorMensal', 'desconto', 'implantacao'),
    faturas: semValor(lista('faturas', b.faturas), 'faturas.valor', 'valor').map((f) => (campo('faturas.valor') >= 2 ? f : refazer(f, 'itens', (x) => ({ ...x, itens: [] })))),
    custos: ve('custos') ? b.custos : [], lgpd: lista('lgpd', b.lgpd), fornecedores: ve('fornecedores') ? b.fornecedores : [],
    chamados, mensagens: b.mensagens.filter((m) => meus.has(m.chamadoId)), problemas: ve('problemas') ? b.problemas.filter((p) => pode(q, 'problemas', 'ler', p)) : [],
    artigos: lista('artigos', b.artigos), auditoria: ve('auditoria') ? b.auditoria : [],
    contatos: ve('dadosclientes') === 3 ? semTexto(b.contatos, 'dadosclientes.telefone', 'telefone') : [], vendas: ve('dadosclientes') === 3 ? b.vendas : [],
    agentes: semTexto(b.agentes.map((a) => (veAgente(a) ? a : refazer(a, 'nome', () => ({ id: a.id, contaId: a.contaId, contratoId: a.contratoId, planoId: a.planoId, nome: a.nome, canal: a.canal, status: a.status, chave: '', versao: a.versao, modelo: a.modelo, modeloId: a.modeloId, externo: a.externo, limiteGasto: 0 })))), 'agentes.chave', 'chave'),
    versoes: deAgente(b.versoes), testes: deAgente(b.testes),
    modelosagente: ve('modelos') ? b.modelosagente : b.modelosagente.map((m) => refazer(m, 'nome', () => ({ ...m, instrucoes: '', testes: [] }))),
    consumo: veUso ? b.consumo : [], implantacoes: lista('implantacoes', b.implantacoes), incidentes: lista('incidentes', b.incidentes),
    execucoes: semValor(lista('execucoes', b.execucoes), 'consumo.custo', 'custo'), eventos: lista('execucoes', b.eventos),
    conversas: semTexto(conversas, 'dadosclientes.telefone', 'telefone'), falas: b.falas.filter((f) => minhas.has(f.conversaId)),
    prontas: lista('conversas', b.prontas), modelosmsg: lista('conversas', b.modelosmsg), avaliacoes: lista('avaliacoes', b.avaliacoes),
    agendas: lista('agendas', b.agendas), agendamentos: semTexto(lista('agendas', b.agendamentos), 'dadosclientes.telefone', 'telefone'), esperas: semTexto(lista('agendas', b.esperas), 'dadosclientes.telefone', 'telefone'),
    caixa: b.caixa.filter((x) => veCaixa(q, x.contaId)), achados: ve('iniciativas') ? b.achados.filter((x) => x.contaId === EMPRESA_PRINCIPAL || ve('agentes') === 3) : lista('agentes', b.achados),
    campanhas, conjuntos, anuncios, projetos: ve('campanhas') || ve('leadsmkt') ? b.projetos : [], publicos: ve('campanhas') ? b.publicos : [],
    desempenho: semValor(b.desempenho.filter((x) => ans.has(x.anuncioId)), 'campanhas.gasto', 'gasto'), criativos: lista('criativos', b.criativos),
    leadsmkt: semTexto(lista('leadsmkt', b.leadsmkt), 'leadsmkt.contato', 'telefone', 'email'),
    exibicoes: b.exibicoes.filter((x) => vePersonalizado(q, x)), paineis: b.paineis.filter((x) => vePersonalizado(q, x)),
  }
}
