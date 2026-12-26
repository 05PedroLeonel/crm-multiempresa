import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Banco, Chamado, Equipe, Membro } from '../types'
import { ACESSO_VAZIO, APPS, campoDe, nivelDe, type AcessoCampo, type AppId, type AreaApp, type CampoId, type Nivel, type Privilegio, type TabelaId } from './acessos'
import {
  equipesDoApp, equipesParaAjuda, equipesParaCliente, equipesParaPassar, fontesDe, pessoasPara, pode, podeAssumir, podeEntregarEquipe,
  podeMandarPara, podePersonalizar, porqueAcompanha, porqueNaoMexe, quemE, tetoDeEntrega, vePersonalizado, type Personalizavel, type Registro,
} from './regras'
import { Ctx, SERVIDOR, useDados, type Contexto } from './contexto'
import { esconder, ligarPrivado } from './privado'
import { ProvedorExemplo } from './exemplo'
import { ProvedorReal } from './real'

export { useDados } from './contexto'
export { novoId } from './datas'
export { efetivoDe, fontesDe } from './regras'

export const ProvedorDados = ({ children }: { children: ReactNode }) => (SERVIDOR ? <ProvedorReal><ComPrivado>{children}</ComPrivado></ProvedorReal> : <ProvedorExemplo><ComPrivado>{children}</ComPrivado></ProvedorExemplo>)

/** O modo privado fica entre os dados e as telas: elas recebem tudo já trocado e não gravam nada enquanto ele está ligado. */
const GUARDA_PRIVADO = 'crm-modo-privado', NAO_GRAVA = 'O modo privado está ligado: nomes e valores escondidos, e nada é gravado. Desligue no topo da tela.'
function ComPrivado({ children }: { children: ReactNode }) {
  const c = useDados()
  const [ligado, setLigado] = useState(() => { try { return localStorage.getItem(GUARDA_PRIVADO) === '1' } catch { return false } })
  const [aviso, setAviso] = useState<string | null>(null)
  const vale = ligado && c.usuario?.tipo === 'interno'
  ligarPrivado(vale) // quem formata valor olha isto na hora de desenhar
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 6000); return () => clearTimeout(t) }, [aviso])
  const valor = useMemo<Contexto>(() => {
    const trocarPrivado = () => { setAviso(null); setLigado(!ligado); try { localStorage.setItem(GUARDA_PRIVADO, ligado ? '0' : '1') } catch { /* vale só até fechar a página */ } }
    if (!vale) return { ...c, trocarPrivado }
    const nao = () => { setAviso(NAO_GRAVA); return false }
    return { ...c, privado: true, trocarPrivado, banco: esconder(c.banco), visivel: esconder(c.visivel), alterar: nao, operar: nao, bloqueio: aviso ?? c.bloqueio, fecharBloqueio: () => { setAviso(null); c.fecharBloqueio() } }
  }, [c, vale, ligado, aviso])
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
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
      quem: q,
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
      // Regra que depende dos dados, e não do nível da pessoa (ex.: checklist completo)
      semImpedimento: (f: (b: Banco) => string | null) => f(banco) === null,
      // Exibições e painéis
      vePersonalizado: (x: Personalizavel) => !!q && vePersonalizado(q, x),
      podePersonalizar: (p: 'criar' | 'editar' | 'apagar', x: Personalizavel) => !!q && podePersonalizar(q, p, x),
    }
  }, [banco, usuario])
}
export type Acesso = ReturnType<typeof useAcesso>
