import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { AcessoCampo, Nivel } from '../lib/acessos'
import type { CorEquipe, Fatura } from '../types'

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

export function Indicador({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: ReactNode; detalhe?: string; tom?: 'bom' | 'ruim' | 'neutro' }) {
  return (
    <div className={`indicador ${tom ?? ''}`}>
      <span className="rotulo">{rotulo}</span>
      <strong>{valor}</strong>
      {detalhe && <span className="detalhe">{detalhe}</span>}
    </div>
  )
}

export type CorTag = 'roxo' | 'verde' | 'ambar' | 'vermelho' | 'cinza' | 'azul' | 'teal' | 'coral' | 'rosa'

export function Tag({ children, cor, title }: { children: ReactNode; cor?: CorTag; title?: string }) {
  return <span className={`tag ${cor ?? 'cinza'}`} title={title}>{children}</span>
}

// Parceiro que não paga também tem fatura, zerada: ela mostra o que ele usou. Quem não vê valores não descobre por aqui
export function TagFatura({ f, semValor }: { f: Fatura; semValor?: boolean }) {
  if (f.valor === 0 && !semValor) return <Tag>não cobrada</Tag>
  return <Tag cor={f.status === 'paga' ? 'verde' : f.status === 'vencida' ? 'vermelho' : 'ambar'}>{f.status}</Tag>
}

export const corDaEquipe = (c: CorEquipe): CorTag => c

export function Painel({ titulo, children, acoes, className }: { titulo?: ReactNode; children: ReactNode; acoes?: ReactNode; className?: string }) {
  return (
    <section className={`painel ${className ?? ''}`}>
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
  const max = Math.max(0, ...valores) || 1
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

export function Aviso({ children, tom }: { children: ReactNode; tom?: 'info' | 'alerta' | 'ok' }) {
  return <div className={`aviso ${tom ?? 'info'}`}>{children}</div>
}

// Ícone de nível no estilo do Dynamics: círculo vazio → cheio
export function NivelIcone({ nivel, tamanho = 16 }: { nivel: Nivel; tamanho?: number }) {
  const r = tamanho / 2 - 1.5
  const c = tamanho / 2
  const fracao = [0, 0.25, 0.5, 1][nivel]
  const ang = fracao * 2 * Math.PI
  const x = c + r * Math.sin(ang)
  const y = c - r * Math.cos(ang)
  const grande = fracao > 0.5 ? 1 : 0
  return (
    <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} className={`nivel-icone n${nivel}`} aria-hidden="true">
      <circle cx={c} cy={c} r={r} className="nivel-fundo" />
      {nivel === 3 && <circle cx={c} cy={c} r={r} className="nivel-cheio" />}
      {nivel > 0 && nivel < 3 && <path d={`M${c} ${c} L${c} ${c - r} A${r} ${r} 0 ${grande} 1 ${x} ${y} Z`} className="nivel-cheio" />}
    </svg>
  )
}

export function Segmentado<T extends string | number>({ opcoes, valor, onChange, maximo, rotulo }: { opcoes: { valor: T; nome: string }[]; valor: T; onChange?: (v: T) => void; maximo?: number; rotulo: string }) {
  return (
    <div className="segmentado" role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o, i) => {
        const bloqueado = !onChange || (maximo !== undefined && i > maximo)
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={o.valor === valor}
            className={o.valor === valor ? 'ativo' : ''}
            disabled={bloqueado && o.valor !== valor}
            onClick={() => !bloqueado && onChange?.(o.valor)}
          >
            {o.nome}
          </button>
        )
      })}
    </div>
  )
}

// Quando há uma gaveta por cima da outra, o Esc fecha só a de cima
const pilha: symbol[] = []

export function Gaveta({ aberta, titulo, sub, onFechar, children, largura }: { aberta: boolean; titulo: string; sub?: string; onFechar: () => void; children: ReactNode; largura?: number }) {
  const fecharRef = useRef(onFechar), caixa = useRef<HTMLElement>(null)
  useEffect(() => { fecharRef.current = onFechar })
  useEffect(() => {
    if (!aberta) return
    const eu = Symbol('gaveta'), antes = document.activeElement as HTMLElement | null
    pilha.push(eu)
    if (!caixa.current?.contains(antes)) caixa.current?.focus({ preventScroll: true })
    const tecla = (e: KeyboardEvent) => {
      if (pilha[pilha.length - 1] !== eu) return
      if (e.key === 'Escape') return fecharRef.current()
      if (e.key !== 'Tab' || !caixa.current) return
      // O Tab dá a volta dentro da gaveta, sem escapar para a página de trás
      const l = [...caixa.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary')].filter((x) => x.offsetParent !== null)
      const [primeiro, ultimo] = [l[0], l[l.length - 1]], dentro = caixa.current.contains(document.activeElement)
      if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === caixa.current || !dentro)) { e.preventDefault(); ultimo?.focus() } else if (!e.shiftKey && (document.activeElement === ultimo || !dentro)) { e.preventDefault(); primeiro?.focus() }
    }
    window.addEventListener('keydown', tecla)
    return () => {
      window.removeEventListener('keydown', tecla)
      pilha.splice(pilha.indexOf(eu), 1)
      if (antes?.isConnected) antes.focus({ preventScroll: true })
    }
  }, [aberta])
  if (!aberta) return null
  // Sai direto no corpo da página: assim não herda cor nem camada de quem abriu
  return createPortal(
    <div className="gaveta-fundo" onClick={onFechar}>
      <aside ref={caixa} tabIndex={-1} className="gaveta" style={largura ? { width: largura } : undefined} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="gaveta-topo">
          <div>
            <h2>{titulo}</h2>
            {sub && <p className="sub">{sub}</p>}
          </div>
          <button className="fechar" onClick={onFechar} aria-label="Fechar">×</button>
        </div>
        <div className="gaveta-corpo">{children}</div>
      </aside>
    </div>, document.body)
}

// Mostra um valor sensível conforme o acesso ao campo
export function Sensivel({ acesso, children, mascara }: { acesso: AcessoCampo; children: ReactNode; mascara?: string }) {
  if (acesso === 0) return <span className="restrito" title="Campo restrito para o seu acesso">Restrito</span>
  if (acesso === 1) return <span className="mascarado" title="Você vê este campo mascarado">{mascara ?? '••••'}</span>
  return <>{children}</>
}

export function Avatar({ nome, cor }: { nome: string; cor?: string }) {
  const iniciais = nome.split(' ').filter((p) => /^[A-Za-zÀ-ú]/.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
  return <span className="avatar" style={cor ? { background: cor } : undefined} aria-hidden="true">{iniciais}</span>
}

export function Busca({ valor, onChange, placeholder }: { valor: string; onChange: (v: string) => void; placeholder: string }) {
  return <input className="busca" type="search" value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
}
