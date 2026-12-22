import { useEffect, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { APPS, type AppId } from '../lib/acessos'
import { campoMeta, tabelaMeta, type CampoMeta, type TabelaMeta } from '../lib/metadados'
import { executar, agregar, agrupar, formatarMedida, podeLerCampo, NOME_AGREGACAO, type Contexto } from '../lib/exibicoes'
import { Aviso, Cabecalho, Gaveta, Segmentado, Tag } from '../components/ui'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { BotoesAcao, GavetaRegistros, GavetaEditorExibicao, GradeResultados, useAcoesRegistro, useContexto, usePersonalizacao } from './Exibicoes'
import { valorCelula, campoVisivel } from '../lib/exibicoes'
import type { Agregacao, ComponentePainel, Exibicao, FormatoPainel, Painel, TipoVisual } from '../types'

// Paleta categórica (ordem fixa; nunca reciclada: o que passar de 7 vira "Outros")
const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2']
const COR_OUTROS = '#a8a6a0'
const MAX_GRUPOS = 7

type Slot = { visual: TipoVisual; largura: ComponentePainel['largura'] }
export const FORMATOS: { id: FormatoPainel; nome: string; descricao: string; colunas: Painel['colunas']; slots: Slot[] }[] = [
  { id: 'visao4', nome: 'Visão geral', descricao: '4 colunas: números no topo, dois gráficos e uma lista larga', colunas: 4, slots: [{ visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'colunas', largura: 2 }, { visual: 'rosca', largura: 2 }, { visual: 'lista', largura: 4 }] },
  { id: 'regular3', nome: '3 colunas', descricao: 'Três gráficos lado a lado e três listas embaixo', colunas: 3, slots: [{ visual: 'barras', largura: 1 }, { visual: 'colunas', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }] },
  { id: 'destaque3', nome: 'Destaque', descricao: '3 colunas com um gráfico grande em evidência', colunas: 3, slots: [{ visual: 'linha', largura: 2 }, { visual: 'numero', largura: 1 }, { visual: 'barras', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }] },
  { id: 'duas2', nome: '2 colunas', descricao: 'Quatro blocos grandes, bom para telas menores', colunas: 2, slots: [{ visual: 'colunas', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }] },
  { id: 'fila', nome: 'Fila de trabalho', descricao: '4 filas lado a lado para assumir e resolver, com números em cima', colunas: 4, slots: [{ visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }] },
  { id: 'branco', nome: 'Em branco', descricao: '3 colunas vazias: você monta do zero', colunas: 3, slots: [] },
]

export const VISUAIS: { id: TipoVisual; nome: string; icone: string; agrupa: boolean }[] = [
  { id: 'fila', nome: 'Fila de trabalho', icone: '✋', agrupa: false },
  { id: 'numero', nome: 'Número', icone: '#', agrupa: false },
  { id: 'lista', nome: 'Lista', icone: '☰', agrupa: false },
  { id: 'barras', nome: 'Barras', icone: '▤', agrupa: true },
  { id: 'colunas', nome: 'Colunas', icone: '▥', agrupa: true },
  { id: 'rosca', nome: 'Rosca', icone: '◔', agrupa: true },
  { id: 'linha', nome: 'Linha no tempo', icone: '⟋', agrupa: true },
]

const NOME_APP = (a: Painel['app']) => (a === 'geral' ? 'Início' : APPS.find((x) => x.id === a)?.nome ?? a)
const chavePref = (u: string, app: string) => `crm-ln-painel-${u}-${app}`
const PAINEIS_BASE = ['pn-geral', 'pn-vendas', 'pn-atendimento', 'pn-contratos', 'pn-financeiro', 'pn-ia', 'pn-acessos', 'pn-vendas-fila', 'pn-at-fila', 'pn-ct-fila', 'pn-fin-fila', 'pn-ia-fila', 'pn-ac-fila']

// ---------------------------------------------------------------------
// Gráficos
// ---------------------------------------------------------------------
interface Ponto { chave: string; rotulo: string; valor: number | null; linhas: unknown[]; cor: string }

function pontos(comp: ComponentePainel, t: TabelaMeta, linhas: unknown[], ctx: Contexto): Ponto[] {
  const campo = comp.agruparPor ? campoMeta(t, comp.agruparPor) : undefined
  const medida = comp.campoValor ? campoMeta(t, comp.campoValor) : undefined
  if (!campo || !podeLerCampo(ctx, campo)) return []
  const grupos = agrupar(linhas, campo, ctx, comp.periodo)
  const cor = (chave: string, i: number) => {
    if (campo.opcoes) { const k = campo.opcoes.findIndex((o) => o.valor === chave); return k >= 0 && k < CORES.length ? CORES[k] : COR_OUTROS }
    return i < CORES.length ? CORES[i] : COR_OUTROS
  }
  let lista: Ponto[] = grupos.map((g, i) => ({ chave: g.chave, rotulo: g.rotulo, linhas: g.linhas, valor: agregar(g.linhas, comp.agregacao, medida, ctx), cor: cor(g.chave, i) }))
  if (campo.tipo !== 'data' && lista.length > MAX_GRUPOS) {
    const ordenada = campo.opcoes ? lista : [...lista].sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0))
    const resto = ordenada.slice(MAX_GRUPOS - 1)
    const restoLinhas = resto.flatMap((p) => p.linhas)
    lista = [...ordenada.slice(0, MAX_GRUPOS - 1), { chave: '__outros', rotulo: `Outros (${resto.length})`, linhas: restoLinhas, valor: agregar(restoLinhas, comp.agregacao, medida, ctx), cor: COR_OUTROS }]
  }
  return lista
}

