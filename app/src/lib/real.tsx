// O sistema de verdade: quem guarda, confere e responde é o servidor (pasta servidor/).
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Banco } from '../types'
import { bancoVazio } from '../data/limpo'
import { comoQuem, Ctx, irParaInicio, SERVIDOR, type Contexto, type ResultadoEntrada } from './contexto'
import { fazerOperacao } from './operacoes'
import { pedir, Recusado, Sincronia } from './servidor'

const s = new Sincronia(bancoVazio())
/** Busca as novidades agora (depois de uma ação feita direto no servidor, como conversar com um agente). */
export const atualizar = () => { void s.bater() }

async function entrada(caminho: string, corpo: unknown, entra: boolean): Promise<ResultadoEntrada> {
  try {
    await pedir(caminho, corpo)
    if (entra) { await s.abrir(); irParaInicio() }
    return { ok: true }
  } catch (e) { return { ok: false, motivo: (e as Error).message, pede2f: e instanceof Recusado && e.extra.pede2f === true } }
}

export function ProvedorReal({ children }: { children: ReactNode }) {
  const f = useSyncExternalStore(s.ouvir, () => s.foto)
  const [espiado, setEspiado] = useState<{ contaId: string; banco: Banco } | null>(null)

  useEffect(() => {
    void s.abrir()
    const bater = () => { if (!document.hidden) void s.bater() }
    const t = setInterval(bater, SERVIDOR!.intervalo)
    const sair = (e: BeforeUnloadEvent) => { if (s.foto.salvando) e.preventDefault() }
    document.addEventListener('visibilitychange', bater)
    window.addEventListener('beforeunload', sair)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', bater); window.removeEventListener('beforeunload', sair) }
  }, [])

  const usuarioReal = useMemo(() => f.banco.membros.find((m) => m.id === f.eu && m.status === 'ativo') ?? null, [f.banco, f.eu])
  const usuario = useMemo(() => comoQuem(usuarioReal, espiado?.contaId ?? null), [usuarioReal, espiado])
  const banco = espiado?.banco ?? f.banco

  const valor: Contexto = {
    modo: 'real', ligado: f.ligado, falta2f: f.situacao === 'falta2f',
    banco, visivel: banco, usuario, usuarioReal, espiando: espiado?.contaId ?? null,
    verComo: (contaId) => { pedir<{ banco: Banco }>('/api/ver-como', { contaId }).then((r) => { setEspiado({ contaId, banco: r.banco }); irParaInicio() }, (e: Error) => s.bloquear(e.message)) },
    pararDeVer: () => { setEspiado(null); irParaInicio() },
    entrar: (email, senha, codigo) => entrada('/api/entrar', { email, senha, codigo }, true),
    entrarComo: () => {},
    sair: () => { setEspiado(null); pedir('/api/sair', {}).catch(() => {}).finally(() => { s.fora(); irParaInicio() }) },
    cadastrarInterno: (d, senha) => entrada('/api/cadastro/interno', { ...d, senha }, false),
    cadastrarCliente: (d, senha) => entrada('/api/cadastro/cliente', { ...d, senha }, true),
    entrarComConvite: (d, senha) => entrada('/api/cadastro/convite', { ...d, senha }, false),
    alterar: (mudanca, acao, detalhe, contaId, categoria) => {
      if (espiado || !usuario) return false
      s.mandar('/api/alterar', mudanca, { acao, detalhe, contaId, categoria })
      return true
    },
    operar: (nome, dados, acao, detalhe, contaId, categoria) => {
      if (espiado || !usuario) return false
      s.mandar('/api/operar', (b) => fazerOperacao(nome, b, dados, usuario), { nome, dados, acao, detalhe, contaId, categoria })
      return true
    },
    bloqueio: f.bloqueio, fecharBloqueio: () => s.bloquear(null),
    reiniciar: () => {}, atualizar, privado: false, trocarPrivado: () => {},
  }

  if (f.situacao === 'carregando') return <div className="abrindo" role="status">{f.ligado ? 'Abrindo…' : 'Procurando o servidor…'}</div>
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
