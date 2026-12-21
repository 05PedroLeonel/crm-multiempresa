import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Banco, Membro } from '../types'
import { bancoInicial, EMPRESA_PRINCIPAL, VERSAO_BANCO } from '../data/seed'
import { ehInterno } from './permissoes'

// Na maquete os dados ficam só no navegador de quem abre (localStorage).
// No sistema real isso vira o banco do Supabase, com o isolamento por conta feito lá.
const CHAVE_BANCO = 'crm-maquete-banco'
const CHAVE_SESSAO = 'crm-maquete-sessao'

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
    /* navegador sem armazenamento: segue só na memória */
  }
}

export function novoId(prefixo: string) {
  return `${prefixo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

interface Contexto {
  banco: Banco
  usuario: Membro | null
  entrar: (membroId: string) => void
  sair: () => void
  alterar: (mudanca: (b: Banco) => Banco, acao: string, detalhe: string, contaId?: string) => void
  reiniciar: () => void
  // Dados que o usuário atual pode ver (o "isolamento" entre clientes)
  visivel: Banco
}

const Ctx = createContext<Contexto | null>(null)

export function ProvedorDados({ children }: { children: ReactNode }) {
  const [banco, setBanco] = useState<Banco>(() => {
    const salvo = ler<Banco>(CHAVE_BANCO)
    return salvo && salvo.versao === VERSAO_BANCO ? salvo : bancoInicial()
  })
  const [usuarioId, setUsuarioId] = useState<string | null>(() => ler<string>(CHAVE_SESSAO))

  useEffect(() => gravar(CHAVE_BANCO, banco), [banco])
  useEffect(() => gravar(CHAVE_SESSAO, usuarioId), [usuarioId])

  const usuario = banco.membros.find((m) => m.id === usuarioId && m.ativo) ?? null

  const visivel = useMemo<Banco>(() => {
    if (!usuario) return { ...banco, contas: [], membros: [], contratos: [], agentes: [], consumo: [], chamados: [], contatos: [], vendas: [], auditoria: [] }
    if (ehInterno(usuario.papel)) return banco
    const c = usuario.contaId
    return {
      ...banco,
      contas: banco.contas.filter((x) => x.id === c),
      membros: banco.membros.filter((x) => x.contaId === c),
      contratos: banco.contratos.filter((x) => x.contaId === c),
      agentes: banco.agentes.filter((x) => x.contaId === c),
      consumo: banco.consumo.filter((x) => x.contaId === c),
      chamados: banco.chamados.filter((x) => x.contaId === c),
      contatos: banco.contatos.filter((x) => x.contaId === c),
      vendas: banco.vendas.filter((x) => x.contaId === c),
      auditoria: banco.auditoria.filter((x) => x.contaId === c),
    }
  }, [banco, usuario])

  const valor: Contexto = {
    banco,
    usuario,
    visivel,
    entrar: (id) => setUsuarioId(id),
    sair: () => setUsuarioId(null),
    reiniciar: () => {
      setBanco(bancoInicial())
      setUsuarioId(null)
    },
    alterar: (mudanca, acao, detalhe, contaId) => {
      setBanco((atual) => {
        const novo = mudanca(atual)
        return {
          ...novo,
          auditoria: [
            {
              id: novoId('au'),
              quando: new Date().toISOString(),
              quem: usuario ? usuario.nome : 'Sistema',
              contaId: contaId ?? usuario?.contaId ?? EMPRESA_PRINCIPAL,
              acao,
              detalhe,
            },
            ...novo.auditoria,
          ],
        }
      })
    },
  }

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useDados() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do ProvedorDados')
  return c
}
