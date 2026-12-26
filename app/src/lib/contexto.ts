// O que as telas enxergam do sistema. Existem dois jeitos de fornecer isto:
//  • exemplo.tsx: tudo no navegador, sem servidor (a página pública de demonstração)
//  • real.tsx: com servidor, banco e login de verdade
// As telas não sabem em qual estão, a não ser pelo campo "modo".
import { createContext, useContext } from 'react'
import type { Banco, Membro } from '../types'
import type { DadosCadastroCliente, DadosCadastroInterno, DadosConvite } from './cadastros'
import type { DadosDe, NomeOperacao } from './operacoes'

export type ResultadoEntrada = { ok: true } | { ok: false; motivo: string; pede2f?: boolean }
export type Categoria = 'acesso' | 'dados'

export interface Contexto {
  modo: 'exemplo' | 'real'
  ligado: boolean // false = o servidor não está respondendo agora
  falta2f: boolean // a empresa exige duas etapas e esta pessoa ainda não ligou
  banco: Banco
  usuario: Membro | null
  // "Ver como o cliente": a pessoa da LN abre o portal de uma conta só para olhar
  espiando: string | null
  usuarioReal: Membro | null
  verComo: (contaId: string) => void
  pararDeVer: () => void
  visivel: Banco
  entrar: (email: string, senha?: string, codigo?: string) => Promise<ResultadoEntrada>
  entrarComo: (id: string) => void // só na demonstração
  sair: () => void
  cadastrarInterno: (d: DadosCadastroInterno, senha?: string) => Promise<ResultadoEntrada>
  cadastrarCliente: (d: DadosCadastroCliente, senha?: string) => Promise<ResultadoEntrada>
  entrarComConvite: (d: DadosConvite, senha?: string) => Promise<ResultadoEntrada>
  // Toda gravação passa por aqui, e por aqui passa pelo Painel de Acessos (regras.ts → conferir).
  // Devolve false quando já se sabe que foi bloqueado. Com servidor, a recusa pode chegar logo depois: a tela volta atrás e mostra o motivo.
  alterar: (mudanca: (b: Banco) => Banco, acao: string, detalhe: string, contaId?: string, categoria?: Categoria) => boolean
  // Ações em que o sistema mexe sozinho em outras tabelas (operacoes.ts). O servidor refaz a conta em vez de confiar na tela.
  operar: <K extends NomeOperacao>(nome: K, dados: DadosDe<K>, acao: string, detalhe: string, contaId?: string, categoria?: Categoria) => boolean
  bloqueio: string | null // o motivo da última ação barrada, para mostrar na tela
  fecharBloqueio: () => void
  reiniciar: () => void // só na demonstração
  atualizar: () => void // busca o que mudou agora, sem esperar a próxima checagem
  // Esconde nomes e valores para mostrar a tela a alguém. Ligado, nada é gravado (lib/privado.ts)
  privado: boolean
  trocarPrivado: () => void
}

export const Ctx = createContext<Contexto | null>(null)
export function useDados() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do ProvedorDados')
  return c
}

export function irParaInicio() {
  try {
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  } catch {
    /* ignora */
  }
}

/** Quem é a pessoa agora: ela mesma ou, espiando, o administrador da empresa do cliente. */
export const comoQuem = (real: Membro | null, espiando: string | null): Membro | null =>
  espiando && real?.tipo === 'interno' ? { ...real, tipo: 'cliente', contaId: espiando, papel: 'admin_cliente', equipes: [], admin: false } : real

// O servidor escreve isto na página que ele entrega. Sem servidor (GitHub Pages), não existe: é a demonstração.
export interface InfoServidor { intervalo: number }
const marca = typeof document === 'undefined' ? null : document.querySelector<HTMLMetaElement>('meta[name="crm-servidor"]')
export const SERVIDOR: InfoServidor | null = marca ? JSON.parse(marca.content) as InfoServidor : null
