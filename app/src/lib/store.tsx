import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Banco, Membro, TipoConta } from '../types'
import { bancoInicial, EMPRESA_PRINCIPAL, VERSAO_BANCO, gerarCodigoConvite, dia } from '../data/seed'
import {
  ACESSO_TOTAL, ACESSO_VAZIO, APPS, campoDe, nivelDe, somar,
  type AcessoCampo, type Acessos, type AppId, type CampoId, type Nivel, type Origem, type Privilegio, type TabelaId,
} from './acessos'

// Na maquete os dados ficam só no navegador (localStorage).
// No sistema real: Supabase (banco + login), com as mesmas regras aplicadas no banco.
const CHAVE_BANCO = 'crm-ln-banco'
const CHAVE_SESSAO = 'crm-ln-sessao'

function ler<T>(chave: string): T | null {
  try {
    const bruto = localStorage.getItem(chave)
    return bruto ? (JSON.parse(bruto) as T) : null
  } catch {
    return null
  }
}

function gravar(chave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(chave)
    else localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    /* sem armazenamento: segue só na memória */
  }
}

export function novoId(prefixo: string) {
  return `${prefixo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function irParaInicio() {
  try {
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } catch {
    /* ignora */
  }
}

const normalizar = (email: string) => email.trim().toLowerCase()

export type ResultadoEntrada = { ok: true } | { ok: false; motivo: string }

export interface DadosCadastroInterno { nome: string; email: string; cargo: string; area: string }
export interface DadosCadastroCliente { nome: string; email: string; telefone: string; empresa: string; tipo: Extract<TipoConta, 'cliente' | 'direto'>; interesse: string }
export interface DadosConvite { nome: string; email: string; codigo: string }

interface Contexto {
  banco: Banco
  usuario: Membro | null
  // "Ver como o cliente": a pessoa da LN abre o portal de uma conta só para olhar
  espiando: string | null
  usuarioReal: Membro | null
  verComo: (contaId: string) => void
  pararDeVer: () => void
  visivel: Banco
  entrar: (email: string) => ResultadoEntrada
  entrarComo: (id: string) => void
  sair: () => void
  cadastrarInterno: (d: DadosCadastroInterno) => ResultadoEntrada
  cadastrarCliente: (d: DadosCadastroCliente) => ResultadoEntrada
  entrarComConvite: (d: DadosConvite) => ResultadoEntrada
  alterar: (mudanca: (b: Banco) => Banco, acao: string, detalhe: string, contaId?: string, categoria?: 'acesso' | 'dados') => void
  reiniciar: () => void
}

// Tabelas internas: o portal do cliente nem recebe
const SO_DA_LN = { atividades: [], propostas: [], metas: [], custos: [], implantacoes: [], incidentes: [], lgpd: [], projetos: [], campanhas: [], conjuntos: [], anuncios: [], desempenho: [], publicos: [], criativos: [], leadsmkt: [], exibicoes: [], paineis: [] } satisfies Partial<Banco>

const Ctx = createContext<Contexto | null>(null)

function auditar(b: Banco, quem: string, contaId: string, acao: string, detalhe: string, categoria: 'acesso' | 'dados' = 'dados'): Banco {
  return { ...b, auditoria: [{ id: novoId('au'), quando: new Date().toISOString(), quem, contaId, acao, detalhe, categoria }, ...b.auditoria] }
}

export function ProvedorDados({ children }: { children: ReactNode }) {
  const [banco, setBanco] = useState<Banco>(() => {
    const salvo = ler<Banco>(CHAVE_BANCO)
    return salvo && salvo.versao === VERSAO_BANCO ? salvo : bancoInicial()
  })
  const [usuarioId, setUsuarioId] = useState<string | null>(() => ler<string>(CHAVE_SESSAO))
  const [espiando, setEspiando] = useState<string | null>(null)

  useEffect(() => gravar(CHAVE_BANCO, banco), [banco])
  useEffect(() => gravar(CHAVE_SESSAO, usuarioId), [usuarioId])

  const usuarioReal = banco.membros.find((m) => m.id === usuarioId && m.status === 'ativo') ?? null
  const usuario: Membro | null =
    espiando && usuarioReal?.tipo === 'interno'
      ? { ...usuarioReal, tipo: 'cliente', contaId: espiando, papel: 'admin_cliente', equipes: [], admin: false }
      : usuarioReal

  const visivel = useMemo<Banco>(() => {
    if (!usuario) return { ...banco, contas: [], membros: [], oportunidades: [], contratos: [], agentes: [], consumo: [], chamados: [], faturas: [], contatos: [], vendas: [], auditoria: [] }
    if (usuario.tipo === 'interno') return banco
    // Cliente: só enxerga a própria conta. Não existe "as outras" pra ele.
    const c = usuario.contaId
    return {
      ...banco,
      equipes: [],
      contas: banco.contas.filter((x) => x.id === c),
      membros: banco.membros.filter((x) => x.contaId === c),
      oportunidades: [],
      contratos: banco.contratos.filter((x) => x.contaId === c),
      agentes: banco.agentes.filter((x) => x.contaId === c),
      consumo: banco.consumo.filter((x) => x.contaId === c),
      chamados: banco.chamados.filter((x) => x.contaId === c),
      faturas: banco.faturas.filter((x) => x.contaId === c),
      contatos: banco.contatos.filter((x) => x.contaId === c),
      vendas: banco.vendas.filter((x) => x.contaId === c),
      auditoria: banco.auditoria.filter((x) => x.contaId === c),
      ...SO_DA_LN,
    }
  }, [banco, usuario])

  function registrarAcesso(m: Membro) {
    setBanco((b) => auditar({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, ultimoAcesso: new Date().toISOString() } : x)) }, m.nome, m.contaId, 'Entrou no sistema', m.email, 'acesso'))
    setUsuarioId(m.id)
    irParaInicio()
  }

  const valor: Contexto = {
    banco,
    usuario,
    visivel,
    espiando,
    usuarioReal,
    verComo: (contaId) => {
      if (!usuarioReal || usuarioReal.tipo !== 'interno') return
      const conta = banco.contas.find((c) => c.id === contaId)
      setBanco((b) => auditar(b, usuarioReal.nome, contaId, 'Abriu o portal como o cliente', `${conta?.nome ?? contaId} · somente leitura`, 'acesso'))
      setEspiando(contaId)
      irParaInicio()
    },
    pararDeVer: () => {
      setEspiando(null)
      irParaInicio()
    },
    entrar: (email) => {
      const m = banco.membros.find((x) => normalizar(x.email) === normalizar(email))
      if (!m) return { ok: false, motivo: 'Não encontramos esse e-mail. Se é seu primeiro acesso, crie seu cadastro.' }
      if (m.status === 'pendente') return { ok: false, motivo: m.tipo === 'interno' ? 'Seu cadastro está esperando a liberação de um administrador da LN.' : 'Seu acesso está esperando a aprovação do administrador da sua empresa.' }
      if (m.status === 'bloqueado') return { ok: false, motivo: 'Este acesso está bloqueado. Fale com o administrador.' }
      registrarAcesso(m)
      return { ok: true }
    },
    entrarComo: (id) => {
      const m = banco.membros.find((x) => x.id === id && x.status === 'ativo')
      if (m) registrarAcesso(m)
    },
    sair: () => {
      setEspiando(null)
      setUsuarioId(null)
      irParaInicio()
    },
    reiniciar: () => {
      setBanco(bancoInicial())
      setUsuarioId(null)
    },
    cadastrarInterno: (d) => {
      if (banco.membros.some((x) => normalizar(x.email) === normalizar(d.email))) return { ok: false, motivo: 'Já existe um cadastro com esse e-mail. Use "Entrar".' }
      const m: Membro = { id: novoId('u'), contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome: d.nome.trim(), email: normalizar(d.email), cargo: d.cargo.trim(), areaPedida: d.area, status: 'pendente', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString() }
      setBanco((b) => auditar({ ...b, membros: [...b.membros, m] }, m.nome, EMPRESA_PRINCIPAL, 'Pediu acesso como colaborador', `${m.email} · área: ${d.area}`, 'acesso'))
      return { ok: true }
    },
    cadastrarCliente: (d) => {
      if (banco.membros.some((x) => normalizar(x.email) === normalizar(d.email))) return { ok: false, motivo: 'Já existe um cadastro com esse e-mail. Use "Entrar".' }
      const contaId = novoId('conta')
      const nomeConta = d.tipo === 'direto' ? d.nome.trim() : d.empresa.trim()
      const m: Membro = { id: novoId('m'), contaId, tipo: 'cliente', nome: d.nome.trim(), email: normalizar(d.email), telefone: d.telefone, papel: 'admin_cliente', status: 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString(), ultimoAcesso: new Date().toISOString() }
      setBanco((b) => {
        const nb: Banco = {
          ...b,
          contas: [...b.contas, { id: contaId, nome: nomeConta, tipo: d.tipo, status: 'negociacao', desconto: 0, criadaEm: dia(0), codigoConvite: gerarCodigoConvite(nomeConta) }],
          membros: [...b.membros, m],
          contratos: [...b.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }],
          // Todo cadastro de cliente vira um lead no Hub de Vendas da LN
          oportunidades: [{ id: novoId('op'), titulo: d.interesse || 'Novo cadastro pelo portal', contaId, empresa: nomeConta, contato: m.nome, email: m.email, etapa: 'lead', valorMensal: 0, origem: 'cadastro', equipeId: 'eq-comercial', criadaEm: dia(0) }, ...b.oportunidades],
        }
        return auditar(nb, m.nome, contaId, 'Criou a conta pelo portal', `${nomeConta} (${d.tipo === 'direto' ? 'pessoa' : 'empresa'})`, 'acesso')
      })
      setUsuarioId(m.id)
      irParaInicio()
      return { ok: true }
    },
    entrarComConvite: (d) => {
      const conta = banco.contas.find((c) => c.codigoConvite && c.codigoConvite.toUpperCase() === d.codigo.trim().toUpperCase())
      if (!conta) return { ok: false, motivo: 'Código de convite não encontrado. Confira com quem te convidou.' }
      if (banco.membros.some((x) => normalizar(x.email) === normalizar(d.email))) return { ok: false, motivo: 'Já existe um cadastro com esse e-mail. Use "Entrar".' }
      const m: Membro = { id: novoId('m'), contaId: conta.id, tipo: 'cliente', nome: d.nome.trim(), email: normalizar(d.email), papel: 'operador', status: 'pendente', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString() }
      setBanco((b) => auditar({ ...b, membros: [...b.membros, m] }, m.nome, conta.id, 'Pediu para entrar na empresa', `${m.email} com código de convite`, 'acesso'))
      return { ok: true }
    },
    alterar: (mudanca, acao, detalhe, contaId, categoria = 'dados') => {
      if (espiando) return // modo "ver como o cliente" é só leitura
      setBanco((atual) => auditar(mudanca(atual), usuario ? usuario.nome : 'Sistema', contaId ?? usuario?.contaId ?? EMPRESA_PRINCIPAL, acao, detalhe, categoria))
    },
  }

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useDados() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do ProvedorDados')
  return c
}

// ---------------- Acesso efetivo ----------------
export interface Fonte {
  origem: Origem
  acessos: Acessos
}

export function fontesDe(banco: Banco, m: Membro): Fonte[] {
  if (m.admin) return [{ origem: { tipo: 'admin', nome: 'Administrador' }, acessos: ACESSO_TOTAL }]
  const deEquipes = m.equipes
    .map((id) => banco.equipes.find((e) => e.id === id))
    .filter((e): e is NonNullable<typeof e> => !!e)
    .map((e) => ({ origem: { tipo: 'equipe' as const, nome: e.nome }, acessos: e.acessos }))
  return [...deEquipes, { origem: { tipo: 'individual', nome: 'Acesso individual' }, acessos: m.acessos }]
}

export function efetivoDe(banco: Banco, m: Membro): Acessos {
  return somar(...fontesDe(banco, m).map((f) => f.acessos))
}

// Dono de um registro: o campo dono/responsável dele, ou o dono da conta.
type ComDono = { donoId?: string; responsavelId?: string; contaId?: string; equipeId?: string; id: string }

export function useAcesso() {
  const { banco, usuario } = useDados()
  return useMemo(() => {
    const interno = usuario?.tipo === 'interno'
    const fontes = usuario && interno ? fontesDe(banco, usuario) : []
    const efetivo = usuario && interno ? efetivoDe(banco, usuario) : ACESSO_VAZIO
    const colegas = new Set<string>()
    if (usuario) {
      colegas.add(usuario.id)
      for (const m of banco.membros) if (m.equipes.some((e) => usuario.equipes.includes(e))) colegas.add(m.id)
    }
    const donoDe = (r: ComDono, tabela?: TabelaId) => {
      if (tabela === 'contas') return (r as { donoId?: string }).donoId
      return r.responsavelId ?? r.donoId ?? banco.contas.find((c) => c.id === r.contaId)?.donoId
    }
    const alcanca = (nivel: Nivel, r: ComDono, tabela?: TabelaId) => {
      if (nivel === 3) return true
      if (nivel === 0 || !usuario) return false
      const dono = donoDe(r, tabela)
      if (nivel === 1) return dono === usuario.id
      return (dono !== undefined && colegas.has(dono)) || (!!r.equipeId && usuario.equipes.includes(r.equipeId))
    }
    return {
      usuario,
      interno,
      admin: !!usuario?.admin,
      efetivo,
      fontes,
      temApp: (app: AppId) => efetivo.apps.includes(app),
      nivel: (t: TabelaId, p: Privilegio): Nivel => nivelDe(efetivo, t, p),
      pode: (t: TabelaId, p: Privilegio, registro?: ComDono) => {
        const n = nivelDe(efetivo, t, p)
        return registro ? alcanca(n, registro, t) : n > 0
      },
      campo: (c: CampoId): AcessoCampo => campoDe(efetivo, c),
      filtrar: <T extends ComDono>(t: TabelaId, lista: T[], p: Privilegio = 'ler') => lista.filter((r) => alcanca(nivelDe(efetivo, t, p), r, t)),
      appsDisponiveis: () => APPS.filter((a) => efetivo.apps.includes(a.id) && a.areas.some((ar) => nivelDe(efetivo, ar.tabela, 'ler') > 0)),
      areasDe: (app: AppId) => APPS.find((a) => a.id === app)!.areas.filter((ar) => nivelDe(efetivo, ar.tabela, 'ler') > 0),
    }
  }, [banco, usuario])
}
