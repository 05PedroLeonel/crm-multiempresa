import type { ReactNode } from 'react'

export function Cabecalho({ titulo, sub, acoes }: { titulo: string; sub?: string; acoes?: ReactNode }) {
  return (
    <header className="cabecalho">
      <div>
        <h1>{titulo}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {acoes && <div className="acoes">{acoes}</div>}
    </header>
  )
}

export function Indicador({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe?: string; tom?: 'bom' | 'ruim' | 'neutro' }) {
  return (
    <div className={`indicador ${tom ?? ''}`}>
      <span className="rotulo">{rotulo}</span>
      <strong>{valor}</strong>
      {detalhe && <span className="detalhe">{detalhe}</span>}
    </div>
  )
}

export function Tag({ children, cor }: { children: ReactNode; cor?: 'roxo' | 'verde' | 'ambar' | 'vermelho' | 'cinza' | 'azul' }) {
  return <span className={`tag ${cor ?? 'cinza'}`}>{children}</span>
}

export function Painel({ titulo, children, acoes }: { titulo?: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <section className="painel">
      {(titulo || acoes) && (
        <div className="painel-topo">
          {titulo && <h2>{titulo}</h2>}
          {acoes}
        </div>
      )}
      {children}
    </section>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="vazio">{children}</p>
}

export function Barras({ valores, rotulos, formatar }: { valores: number[]; rotulos: string[]; formatar: (v: number) => string }) {
  const max = Math.max(1, ...valores)
  return (
    <div className="barras" role="img" aria-label="Gráfico de barras por dia">
      {valores.map((v, i) => (
        <div key={i} className="barra-col" title={`${rotulos[i]}: ${formatar(v)}`}>
          <div className="barra" style={{ height: `${(v / max) * 100}%` }} />
        </div>
      ))}
    </div>
  )
}

export function Aviso({ children }: { children: ReactNode }) {
  return <div className="aviso">{children}</div>
}
