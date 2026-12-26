// Quem é a pessoa e quanto ela tem: a soma do que cada equipe dela libera mais o acesso individual.
import type { Banco, Equipe, Membro } from '../types'
import { ACESSO_TOTAL, ACESSO_VAZIO, nivelDe, somar, type Acessos, type Nivel, type Origem, type Privilegio, type TabelaId } from './acessos'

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
