// A lateral de cada aplicativo e do portal. No computador fica sempre aberta. No celular vira uma linha com a área
// atual, que abre a lista inteira com um toque.
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import type { Contador } from '../lib/contadores'

export interface ItemLateral { id: string; nome: string; href: string; grupo?: string; contador?: Contador | null }

export function Lateral({ rotulo, topo, itens, atual, voltar }: { rotulo: string; topo?: ReactNode; itens: ItemLateral[]; atual?: string; voltar?: boolean }) {
  const [aberta, setAberta] = useState(false)
  useEffect(() => setAberta(false), [atual, rotulo])
  const fora = itens.filter((i) => i.id !== atual).reduce((s, i) => s + (i.contador?.n ?? 0), 0) // o que espera nas outras áreas
  return (
    <nav className={`lateral ${aberta ? 'aberta' : ''}`} aria-label={rotulo}>
      {topo && <div className="lateral-app">{topo}</div>}
      <button type="button" className="lateral-abrir" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        <span>{topo && <small>{rotulo}</small>}{itens.find((i) => i.id === atual)?.nome ?? 'Áreas'}</span>
        {!aberta && fora > 0 && <span className="contador" title="Esperando nas outras áreas">{fora}</span>}
        <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {itens.map((a, i) => (
        <Fragment key={a.id}>
          {a.grupo && a.grupo !== itens[i - 1]?.grupo && <span className="lateral-grupo">{a.grupo}</span>}
          <a href={a.href} className={a.id === atual ? 'ativo' : ''} aria-current={a.id === atual ? 'page' : undefined} onClick={() => setAberta(false)}>
            {a.nome}
            {!!a.contador?.n && <span className={`contador ${a.contador.urgente ? 'urgente' : ''}`}>{a.contador.n}</span>}
          </a>
        </Fragment>
      ))}
      {voltar && <a className="lateral-rodape" href="#/">Voltar ao início</a>}
    </nav>
  )
}
