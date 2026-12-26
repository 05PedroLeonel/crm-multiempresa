// A demonstração: sem servidor e sem senha. Os dados ficam só neste navegador (localStorage).
// Cada CRM guarda o seu: abrir um não mexe no outro.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Banco, Membro } from '../types'
import { VERSAO_BANCO } from '../data/base'
import { bancoInicial } from '../data/seed'
import { EDICAO } from '../data/edicao'
import { auditar, cadastrarCliente, cadastrarInterno, entrarComConvite, normalizar, porqueNaoEntra, type Cadastro } from './cadastros'
import { comoQuem, Ctx, irParaInicio, type Categoria, type Contexto, type ResultadoEntrada } from './contexto'
import { efeitosDe, fazerOperacao, porqueNaoOpera } from './operacoes'
import { conferir } from './regras'
import { visivelPara } from './visivel'

const CHAVE_BANCO = `crm-${EDICAO}-banco`
const CHAVE_SESSAO = `crm-${EDICAO}-sessao`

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

export function ProvedorExemplo({ children }: { children: ReactNode }) {
  const [banco, setEstado] = useState<Banco>(() => {
    const salvo = ler<Banco>(CHAVE_BANCO)
    return salvo && salvo.versao === VERSAO_BANCO ? salvo : bancoInicial()
  })
  // O valor mais novo, mesmo com duas gravações no mesmo clique
  const atual = useRef(banco)
  const setBanco = (b: Banco) => { atual.current = b; setEstado(b) }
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
  const usuario = useMemo(() => comoQuem(usuarioReal, espiando), [usuarioReal, espiando])
  const visivel = useMemo<Banco>(() => visivelPara(banco, usuario), [banco, usuario])

  function registrarAcesso(m: Membro) {
    const b = atual.current
    setBanco(auditar({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, ultimoAcesso: new Date().toISOString() } : x)) }, m.nome, m.contaId, 'Entrou no sistema', m.email, 'acesso'))
    setUsuarioId(m.id)
    irParaInicio()
  }
  function cadastro(r: Cadastro, jaEntra = false): Promise<ResultadoEntrada> {
    if (!r.ok) return Promise.resolve(r)
    setBanco(auditar(r.banco, r.membro.nome, r.contaId, r.acao, r.detalhe, 'acesso'))
    if (jaEntra) { setUsuarioId(r.membro.id); irParaInicio() }
    return Promise.resolve({ ok: true })
  }
  function tentar(mudanca: (b: Banco) => Banco, efeitos: (keyof Banco)[], porque: (antes: Banco, depois: Banco) => string | null, acao: string, detalhe: string, contaId?: string, categoria: Categoria = 'dados') {
    if (espiando || !usuario) return false // modo "ver como o cliente" é só leitura
    const antes = atual.current
    const depois = mudanca(antes)
    const conta = contaId ?? usuario.contaId
    const nao = porque(antes, depois) ?? conferir(antes, depois, usuario, efeitos)
    setBloqueio(nao)
    setBanco(nao ? auditar(antes, usuario.nome, conta, 'Bloqueado pelo Painel de Acessos', `${acao}: ${detalhe}. ${nao}`, 'acesso') : auditar(depois, usuario.nome, conta, acao, detalhe, categoria))
    return !nao
  }

  const valor: Contexto = {
    modo: 'exemplo', ligado: true, falta2f: false,
    banco: usuario?.tipo === 'cliente' ? visivel : banco, // a tela do cliente não tem nem como pedir o resto
    usuario, visivel, espiando, usuarioReal,
    verComo: (contaId) => {
      if (!usuarioReal || usuarioReal.tipo !== 'interno') return
      const conta = banco.contas.find((c) => c.id === contaId)
      setBanco(auditar(atual.current, usuarioReal.nome, contaId, 'Abriu o portal como o cliente', `${conta?.nome ?? contaId} · somente leitura`, 'acesso'))
      setEspiando(contaId)
      irParaInicio()
    },
    pararDeVer: () => { setEspiando(null); irParaInicio() },
    entrar: (email) => {
      const m = banco.membros.find((x) => normalizar(x.email) === normalizar(email))
      const nao = porqueNaoEntra(banco, m)
      if (nao) return Promise.resolve({ ok: false, motivo: nao })
      registrarAcesso(m!)
      return Promise.resolve({ ok: true })
    },
    entrarComo: (id) => {
      const m = banco.membros.find((x) => x.id === id && x.status === 'ativo')
      if (m) registrarAcesso(m)
    },
    sair: () => { setEspiando(null); setUsuarioId(null); irParaInicio() },
    reiniciar: () => { setBanco(bancoInicial()); setUsuarioId(null) },
    cadastrarInterno: (d) => cadastro(cadastrarInterno(atual.current, d)),
    cadastrarCliente: (d) => cadastro(cadastrarCliente(atual.current, d), true),
    entrarComConvite: (d) => cadastro(entrarComConvite(atual.current, d)),
    alterar: (mudanca, ...resto) => tentar(mudanca, [], () => null, ...resto),
    operar: (nome, dados, ...resto) => tentar((b) => fazerOperacao(nome, b, dados, usuario!), efeitosDe(nome, dados, atual.current), (a, d) => porqueNaoOpera(nome, a, d, dados, usuario!), ...resto),
    bloqueio, fecharBloqueio: () => setBloqueio(null),
    atualizar: () => {}, privado: false, trocarPrivado: () => {},
  }

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