type Abrir = (titulo: string, linhas: unknown[]) => void

function GraficoBarras({ dados, fmt, abrir }: { dados: Ponto[]; fmt: (v: number | null) => string; abrir: Abrir }) {
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  return (
    <div className="g-barras">
      {dados.map((p) => (
        <button key={p.chave} className="g-barra" onClick={() => abrir(p.rotulo, p.linhas)} title={`${p.rotulo}: ${fmt(p.valor)} · ${p.linhas.length} registro(s). Clique para ver.`}>
          <span className="g-rotulo">{p.rotulo}</span>
          <span className="g-trilho"><span style={{ width: `${((p.valor ?? 0) / max) * 100}%` }} /></span>
          <span className="g-valor">{fmt(p.valor)}</span>
        </button>
      ))}
    </div>
  )
}

function GraficoColunas({ dados, fmt, abrir }: { dados: Ponto[]; fmt: (v: number | null) => string; abrir: Abrir }) {
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  const passo = Math.ceil(dados.length / 10)
  return (
    <div className="g-colunas-area">
      <span className="g-max">{fmt(max)}</span>
      <div className="g-colunas">
        {dados.map((p, i) => (
          <button key={p.chave} className="g-coluna" onClick={() => abrir(p.rotulo, p.linhas)} title={`${p.rotulo}: ${fmt(p.valor)} · ${p.linhas.length} registro(s)`}>
            <span className="g-coluna-barra" style={{ height: `${Math.max(1.5, ((p.valor ?? 0) / max) * 100)}%` }} />
            <span className="g-coluna-rotulo">{i % passo === 0 ? p.rotulo : ''}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function GraficoRosca({ dados, fmt, abrir }: { dados: Ponto[]; fmt: (v: number | null) => string; abrir: Abrir }) {
  const total = dados.reduce((s, p) => s + Math.max(0, p.valor ?? 0), 0)
  const R = 42, r = 27
  let ang = -Math.PI / 2
  const arcos = dados.map((p) => {
    const frac = total ? Math.max(0, p.valor ?? 0) / total : 0
    const a0 = ang, a1 = ang + frac * Math.PI * 2
    ang = a1
    if (frac <= 0) return null
    const gap = dados.filter((x) => (x.valor ?? 0) > 0).length > 1 ? 0.025 : 0
    const s = a0 + gap / 2, e = Math.max(s + 0.001, a1 - gap / 2)
    const grande = e - s > Math.PI ? 1 : 0
    const pt = (rad: number, a: number) => `${50 + rad * Math.cos(a)} ${50 + rad * Math.sin(a)}`
    const d = frac >= 0.999 ? `M ${pt(R, 0)} A ${R} ${R} 0 1 1 ${pt(R, Math.PI)} A ${R} ${R} 0 1 1 ${pt(R, 0)} M ${pt(r, 0)} A ${r} ${r} 0 1 0 ${pt(r, Math.PI)} A ${r} ${r} 0 1 0 ${pt(r, 0)} Z`
      : `M ${pt(R, s)} A ${R} ${R} 0 ${grande} 1 ${pt(R, e)} L ${pt(r, e)} A ${r} ${r} 0 ${grande} 0 ${pt(r, s)} Z`
    return { p, d, frac }
  })
  return (
    <div className="g-rosca">
      <svg viewBox="0 0 100 100" role="img" aria-label="Gráfico de rosca">
        {arcos.map((a) => a && (
          <path key={a.p.chave} d={a.d} fill={a.p.cor} fillRule="evenodd" className="g-fatia" onClick={() => abrir(a.p.rotulo, a.p.linhas)}>
            <title>{`${a.p.rotulo}: ${fmt(a.p.valor)} (${Math.round(a.frac * 100)}%)`}</title>
          </path>
        ))}
        <text x="50" y="49" textAnchor="middle" className="g-rosca-total">{fmt(total)}</text>
        <text x="50" y="60" textAnchor="middle" className="g-rosca-sub">total</text>
      </svg>
      <ul className="g-legenda">
        {dados.map((p) => (
          <li key={p.chave}><button onClick={() => abrir(p.rotulo, p.linhas)}><span className="g-amostra" style={{ background: p.cor }} /><span className="g-leg-nome">{p.rotulo}</span><span className="g-leg-valor">{fmt(p.valor)}</span><span className="g-leg-pct">{total ? Math.round((Math.max(0, p.valor ?? 0) / total) * 100) : 0}%</span></button></li>
        ))}
      </ul>
    </div>
  )
}

function GraficoLinha({ dados, fmt, abrir }: { dados: Ponto[]; fmt: (v: number | null) => string; abrir: Abrir }) {
  const [foco, setFoco] = useState<number | null>(null)
  const W = 600, H = 170, P = 8
  const max = Math.max(1, ...dados.map((p) => p.valor ?? 0))
  const x = (i: number) => P + (dados.length <= 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (dados.length - 1))
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const linha = dados.map((p, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(p.valor ?? 0)}`).join(' ')
  const area = `${linha} L ${x(dados.length - 1)} ${H - P} L ${x(0)} ${H - P} Z`
  const f = foco !== null ? dados[foco] : null
  return (
    <div className="g-linha">
      <div className="g-linha-topo"><span className="mini">máx. {fmt(max)}</span>{f && <span className="g-dica"><strong>{f.rotulo}</strong> {fmt(f.valor)}</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseLeave={() => setFoco(null)} role="img" aria-label="Gráfico de linha">
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="g-base" />
        <path d={area} className="g-area" />
        <path d={linha} className="g-traco" vectorEffect="non-scaling-stroke" />
        {foco !== null && <line x1={x(foco)} x2={x(foco)} y1={P} y2={H - P} className="g-mira" vectorEffect="non-scaling-stroke" />}
        {dados.map((p, i) => (
          <rect key={p.chave} x={x(i) - (W - 2 * P) / Math.max(1, dados.length - 1) / 2} y={0} width={(W - 2 * P) / Math.max(1, dados.length - 1)} height={H} fill="transparent" onMouseEnter={() => setFoco(i)} onClick={() => abrir(p.rotulo, p.linhas)} style={{ cursor: 'pointer' }} />
        ))}
      </svg>
      <div className="g-linha-eixo"><span>{dados[0]?.rotulo}</span><span>{dados[Math.floor(dados.length / 2)]?.rotulo}</span><span>{dados[dados.length - 1]?.rotulo}</span></div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Fila de trabalho: cartões com o que a pessoa pode assumir e resolver
// ---------------------------------------------------------------------
function FilaTrabalho({ t, linhas, colunas, limite, verTodos }: { t: TabelaMeta; linhas: unknown[]; colunas: string[]; limite: number; verTodos: () => void }) {
  const ctx = useContexto()
  const { rota, abrir, responsavel } = useAcoesRegistro()
  if (!ctx) return null
  if (linhas.length === 0) return <div className="fila-vazia"><span aria-hidden="true">✓</span>Nada na fila.</div>
  const detalhes = colunas.map((c) => campoMeta(t, c)).filter((c): c is CampoMeta => !!c && campoVisivel(ctx, c)).slice(1, 4)
  return (
    <div className="fila-trabalho">
      <span className="fila-total">{linhas.length} {linhas.length === 1 ? 'item' : 'itens'}</span>
      {linhas.slice(0, limite).map((r) => {
        const resp = responsavel(t, r)
        const abrivel = !!rota(t, r)
        return (
          <div key={(r as { id: string }).id} className={`cartao-fila ${abrivel ? 'clicavel' : ''}`} onClick={() => abrir(t, r)} role={abrivel ? 'button' : undefined} tabIndex={abrivel ? 0 : undefined} onKeyDown={(e) => e.key === 'Enter' && abrir(t, r)}>
            <strong>{t.titulo(r, ctx.banco)}</strong>
            <span className="mini">{detalhes.map((c) => valorCelula(ctx, c, r)).filter((v) => v !== '—').join(' · ')}</span>
            <div className="cartao-fila-rodape">
              {resp && (resp.id ? <Tag cor={resp.sou ? 'verde' : 'cinza'}>{resp.sou ? 'Com você' : resp.nome}</Tag> : <Tag cor="ambar">Sem responsável</Tag>)}
              <BotoesAcao tabela={t} registro={r} />
            </div>
          </div>
        )
      })}
      {linhas.length > limite && <button className="link" onClick={verTodos}>Ver todos ({linhas.length})</button>}
    </div>
  )
}

// ---------------------------------------------------------------------
// Um componente do painel
// ---------------------------------------------------------------------
export function ConteudoComponente({ comp, abrir }: { comp: ComponentePainel; abrir: (titulo: string, t: TabelaMeta, linhas: unknown[], colunas: string[]) => void }) {
  const { banco } = useDados()
  const ctx = useContexto()
  const ex = banco.exibicoes.find((e) => e.id === comp.exibicaoId)
  if (!ctx) return null
  if (!ex) return <div className="comp-vazio">A exibição deste componente foi apagada.</div>
  const res = executar(ex, ctx)
  const t = res.tabela
  if (res.semAcesso) return <div className="comp-vazio">Você não tem acesso a {t.plural.toLowerCase()}.</div>
  const medida = comp.campoValor ? campoMeta(t, comp.campoValor) : undefined
  const fmt = (v: number | null) => formatarMedida(v, medida, comp.agregacao)
  const abrirGrupo: Abrir = (titulo, linhas) => abrir(`${comp.titulo}: ${titulo}`, t, linhas, ex.colunas)

  if (comp.visual === 'numero') {
    const v = agregar(res.linhas, comp.agregacao, medida, ctx)
    return (
      <button className="comp-numero" onClick={() => abrir(comp.titulo, t, res.linhas, ex.colunas)}>
        <span className="comp-numero-valor">{fmt(v)}</span>
        <span className="mini">{comp.agregacao === 'contagem' ? `${t.plural.toLowerCase()}${ex.nome !== comp.titulo ? ` · ${ex.nome}` : ''}` : `${NOME_AGREGACAO[comp.agregacao].toLowerCase()} de ${medida?.nome.toLowerCase()} · ${res.linhas.length} registro${res.linhas.length === 1 ? '' : 's'}`}</span>
      </button>
    )
  }
  if (comp.visual === 'fila') {
    return <FilaTrabalho t={t} linhas={res.linhas} colunas={ex.colunas} limite={comp.limite ?? 6} verTodos={() => abrir(comp.titulo, t, res.linhas, ex.colunas)} />
  }
  if (comp.visual === 'lista') {
    const limite = comp.limite ?? 5
    return (
      <div className="comp-lista">
        <GradeResultados tabela={t} linhas={res.linhas} colunas={ex.colunas.slice(0, comp.largura >= 3 ? 7 : comp.largura === 2 ? 5 : 3)} limite={limite} vazio="Nada aqui. Tudo em dia." interativa />
        {res.linhas.length > limite && <button className="link" onClick={() => abrir(comp.titulo, t, res.linhas, ex.colunas)}>Ver todos ({res.linhas.length})</button>}
      </div>
    )
  }
  const dados = pontos(comp, t, res.linhas, ctx)
  if (!comp.agruparPor) return <div className="comp-vazio">Escolha por qual campo agrupar.</div>
  if (dados.length === 0) return <div className="comp-vazio">{res.linhas.length === 0 ? 'Nenhum registro.' : 'Campo restrito para você.'}</div>
  if (comp.visual === 'barras') return <GraficoBarras dados={dados} fmt={fmt} abrir={abrirGrupo} />
  if (comp.visual === 'colunas') return <GraficoColunas dados={dados} fmt={fmt} abrir={abrirGrupo} />
  if (comp.visual === 'rosca') return <GraficoRosca dados={dados} fmt={fmt} abrir={abrirGrupo} />
  return <GraficoLinha dados={dados} fmt={fmt} abrir={abrirGrupo} />
}

// ---------------------------------------------------------------------
// Configurar um componente
// ---------------------------------------------------------------------
function ConfigComponente({ inicial, colunas, onSalvar, onFechar }: { inicial: ComponentePainel; colunas: number; onSalvar: (c: ComponentePainel) => void; onFechar: () => void }) {
  const { banco } = useDados()
  const ctx = useContexto()
  const { exibicoes, tabelasLiberadas } = usePersonalizacao()
  const [c, setC] = useState<ComponentePainel>(inicial)
  const [novaEx, setNovaEx] = useState(false)
  const ex = banco.exibicoes.find((e) => e.id === c.exibicaoId)
  const t = ex ? tabelaMeta(ex.tabela) : undefined
  const visual = VISUAIS.find((v) => v.id === c.visual)!
  const ok = (x: CampoMeta) => ctx && podeLerCampo(ctx, x)
  const agrupaveis = t?.campos.filter((x) => ok(x) && (c.visual === 'linha' ? x.tipo === 'data' : ['opcao', 'referencia', 'booleano', 'texto', 'data', 'numero'].includes(x.tipo))) ?? []
  const numericos = t?.campos.filter((x) => ok(x) && (x.tipo === 'numero' || x.tipo === 'moeda')) ?? []
  const campoAgr = t && c.agruparPor ? campoMeta(t, c.agruparPor) : undefined
  const porTabela = tabelasLiberadas.map((tb) => ({ tb, lista: exibicoes.filter((e) => e.tabela === tb.id) })).filter((g) => g.lista.length)

  function escolherEx(id: string) {
    const e = banco.exibicoes.find((x) => x.id === id)
    const tb = e ? tabelaMeta(e.tabela) : undefined
    setC({ ...c, exibicaoId: id, agruparPor: tb?.campos.find((x) => x.id === c.agruparPor) ? c.agruparPor : undefined, campoValor: tb?.campos.find((x) => x.id === c.campoValor) ? c.campoValor : undefined, agregacao: tb?.campos.find((x) => x.id === c.campoValor) ? c.agregacao : 'contagem', titulo: c.titulo || e?.nome || '' })
  }
  function escolherVisual(v: TipoVisual) {
    const precisa = VISUAIS.find((x) => x.id === v)!.agrupa
    let agruparPor = precisa ? c.agruparPor : undefined
    if (v === 'linha' && t && (!campoAgr || campoAgr.tipo !== 'data')) agruparPor = t.campos.find((x) => x.tipo === 'data')?.id
    setC({ ...c, visual: v, agruparPor, periodo: v === 'linha' ? c.periodo ?? 'dia' : c.periodo })
  }
  const pronto = !!ex && (!visual.agrupa || !!c.agruparPor) && (c.agregacao === 'contagem' || !!c.campoValor)

  return (
    <div className="config-componente">
      <div className="form-coluna">
        <label className="campo">Título<input value={c.titulo} onChange={(e) => setC({ ...c, titulo: e.target.value })} placeholder="Ex.: Faturas vencidas por cliente" /></label>
        <div className="campo">Exibição (de onde vêm os dados)
          <div className="form-linha">
            <select value={c.exibicaoId ?? ''} onChange={(e) => escolherEx(e.target.value)} aria-label="Exibição">
              <option value="">Escolher…</option>
              {porTabela.map((g) => <optgroup key={g.tb.id} label={g.tb.plural}>{g.lista.map((e) => <option key={e.id} value={e.id}>{e.nome}{e.sistema ? '' : ' (minha)'}</option>)}</optgroup>)}
            </select>
            <button type="button" className="secundario" onClick={() => setNovaEx(true)}>+ Nova exibição</button>
          </div>
        </div>
        <div className="campo">Visualização
          <div className="escolha-visual">
            {VISUAIS.map((v) => <button key={v.id} type="button" className={c.visual === v.id ? 'ativo' : ''} onClick={() => escolherVisual(v.id)}><span aria-hidden="true">{v.icone}</span>{v.nome}</button>)}
          </div>
        </div>
        {t && visual.agrupa && (
          <div className="form-linha">
            <label className="campo">Agrupar por
              <select value={c.agruparPor ?? ''} onChange={(e) => setC({ ...c, agruparPor: e.target.value || undefined })}>
                <option value="">Escolher campo…</option>
                {agrupaveis.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
            </label>
            {campoAgr?.tipo === 'data' && <label className="campo">Período<select value={c.periodo ?? 'mes'} onChange={(e) => setC({ ...c, periodo: e.target.value as ComponentePainel['periodo'] })}><option value="dia">Por dia</option><option value="semana">Por semana</option><option value="mes">Por mês</option></select></label>}
          </div>
        )}
        {t && c.visual !== 'lista' && c.visual !== 'fila' && (
          <div className="form-linha">
            <label className="campo">Calcular
              <select value={c.agregacao} onChange={(e) => { const a = e.target.value as Agregacao; setC({ ...c, agregacao: a, campoValor: a === 'contagem' ? undefined : c.campoValor ?? numericos[0]?.id }) }}>
                {(Object.keys(NOME_AGREGACAO) as Agregacao[]).filter((a) => a === 'contagem' || numericos.length).map((a) => <option key={a} value={a}>{NOME_AGREGACAO[a]}{a === 'contagem' ? ' de registros' : ''}</option>)}
              </select>
            </label>
            {c.agregacao !== 'contagem' && <label className="campo">de<select value={c.campoValor ?? ''} onChange={(e) => setC({ ...c, campoValor: e.target.value })}>{numericos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
          </div>
        )}
        {(c.visual === 'lista' || c.visual === 'fila') && <label className="campo curto">Itens<select value={c.limite ?? 5} onChange={(e) => setC({ ...c, limite: Number(e.target.value) })}>{[3, 5, 8, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
        <div className="campo">Largura
          <Segmentado rotulo="Largura" opcoes={([1, 2, 3, 4] as const).filter((n) => n <= colunas).map((n) => ({ valor: n, nome: n === colunas ? 'Inteira' : `${n} coluna${n > 1 ? 's' : ''}` }))} valor={Math.min(c.largura, colunas) as ComponentePainel['largura']} onChange={(v) => setC({ ...c, largura: v })} />
        </div>
        <div className="form-linha espaco-topo">
          <button disabled={!pronto} onClick={() => onSalvar({ ...c, titulo: c.titulo.trim() || ex?.nome || 'Sem título' })}>Aplicar</button>
          <button className="secundario" onClick={onFechar}>Cancelar</button>
        </div>
      </div>
      <div className="config-previa">
        <span className="mini">Prévia</span>
        <div className="cartao-comp">
          <div className="comp-topo"><strong>{c.titulo || ex?.nome || 'Sem título'}</strong></div>
          {pronto ? <ConteudoComponente comp={c} abrir={() => {}} /> : <div className="comp-vazio">Escolha a exibição{visual.agrupa ? ' e o agrupamento' : ''}.</div>}
        </div>
        {ex && <p className="mini">Dados: <strong>{ex.nome}</strong> ({tabelaMeta(ex.tabela)?.plural})</p>}
      </div>
      <GavetaEditorExibicao aberta={novaEx} tabelaInicial={t?.id} onFechar={() => setNovaEx(false)} onSalvar={(e: Exibicao) => escolherEx(e.id)} />
    </div>
  )
}

// ---------------------------------------------------------------------
// Prévia de formato (mini grade)
// ---------------------------------------------------------------------
function MiniFormato({ f }: { f: (typeof FORMATOS)[number] }) {
  return (
    <div className="mini-formato" style={{ gridTemplateColumns: `repeat(${f.colunas}, 1fr)` }}>
      {(f.slots.length ? f.slots : Array.from({ length: f.colunas * 2 }, () => ({ visual: 'branco' as const, largura: 1 as const }))).map((s, i) => (
        <span key={i} className={`mini-slot ${s.visual}`} style={{ gridColumn: `span ${s.largura}` }} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------
// Painel (seletor + grade de componentes + edição)
// ---------------------------------------------------------------------
export function PainelApp({ app, abrirId, compacto }: { app: AppId | 'geral'; abrirId?: string; compacto?: boolean }) {
  const { banco, usuario, alterar } = useDados()
  const acesso = useAcesso()
  const { podePublicar, visivel, podeEditar } = usePersonalizacao()
  const lista = banco.paineis.filter((p) => visivel(p) && (app === 'geral' ? p.app === 'geral' || acesso.temApp(p.app as AppId) : p.app === app))
  const salvo = usuario ? localStorage.getItem(chavePref(usuario.id, app)) : null
  const padrao = lista.find((p) => p.app === app && p.sistema) ?? lista[0]
  const [selId, setSelId] = useState<string | undefined>(abrirId ?? (salvo && lista.some((p) => p.id === salvo) ? salvo : padrao?.id))
  const [menu, setMenu] = useState(false)
  const [rascunho, setRascunho] = useState<Painel | null>(null)
  const [config, setConfig] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)
  const [registros, setRegistros] = useState<{ titulo: string; t: TabelaMeta; linhas: unknown[]; colunas: string[] } | null>(null)
  const atual = lista.find((p) => p.id === selId) ?? padrao
  const p = rascunho ?? atual

  useEffect(() => { if (abrirId) setSelId(abrirId) }, [abrirId])
  const escolher = (id: string) => { setSelId(id); setMenu(false); setRascunho(null); if (usuario) localStorage.setItem(chavePref(usuario.id, app), id) }

  if (!p) return <Aviso>Nenhum painel disponível ainda.</Aviso>
  const editavel = podeEditar(p)

  function salvar() {
    if (!rascunho) return
    const final = { ...rascunho, nome: rascunho.nome.trim() || 'Sem nome', atualizadoEm: new Date().toISOString() }
    alterar((b) => ({ ...b, paineis: b.paineis.some((x) => x.id === final.id) ? b.paineis.map((x) => (x.id === final.id ? final : x)) : [...b.paineis, final] }), 'Painel salvo', `${final.nome} · ${NOME_APP(final.app)}${final.sistema ? ' · para todos' : ' · pessoal'}`, EMPRESA_PRINCIPAL)
    setRascunho(null)
    escolher(final.id)
  }
  function duplicar() {
    const copia: Painel = { ...p!, id: novoId('pn'), nome: `${p!.nome} (minha cópia)`, sistema: false, donoId: usuario?.id, componentes: p!.componentes.map((c) => ({ ...c, id: novoId('cp') })) }
    setRascunho(copia)
  }
  function apagar() {
    if (!confirm(`Apagar o painel “${p!.nome}”?`)) return
    alterar((b) => ({ ...b, paineis: b.paineis.filter((x) => x.id !== p!.id) }), 'Painel apagado', p!.nome, EMPRESA_PRINCIPAL)
    escolher(padrao?.id ?? '')
  }
  const mexer = (f: (cs: ComponentePainel[]) => ComponentePainel[]) => rascunho && setRascunho({ ...rascunho, componentes: f(rascunho.componentes) })
  const mover = (i: number, d: number) => mexer((cs) => { const l = [...cs]; const j = i + d; if (j < 0 || j >= l.length) return l; [l[i], l[j]] = [l[j], l[i]]; return l })
  const compConfig = rascunho?.componentes.find((c) => c.id === config)

  // Agrupa a lista do seletor por lugar (Início / cada aplicativo)
  const grupos = [...new Set(lista.map((x) => x.app))].map((a) => ({ app: a, itens: lista.filter((x) => x.app === a) }))
  // Fora da edição, blocos de tabelas que a pessoa não pode ler ficam escondidos
  const liberado = (c: ComponentePainel) => { const e = banco.exibicoes.find((x) => x.id === c.exibicaoId); const t = e && tabelaMeta(e.tabela); return !t || acesso.nivel(t.acesso, 'ler') > 0 }
  const componentes = rascunho ? p.componentes : p.componentes.filter((c) => c.exibicaoId && liberado(c))
  const escondidos = rascunho ? 0 : p.componentes.filter((c) => c.exibicaoId && !liberado(c)).length

  return (
    <div className={`painel-app ${rascunho ? 'editando' : ''}`}>
      <div className="painel-barra">
        {rascunho ? (
          <div className="painel-nome-edicao">
            <input value={rascunho.nome} onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })} aria-label="Nome do painel" />
            <Segmentado rotulo="Colunas" opcoes={[{ valor: 2, nome: '2 colunas' }, { valor: 3, nome: '3 colunas' }, { valor: 4, nome: '4 colunas' }]} valor={rascunho.colunas} onChange={(v) => setRascunho({ ...rascunho, colunas: v as Painel['colunas'], componentes: rascunho.componentes.map((c) => ({ ...c, largura: Math.min(c.largura, v) as ComponentePainel['largura'] })) })} />
            {podePublicar && <label className="check-inline"><input type="checkbox" checked={rascunho.sistema} onChange={(e) => setRascunho({ ...rascunho, sistema: e.target.checked, donoId: e.target.checked ? undefined : usuario?.id })} /> Para todos da LN</label>}
          </div>
        ) : (
          <div className="seletor-painel">
            <button className="botao-seletor" onClick={() => setMenu(!menu)} aria-expanded={menu}>
              <span className="linha-principal"><span className="mini">{NOME_APP(p.app)} · {p.sistema ? 'painel do sistema' : 'meu painel'}</span><strong>{p.nome}</strong></span>
              <span aria-hidden="true">▾</span>
            </button>
            {menu && (
              <>
                <div className="fundo-invisivel" onClick={() => setMenu(false)} />
                <div className="menu-paineis">
                  {grupos.map((g) => (
                    <div key={g.app}>
                      <span className="menu-grupo">{NOME_APP(g.app)}</span>
                      {g.itens.map((x) => (
                        <button key={x.id} className={x.id === p.id ? 'ativo' : ''} onClick={() => escolher(x.id)}>
                          <span className="linha-principal"><strong>{x.nome}</strong><span className="mini">{x.componentes.filter((c) => c.exibicaoId).length} componentes{x.descricao ? ` · ${x.descricao}` : ''}</span></span>
                          {!x.sistema && <Tag cor="azul">Meu</Tag>}
                        </button>
                      ))}
                    </div>
                  ))}
                  <button className="menu-novo" onClick={() => { setMenu(false); setNovo(true) }}>+ Criar painel…</button>
                </div>
              </>
            )}
          </div>
        )}
        <div className="acoes-linha">
          {rascunho ? (
            <>
              <button className="secundario" onClick={() => { const c: ComponentePainel = { id: novoId('cp'), titulo: '', visual: 'barras', agregacao: 'contagem', largura: 1 }; setRascunho({ ...rascunho, componentes: [...rascunho.componentes, c] }); setConfig(c.id) }}>+ Componente</button>
              <button onClick={salvar}>Salvar painel</button>
              <button className="secundario" onClick={() => setRascunho(null)}>Cancelar</button>
            </>
          ) : (
            <>
              <button className="secundario" onClick={() => setNovo(true)}>+ Novo painel</button>
              {editavel && <button className="secundario" onClick={() => setRascunho(structuredClone(p))}>Editar</button>}
              <button className="secundario" onClick={duplicar} title="Fazer uma cópia sua para mudar à vontade">Duplicar</button>
              {editavel && !PAINEIS_BASE.includes(p.id) && <button className="texto" onClick={apagar}>Apagar</button>}
            </>
          )}
        </div>
      </div>
      {!compacto && p.descricao && !rascunho && <p className="mini painel-descricao">{p.descricao}</p>}
      {escondidos > 0 && <p className="mini painel-descricao">{escondidos} bloco{escondidos > 1 ? 's' : ''} deste painel {escondidos > 1 ? 'ficam escondidos' : 'fica escondido'} porque {escondidos > 1 ? 'usam tabelas' : 'usa uma tabela'} que você não tem acesso.</p>}
      {rascunho && <Aviso>Modo de edição: clique em ⚙ para escolher a exibição e o gráfico de cada bloco, use as setas para mudar a ordem e os botões de largura para ajustar o tamanho.</Aviso>}

      <div className="grade-painel" style={{ gridTemplateColumns: `repeat(${p.colunas}, minmax(0, 1fr))` }}>
        {componentes.map((c, i) => (
          <section key={c.id} className={`cartao-comp visual-${c.visual}`} style={{ gridColumn: `span ${Math.min(c.largura, p.colunas)}` }}>
            <div className="comp-topo">
              <strong>{c.titulo || 'Bloco vazio'}</strong>
              {rascunho && (
                <span className="comp-ferramentas">
                  <button className="texto" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Mover para antes">◀</button>
                  <button className="texto" onClick={() => mover(i, 1)} disabled={i === componentes.length - 1} aria-label="Mover para depois">▶</button>
                  <button className="texto" onClick={() => mexer((cs) => cs.map((x) => (x.id === c.id ? { ...x, largura: Math.max(1, x.largura - 1) as ComponentePainel['largura'] } : x)))} aria-label="Mais estreito">−</button>
                  <button className="texto" onClick={() => mexer((cs) => cs.map((x) => (x.id === c.id ? { ...x, largura: Math.min(p.colunas, x.largura + 1) as ComponentePainel['largura'] } : x)))} aria-label="Mais largo">+</button>
                  <button className="texto" onClick={() => setConfig(c.id)} aria-label="Configurar">⚙</button>
                  <button className="texto" onClick={() => mexer((cs) => cs.filter((x) => x.id !== c.id))} aria-label="Tirar bloco">✕</button>
                </span>
              )}
            </div>
            {c.exibicaoId ? <ConteudoComponente comp={c} abrir={(titulo, t, linhas, colunas) => setRegistros({ titulo, t, linhas, colunas })} /> : (
              <button className="comp-reservado" onClick={() => setConfig(c.id)}>
                <span aria-hidden="true">{VISUAIS.find((v) => v.id === c.visual)?.icone}</span>
                + Escolher o que mostrar
              </button>
            )}
          </section>
        ))}
        {rascunho && componentes.length === 0 && <div className="comp-reservado largo" style={{ gridColumn: `span ${p.colunas}` }}>Painel vazio. Use “+ Componente”.</div>}
      </div>

      <Gaveta aberta={!!compConfig} titulo="Configurar bloco" sub="Escolha a exibição e como mostrar os dados" onFechar={() => setConfig(null)} largura={980}>
        {compConfig && rascunho && <ConfigComponente key={compConfig.id} inicial={compConfig} colunas={rascunho.colunas} onFechar={() => setConfig(null)} onSalvar={(n) => { mexer((cs) => cs.map((x) => (x.id === n.id ? n : x))); setConfig(null) }} />}
      </Gaveta>
      <GavetaRegistros titulo={registros?.titulo ?? ''} tabela={registros?.t} linhas={registros?.linhas ?? []} colunas={registros?.colunas ?? []} onFechar={() => setRegistros(null)} />
      <NovoPainel aberto={novo} appInicial={app} onFechar={() => setNovo(false)} onCriar={(n) => { setNovo(false); setRascunho(n) }} />
    </div>
  )
}

export function NovoPainel({ aberto, appInicial, onFechar, onCriar }: { aberto: boolean; appInicial: AppId | 'geral'; onFechar: () => void; onCriar: (p: Painel) => void }) {
  const { usuario } = useDados()
  const acesso = useAcesso()
  const { podePublicar } = usePersonalizacao()
  const [nome, setNome] = useState('')
  const [app, setApp] = useState<Painel['app']>(appInicial)
  const [formato, setFormato] = useState<FormatoPainel>('visao4')
  const [sistema, setSistema] = useState(false)
  const apps = acesso.appsDisponiveis()
  const f = FORMATOS.find((x) => x.id === formato)!
  function criar() {
    onCriar({
      id: novoId('pn'), nome: nome.trim() || `Novo painel ${f.nome.toLowerCase()}`, app, formato, colunas: f.colunas, sistema, donoId: sistema ? undefined : usuario?.id, atualizadoEm: '',
      componentes: f.slots.map((s) => ({ id: novoId('cp'), titulo: '', visual: s.visual, largura: s.largura, agregacao: 'contagem' as const })),
    })
    setNome('')
  }
  return (
    <Gaveta aberta={aberto} titulo="Novo painel" sub="Escolha um formato. Depois, cada bloco recebe uma exibição e um gráfico." onFechar={onFechar} largura={820}>
      <div className="form-coluna">
        <div className="form-linha">
          <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Cobrança da semana" autoFocus /></label>
          <label className="campo">Onde fica
            <select value={app} onChange={(e) => setApp(e.target.value as Painel['app'])}>
              <option value="geral">Início (painel principal)</option>
              {apps.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </label>
        </div>
        <div className="campo">Formato
          <div className="grade-formatos">
            {FORMATOS.map((x) => (
              <button key={x.id} type="button" className={`cartao-formato ${formato === x.id ? 'ativo' : ''}`} onClick={() => setFormato(x.id)}>
                <MiniFormato f={x} />
                <strong>{x.nome}</strong>
                <span className="mini">{x.descricao}</span>
              </button>
            ))}
          </div>
        </div>
        {podePublicar && <label className="check-inline"><input type="checkbox" checked={sistema} onChange={(e) => setSistema(e.target.checked)} /> Publicar para todos da LN (cada um vê só o que pode)</label>}
        <button onClick={criar}>Criar e montar</button>
      </div>
    </Gaveta>
  )
}

// Área "Painéis" de cada aplicativo
export function PaineisDoApp({ app, abrirId }: { app: AppId; abrirId?: string }) {
  const info = APPS.find((a) => a.id === app)!
  return (
    <>
      <Cabecalho titulo={`Painéis · ${info.nome}`} sub="Escolha um painel pronto, crie o seu ou duplique um para ajustar" />
      <PainelApp key={app} app={app} abrirId={abrirId} />
    </>
  )
}
