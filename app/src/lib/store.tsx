import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Banco, Chamado, Equipe, Membro, TipoConta } from '../types'
import { bancoInicial, EMPRESA_PRINCIPAL, VERSAO_BANCO, gerarCodigoConvite, dia } from '../data/seed'
import { ACESSO_VAZIO, APPS, campoDe, nivelDe, type AcessoCampo, type AppId, type AreaApp, type CampoId, type Nivel, type Privilegio, type TabelaId } from './acessos'
import {
  conferir, equipesDoApp, equipesParaAjuda, equipesParaCliente, equipesParaPassar, fontesDe, pessoasPara, pode, podeAssumir, podeEntregarEquipe,
  podeMandarPara, podePersonalizar, porqueAcompanha, porqueNaoMexe, quemE, tetoDeEntrega, vePersonalizado, type Personalizavel, type Registro,
} from './regras'
import { novoChamado } from './chamados'
import { ASSUNTO_ACESSO, equipeDeAcesso } from './areas'
import { novoId } from './datas'

export { novoId } from './datas'
export { efetivoDe, fontesDe } from './regras'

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
  // Toda gravação passa por aqui, e por aqui passa pelo Painel de Acessos (regras.ts → conferir).
  // "efeitos" são as tabelas em que o sistema mexe sozinho por causa da ação (ex.: contrato assinado ativa o agente).
  // Devolve false quando foi bloqueado.
  alterar: (mudanca: (b: Banco) => Banco, acao: string, detalhe: string, contaId?: string, categoria?: 'acesso' | 'dados', efeitos?: (keyof Banco)[]) => boolean
  bloqueio: string | null // o motivo da última ação barrada, para mostrar na tela
  fecharBloqueio: () => void
  reiniciar: () => void
}

// Tabelas internas: o portal do cliente nem recebe
const SO_DA_LN = { problemas: [], atividades: [], propostas: [], metas: [], custos: [], implantacoes: [], incidentes: [], lgpd: [], projetos: [], campanhas: [], conjuntos: [], anuncios: [], desempenho: [], publicos: [], criativos: [], leadsmkt: [], exibicoes: [], paineis: [] } satisfies Partial<Banco>

const Ctx = createContext<Contexto | null>(null)

function auditar(b: Banco, quem: string, contaId: string, acao: string, detalhe: string, categoria: 'acesso' | 'dados' = 'dados'): Banco {
  return { ...b, auditoria: [{ id: novoId('au'), quando: new Date().toISOString(), quem, contaId, acao, detalhe, categoria }, ...b.auditoria] }
}

