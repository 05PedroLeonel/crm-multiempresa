// Gráficos usados nos painéis, no Início e no Hub de Marketing.
// Sem biblioteca: SVG e CSS. Com `abrir`, cada pedaço vira botão e mostra os registros.
import { useState } from 'react'

// Paleta categórica (ordem fixa; nunca reciclada: o que passar de 7 vira "Outros")
export const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2']
export const COR_OUTROS = '#a8a6a0'

export interface Ponto {
  chave: string
  rotulo: string
  valor: number | null
  linhas?: unknown[]
  cor?: string
}

interface Props {
  dados: Ponto[]
  fmt: (v: number | null) => string
  abrir?: (p: Ponto) => void
}

const registros = (p: Ponto) => (p.linhas ? ` · ${p.linhas.length} registro${p.linhas.length === 1 ? '' : 's'}` : '')

export function GraficoBarras({ dados, fmt, abrir }: Props) {
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  return (
    <div className="g-barras">
      {dados.map((p) => {
        const dentro = (
          <>
            <span className="g-rotulo">{p.rotulo}</span>
            <span className="g-trilho"><span style={{ width: `${((p.valor ?? 0) / max) * 100}%` }} /></span>
            <span className="g-valor">{fmt(p.valor)}</span>
          </>
        )
        const dica = `${p.rotulo}: ${fmt(p.valor)}${registros(p)}`
        return abrir
          ? <button key={p.chave} className="g-barra" onClick={() => abrir(p)} title={`${dica}. Clique para ver.`}>{dentro}</button>
          : <div key={p.chave} className="g-barra" title={dica}>{dentro}</div>
      })}
    </div>
  )
}

export function GraficoColunas({ dados, fmt, abrir, altura = 170 }: Props & { altura?: number }) {
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  const passo = Math.ceil(dados.length / 10)
  const comValor = dados.length <= 8
  return (
    <div className={`g-colunas-area ${comValor ? 'com-valor' : ''}`}>
      {!comValor && <span className="g-max">{fmt(max)}</span>}
      <div className="g-colunas" style={{ height: altura }}>
        {dados.map((p, i) => {
          const dentro = (
            <>
              {comValor && <span className="g-coluna-valor">{fmt(p.valor)}</span>}
              <span className="g-coluna-barra" style={{ height: `${Math.max(1, ((p.valor ?? 0) / max) * (comValor ? 86 : 100))}%` }} />
              <span className="g-coluna-rotulo">{i % passo === 0 ? p.rotulo : ''}</span>
            </>
          )
          const dica = `${p.rotulo}: ${fmt(p.valor)}${registros(p)}`
          return abrir
            ? <button key={p.chave} className="g-coluna" onClick={() => abrir(p)} title={dica}>{dentro}</button>
            : <div key={p.chave} className="g-coluna" title={dica}>{dentro}</div>
        })}
      </div>
    </div>
  )
}