export function ProvedorDados({ children }: { children: ReactNode }) {
  const [banco, setEstado] = useState<Banco>(() => {
    const salvo = ler<Banco>(CHAVE_BANCO)
    return salvo && salvo.versao === VERSAO_BANCO ? salvo : bancoInicial()
  })
  // O valor mais novo, mesmo com duas gravações no mesmo clique
  const atual = useRef(banco)
  const setBanco = (f: Banco | ((b: Banco) => Banco)) => {
    atual.current = typeof f === 'function' ? f(atual.current) : f
    setEstado(atual.current)
  }
  const [usuarioId, setUsuarioId] = useState<string | null>(() => ler<string>(CHAVE_SESSAO))
  const [espiando, setEspiando] = useState<string | null>(null)
  const [bloqueio, setBloqueio] = useState<string | null>(null)

  useEffect(() => gravar(CHAVE_BANCO, banco), [banco])
  useEffect(() => gravar(CHAVE_SESSAO, usuarioId), [usuarioId])
  useEffect(() => {
    if (!bloqueio) return
    const t = setTimeout(() => setBloqueio(null), 7000)
    return () => clearTimeout(t)
  }, [bloqueio])

  const usuarioReal = banco.membros.find((m) => m.id === usuarioId && m.status === 'ativo') ?? null
  const usuario: Membro | null =
    espiando && usuarioReal?.tipo === 'interno'
      ? { ...usuarioReal, tipo: 'cliente', contaId: espiando, papel: 'admin_cliente', equipes: [], admin: false }
      : usuarioReal

  const visivel = useMemo<Banco>(() => {
    if (!usuario) return { ...banco, contas: [], membros: [], oportunidades: [], contratos: [], agentes: [], consumo: [], chamados: [], problemas: [], mensagens: [], faturas: [], contatos: [], vendas: [], auditoria: [] }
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
      mensagens: banco.mensagens.filter((m) => m.tipo !== 'nota' && banco.chamados.some((x) => x.id === m.chamadoId && x.contaId === c)),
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
      if (m.status === 'pendente') return { ok: false, motivo: m.tipo === 'interno' ? `Seu cadastro está na fila de ${equipeDeAcesso(banco)?.nome ?? 'liberação da LN'}. Assim que escolherem as suas equipes, você entra.` : 'Seu acesso está esperando a aprovação do administrador da sua empresa.' }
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
      const m: Membro = { id: novoId('u'), contaId: EMPRESA_PRINCIPAL, tipo: 'interno', nome: d.nome.trim(), email: normalizar(d.email), cargo: d.cargo.trim(), areaPedida: d.area, status: banco.config.politicas.aprovacaoInterna ? 'pendente' : 'ativo', equipes: [], acessos: ACESSO_VAZIO, criadoEm: new Date().toISOString() }
      setBanco((b) => {
        // O cadastro já vira uma ocorrência na fila de quem entrega acesso
        const quem = equipeDeAcesso(b)
        const pedido = quem && novoChamado(b, {
          contaId: EMPRESA_PRINCIPAL, tipo: 'interno', origem: 'interno', canal: 'interno', categoria: ASSUNTO_ACESSO, prioridade: 'alta', equipeId: quem.id, solicitanteId: m.id, membroId: m.id,
          titulo: `Cadastro novo: ${m.nome}`, descricao: `Se cadastrou como colaborador da LN.${m.cargo ? ` Cargo: ${m.cargo}.` : ''} Disse que trabalha em: ${d.area}.`,
        })
        return auditar({ ...b, membros: [...b.membros, m], chamados: pedido ? [pedido, ...b.chamados] : b.chamados }, m.nome, EMPRESA_PRINCIPAL, 'Pediu acesso como colaborador', `${m.email} · área: ${d.area}`, 'acesso')
      })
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
    alterar: (mudanca, acao, detalhe, contaId, categoria = 'dados', efeitos) => {
      if (espiando || !usuario) return false // modo "ver como o cliente" é só leitura
      const antes = atual.current
      const depois = mudanca(antes)
      const conta = contaId ?? usuario.contaId
      const nao = conferir(antes, depois, usuario, efeitos)
      if (nao) {
        setBloqueio(nao)
        setBanco(auditar(antes, usuario.nome, conta, 'Bloqueado pelo Painel de Acessos', `${acao}: ${detalhe}. ${nao}`, 'acesso'))
        return false
      }
      setBloqueio(null)
      setBanco(auditar(depois, usuario.nome, conta, acao, detalhe, categoria))
      return true
    },
    bloqueio,
    fecharBloqueio: () => setBloqueio(null),
  }

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useDados() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do ProvedorDados')
  return c
}

// ---------------- O que a pessoa logada pode, pronto para as telas ----------------
// Só repassa as regras de regras.ts para o usuário atual. Nenhuma regra nova nasce aqui.
export function useAcesso() {
  const { banco, usuario } = useDados()
  return useMemo(() => {
    const interno = usuario?.tipo === 'interno'
    const q = usuario ? quemE(banco, usuario) : null
    const efetivo = q?.efetivo ?? ACESSO_VAZIO
    const nivel = (t: TabelaId, p: Privilegio): Nivel => nivelDe(efetivo, t, p)
    // Área com fila só aparece para quem está numa equipe que atende naquele aplicativo (ou vê todas)
    const abre = (app: AppId, ar: AreaApp) => nivel(ar.tabela, 'ler') > 0 && (!ar.comFila || (!!q && equipesDoApp(q, app).length > 0))
    return {
      usuario,
      interno,
      admin: !!usuario?.admin,
      efetivo,
      fontes: usuario && interno ? fontesDe(banco, usuario) : [],
      temApp: (app: AppId) => efetivo.apps.includes(app),
      nivel,
      campo: (c: CampoId): AcessoCampo => campoDe(efetivo, c),
      pode: (t: TabelaId, p: Privilegio, r?: Registro) => !!q && pode(q, t, p, r),
      filtrar: <T extends Registro>(t: TabelaId, lista: T[], p: Privilegio = 'ler') => (q ? lista.filter((r) => pode(q, t, p, r)) : []),
      appsDisponiveis: () => APPS.filter((a) => efetivo.apps.includes(a.id) && a.areas.some((ar) => abre(a.id, ar))),
      areasDe: (app: AppId) => APPS.find((a) => a.id === app)!.areas.filter((ar) => abre(app, ar)),
      // Filas e equipes
      equipesDoApp: (app: AppId): Equipe[] => (q ? equipesDoApp(q, app) : []),
      equipesParaAjuda: (): Equipe[] => (q ? equipesParaAjuda(q) : []),
      equipesParaCliente: (): Equipe[] => (q ? equipesParaCliente(q) : []),
      equipesParaPassar: (r: Registro, t?: TabelaId): Equipe[] => (q ? equipesParaPassar(q, r, t) : []),
      podeMandarPara: (equipeId: string, p: 'criar' | 'atribuir', t?: TabelaId) => !!q && podeMandarPara(q, equipeId, p, t),
      podeAssumir: (t: TabelaId, r: Registro) => !!q && podeAssumir(q, t, r),
      pessoasPara: (t: TabelaId, r: Registro): Membro[] => (q ? pessoasPara(q, t, r) : []),
      porqueAcompanha: (c: Chamado) => (q ? porqueAcompanha(q, c) : null),
      // Entrega de acesso
      podeEntregarEquipe: (e: Equipe) => !!q && podeEntregarEquipe(q, e),
      porqueNaoMexe: (m: Membro, p?: 'atribuir' | 'editar') => (q ? porqueNaoMexe(q, m, p) : 'Entre no sistema.'),
      tetoDeEntrega: () => (q ? tetoDeEntrega(q) : ACESSO_VAZIO),
      // Exibições e painéis
      vePersonalizado: (x: Personalizavel) => !!q && vePersonalizado(q, x),
      podePersonalizar: (p: 'criar' | 'editar' | 'apagar', x: Personalizavel) => !!q && podePersonalizar(q, p, x),
    }
  }, [banco, usuario])
}
export type Acesso = ReturnType<typeof useAcesso>