export function GraficoRosca({ dados, fmt, abrir }: Props) {
  const total = dados.reduce((s, p) => s + Math.max(0, p.valor ?? 0), 0)
  const R = 42, r = 27
  const varios = dados.filter((x) => (x.valor ?? 0) > 0).length > 1
  let ang = -Math.PI / 2
  const arcos = dados.map((p) => {
    const frac = total ? Math.max(0, p.valor ?? 0) / total : 0
    const a0 = ang, a1 = ang + frac * Math.PI * 2
    ang = a1
    if (frac <= 0) return null
    const folga = varios ? 0.025 : 0
    const s = a0 + folga / 2, e = Math.max(s + 0.001, a1 - folga / 2)
    const grande = e - s > Math.PI ? 1 : 0
    const pt = (raio: number, a: number) => `${50 + raio * Math.cos(a)} ${50 + raio * Math.sin(a)}`
    const d = frac >= 0.999
      ? `M ${pt(R, 0)} A ${R} ${R} 0 1 1 ${pt(R, Math.PI)} A ${R} ${R} 0 1 1 ${pt(R, 0)} M ${pt(r, 0)} A ${r} ${r} 0 1 0 ${pt(r, Math.PI)} A ${r} ${r} 0 1 0 ${pt(r, 0)} Z`
      : `M ${pt(R, s)} A ${R} ${R} 0 ${grande} 1 ${pt(R, e)} L ${pt(r, e)} A ${r} ${r} 0 ${grande} 0 ${pt(r, s)} Z`
    return { p, d, frac }
  })
  return (
    <div className="g-rosca">
      <svg viewBox="0 0 100 100" role="img" aria-label="Gráfico de rosca">
        {arcos.map((a) => a && (
          <path key={a.p.chave} d={a.d} fill={a.p.cor ?? CORES[0]} fillRule="evenodd" className="g-fatia" onClick={abrir && (() => abrir(a.p))}>
            <title>{`${a.p.rotulo}: ${fmt(a.p.valor)} (${Math.round(a.frac * 100)}%)`}</title>
          </path>
        ))}
        <text x="50" y="49" textAnchor="middle" className="g-rosca-total">{fmt(total)}</text>
        <text x="50" y="60" textAnchor="middle" className="g-rosca-sub">total</text>
      </svg>
      <ul className="g-legenda">
        {dados.map((p) => {
          const dentro = <><span className="g-amostra" style={{ background: p.cor ?? CORES[0] }} /><span className="g-leg-nome">{p.rotulo}</span><span className="g-leg-valor">{fmt(p.valor)}</span><span className="g-leg-pct">{total ? Math.round((Math.max(0, p.valor ?? 0) / total) * 100) : 0}%</span></>
          return <li key={p.chave}>{abrir ? <button onClick={() => abrir(p)}>{dentro}</button> : <div className="g-leg-linha">{dentro}</div>}</li>
        })}
      </ul>
    </div>
  )
}

export function GraficoLinha({ dados, fmt, abrir, altura = 170 }: Props & { altura?: number }) {
  const [foco, setFoco] = useState<number | null>(null)
  const W = 600, H = altura, P = 8
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  const passo = (W - 2 * P) / Math.max(1, dados.length - 1)
  const x = (i: number) => P + (dados.length <= 1 ? (W - 2 * P) / 2 : i * passo)
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const linha = dados.map((p, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(p.valor ?? 0)}`).join(' ')
  const area = `${linha} L ${x(dados.length - 1)} ${H - P} L ${x(0)} ${H - P} Z`
  const f = foco !== null ? dados[foco] : null
  return (
    <div className="g-linha">
      <div className="g-linha-topo"><span className="mini">máx. {fmt(max)}</span>{f && <span className="g-dica"><strong>{f.rotulo}</strong> {fmt(f.valor)}</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: altura }} onMouseLeave={() => setFoco(null)} role="img" aria-label="Gráfico de linha">
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="g-base" />
        <path d={area} className="g-area" />
        <path d={linha} className="g-traco" vectorEffect="non-scaling-stroke" />
        {foco !== null && <line x1={x(foco)} x2={x(foco)} y1={P} y2={H - P} className="g-mira" vectorEffect="non-scaling-stroke" />}
        {dados.map((p, i) => (
          <rect key={p.chave} x={x(i) - passo / 2} y={0} width={passo} height={H} fill="transparent" onMouseEnter={() => setFoco(i)} onClick={abrir && (() => abrir(p))} style={abrir ? { cursor: 'pointer' } : undefined} />
        ))}
      </svg>
      <div className="g-linha-eixo"><span>{dados[0]?.rotulo}</span><span>{dados[Math.floor(dados.length / 2)]?.rotulo}</span><span>{dados[dados.length - 1]?.rotulo}</span></div>
    </div>
  )
}

// Linha pequena, sem eixo, só para mostrar o jeito que o número anda
export function Faisca({ valores, rotulo }: { valores: number[]; rotulo: string }) {
  if (valores.length < 2) return null
  const W = 120, H = 32
  const max = Math.max(1, ...valores)
  const pt = (v: number, i: number) => `${(i * (W - 6)) / (valores.length - 1) + 3} ${H - 3 - (v / max) * (H - 6)}`
  const fim = valores.length - 1
  const [cx, cy] = pt(valores[fim], fim).split(' ')
  return (
    <svg className="faisca" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rotulo}>
      <title>{rotulo}</title>
      <path d={valores.map((v, i) => `${i ? 'L' : 'M'} ${pt(v, i)}`).join(' ')} />
      <circle cx={cx} cy={cy} r="2.6" />
    </svg>
  )
}
