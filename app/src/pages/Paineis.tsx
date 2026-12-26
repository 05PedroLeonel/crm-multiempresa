import { useEffect, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { APPS, type AppId } from '../lib/acessos'
import { campoMeta, tabelaMeta, type CampoMeta, type TabelaMeta } from '../lib/metadados'
import { executar, agregar, agrupar, formatarMedida, podeLerCampo, NOME_AGREGACAO, type Contexto } from '../lib/exibicoes'
import { Aviso, Cabecalho, Gaveta, Segmentado, Tag } from '../components/ui'
import { CORES, COR_OUTROS, GraficoBarras, GraficoColunas, GraficoLinha, GraficoRosca, type Ponto } from '../components/graficos'
import { COMPORTAMENTO } from '../lib/acoes'
import { irPara } from './Clientes'
import { EMPRESA_PRINCIPAL } from '../data/base'
import { nomeEquipe } from '../lib/areas'
import type { Personalizavel } from '../lib/regras'
import { COM_SOLICITANTE, emAberto } from '../lib/chamados'
import { COR_EQUIPE_HEX } from '../lib/formato'
import { BotoesAcao, GavetaRegistros, GavetaEditorExibicao, GradeResultados, QuemVe, TagQuemVe, useAcoesRegistro, useContexto, usePersonalizacao } from './Exibicoes'
import { valorCelula, campoVisivel } from '../lib/exibicoes'
import type { Agregacao, ComponentePainel, Exibicao, FormatoPainel, Painel, TipoVisual } from '../types'

const MAX_GRUPOS = 7

type Slot = { visual: TipoVisual; largura: ComponentePainel['largura'] }
export const FORMATOS: { id: FormatoPainel; nome: string; descricao: string; colunas: Painel['colunas']; slots: Slot[] }[] = [
  { id: 'fila', nome: 'Fila de trabalho', descricao: '4 filas lado a lado para assumir e resolver, com números em cima', colunas: 4, slots: [{ visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }, { visual: 'fila', largura: 1 }] },
  { id: 'visao4', nome: 'Visão geral', descricao: '4 colunas: números no topo, dois gráficos e uma lista larga', colunas: 4, slots: [{ visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'numero', largura: 1 }, { visual: 'colunas', largura: 2 }, { visual: 'rosca', largura: 2 }, { visual: 'lista', largura: 4 }] },
  { id: 'regular3', nome: '3 colunas', descricao: 'Três gráficos lado a lado e três listas embaixo', colunas: 3, slots: [{ visual: 'barras', largura: 1 }, { visual: 'colunas', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }] },
  { id: 'destaque3', nome: 'Destaque', descricao: '3 colunas com um gráfico grande em evidência', colunas: 3, slots: [{ visual: 'linha', largura: 2 }, { visual: 'numero', largura: 1 }, { visual: 'barras', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }] },
  { id: 'duas2', nome: '2 colunas', descricao: 'Quatro blocos grandes, bom para telas menores', colunas: 2, slots: [{ visual: 'colunas', largura: 1 }, { visual: 'rosca', largura: 1 }, { visual: 'lista', largura: 1 }, { visual: 'lista', largura: 1 }] },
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

const NOME_APP = (a: AppId) => APPS.find((x) => x.id === a)?.nome ?? a
// O último painel que a pessoa abriu em cada aplicativo (só neste navegador)
const chavePref = (u: string, app: string) => `crm-ln-painel-${u}-${app}`
function lerPreferido(u: string, app: string) { try { return localStorage.getItem(chavePref(u, app)) } catch { return null } }
function guardarPreferido(u: string, app: string, id: string) { try { localStorage.setItem(chavePref(u, app), id) } catch { /* sem armazenamento */ } }
const TODAS = 'todas'
const PAINEIS_BASE = ['pn-vendas', 'pn-marketing', 'pn-atendimento', 'pn-contratos', 'pn-financeiro', 'pn-ia', 'pn-vendas-fila', 'pn-mkt-fila', 'pn-at-fila', 'pn-ct-fila', 'pn-fin-fila', 'pn-ia-fila']

// ---------------------------------------------------------------------
// Dos registros para os pontos do gráfico
// ---------------------------------------------------------------------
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

// ---------------------------------------------------------------------
// Fila de trabalho: cartões com o que a pessoa pode assumir e resolver
// ---------------------------------------------------------------------
function FilaTrabalho({ t, linhas, colunas, limite, verTodos, mostrarEquipe }: { t: TabelaMeta; linhas: unknown[]; colunas: string[]; limite: number; verTodos: () => void; mostrarEquipe?: boolean }) {
  const ctx = useContexto()
  const { rota, abrir, responsavel } = useAcoesRegistro()
  if (!ctx) return null
  if (linhas.length === 0) return <div className="fila-vazia"><span aria-hidden="true">✓</span>Nada na fila.</div>
  // Quem está com o item já aparece na etiqueta de baixo; número, data e dinheiro levam o nome do campo junto
  const dono = COMPORTAMENTO[t.id]?.responsavel
  const detalhes = colunas.slice(1).filter((c) => c !== dono).map((c) => campoMeta(t, c)).filter((c): c is CampoMeta => !!c && campoVisivel(ctx, c)).slice(0, 3)
  const texto = (c: CampoMeta, r: unknown) => { const v = valorCelula(ctx, c, r); return v === '—' ? '' : ['numero', 'moeda', 'data'].includes(c.tipo) || c.id.startsWith('sla') ? `${c.nome}: ${v}` : v }
  return (
    <div className="fila-trabalho">
      <span className="fila-total">{linhas.length} {linhas.length === 1 ? 'item' : 'itens'}</span>
      {linhas.slice(0, limite).map((r) => {
        const resp = responsavel(t, r)
        const abrivel = !!rota(t, r)
        const alerta = t.alerta?.(r, ctx.banco)
        const fila = mostrarEquipe ? (r as { equipeId?: string }).equipeId : undefined
        return (
          <div key={(r as { id: string }).id} className={`cartao-fila ${abrivel ? 'clicavel' : ''}`} onClick={() => abrir(t, r)} role={abrivel ? 'button' : undefined} tabIndex={abrivel ? 0 : undefined} onKeyDown={(e) => e.key === 'Enter' && abrir(t, r)}>
            <strong>{t.titulo(r, ctx.banco)}</strong>
            <span className="mini">{[...detalhes.map((c) => texto(c, r)), fila && nomeEquipe(ctx.banco, fila)].filter(Boolean).join(' · ')}</span>
            <div className="cartao-fila-rodape">
              <span className="linha-tags">
                {resp && (resp.id ? <Tag cor={resp.sou ? 'verde' : 'cinza'}>{resp.sou ? 'Com você' : resp.nome}</Tag> : <Tag cor="ambar">Sem responsável</Tag>)}
                {alerta && <Tag cor="vermelho">{alerta}</Tag>}
              </span>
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
export function ConteudoComponente({ comp, abrir, equipes, mostrarEquipe }: { comp: ComponentePainel; abrir: (titulo: string, t: TabelaMeta, linhas: unknown[], colunas: string[]) => void; equipes?: string[]; mostrarEquipe?: boolean }) {
  const { banco } = useDados()
  const ctx = useContexto()
  const ex = banco.exibicoes.find((e) => e.id === comp.exibicaoId)
  if (!ctx) return null
  if (!ex) return <div className="comp-vazio">A exibição deste componente foi apagada.</div>
  const res = executar(ex, ctx)
  const t = res.tabela
  // Equipe escolhida ao lado do painel: vale para todo bloco cuja tabela tem dono ou fila
  if (equipes && t.daEquipe) res.linhas = res.linhas.filter((r) => equipes.some((e) => t.daEquipe!(r, banco, e)))
  if (res.semAcesso) return <div className="comp-vazio">Você não tem acesso a {t.plural.toLowerCase()}.</div>
  const medida = comp.campoValor ? campoMeta(t, comp.campoValor) : undefined
  const fmt = (v: number | null) => formatarMedida(v, medida, comp.agregacao)
  const abrirGrupo = (p: Ponto) => abrir(`${comp.titulo}: ${p.rotulo}`, t, p.linhas ?? [], ex.colunas)

  if (comp.visual === 'numero') {
    const v = agregar(res.linhas, comp.agregacao, medida, ctx)
    // Média, menor e maior de nada não é zero
    const semValor = !!medida && ['media', 'minimo', 'maximo'].includes(comp.agregacao) && !res.linhas.some((r) => { const x = medida.ler(r, banco); return x !== undefined && x !== null && x !== '' })
    return (
      <button className="comp-numero" onClick={() => abrir(comp.titulo, t, res.linhas, ex.colunas)}>
        <span className="comp-numero-valor">{semValor ? '—' : fmt(v)}</span>
        <span className="mini">{comp.agregacao === 'contagem' ? ex.descricao ?? t.plural : `${NOME_AGREGACAO[comp.agregacao].toLowerCase()} de ${medida?.nome.toLowerCase()} · ${res.linhas.length} registro${res.linhas.length === 1 ? '' : 's'}`}</span>
      </button>
    )
  }
  if (comp.visual === 'fila') {
    return <FilaTrabalho t={t} linhas={res.linhas} colunas={ex.colunas} limite={comp.limite ?? 6} mostrarEquipe={mostrarEquipe} verTodos={() => abrir(comp.titulo, t, res.linhas, ex.colunas)} />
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
  const { exibicoes, tabelasLiberadas, podeCriar } = usePersonalizacao()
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
              {porTabela.map((g) => <optgroup key={g.tb.id} label={g.tb.plural}>{g.lista.map((e) => <option key={e.id} value={e.id}>{e.nome}{e.sistema ? '' : e.equipeId ? ' (da equipe)' : ' (minha)'}</option>)}</optgroup>)}
            </select>
            {podeCriar && <button type="button" className="secundario" onClick={() => setNovaEx(true)}>+ Nova exibição</button>}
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
// Equipe ao lado do painel. Só entra na lista a equipe que a pessoa pode ver, então
// quem é do atendimento normal não chega na fila do suporte técnico, e vice-versa.
function SeletorEquipe({ app, valor, onChange }: { app: AppId; valor: string; onChange: (id: string) => void }) {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const [aberto, setAberto] = useState(false)
  const [recuo, setRecuo] = useState(0) // em tela estreita o menu volta para a esquerda para caber
  const equipes = acesso.equipesDoApp(app)
  if (!equipes.length || banco.equipes.filter((e) => e.fila?.app === app).length < 2) return null
  const ponto = (id?: string) => { const e = equipes.find((x) => x.id === id); return e ? <span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[e.cor] }} /> : <span className="marca-cor pequena varias" /> }
  const nomeTodas = equipes.every((e) => usuario?.equipes.includes(e.id)) ? 'Minhas equipes' : 'Todas as equipes'
  const atual = equipes.find((e) => e.id === valor)
  const resumo = (id?: string) => {
    const l = banco.chamados.filter((c) => emAberto(c) && (id ? c.equipeId === id : equipes.some((e) => e.id === c.equipeId)))
    const livres = l.filter((c) => !c.responsavelId && !COM_SOLICITANTE.includes(c.status)).length
    return l.length === 0 ? 'Nada em aberto' : `${l.length} em aberto, ${livres === 0 ? 'nenhum esperando atendimento' : `${livres} esperando atendimento`}`
  }
  const dentro = <><span className="linha-principal"><span className="mini">Equipe</span><strong>{ponto(atual?.id)}{atual?.nome ?? nomeTodas}</strong></span></>
  if (equipes.length === 1) return <div className="botao-seletor equipe fixo" title="Você vê a fila da sua equipe">{dentro}</div>
  const escolher = (id: string) => { setAberto(false); onChange(id) }
  return (
    <div className="seletor-painel">
      <button className="botao-seletor equipe" onClick={(e) => { setRecuo(Math.min(0, window.innerWidth - 14 - Math.min(420, window.innerWidth * 0.92) - e.currentTarget.getBoundingClientRect().left)); setAberto(!aberto) }} aria-expanded={aberto} aria-label={`Equipe: ${atual?.nome ?? nomeTodas}`}>{dentro}<span aria-hidden="true">▾</span></button>
      {aberto && (
        <>
          <div className="fundo-invisivel" onClick={() => setAberto(false)} />
          <div className="menu-paineis" style={{ left: recuo }}>
            {[{ id: TODAS, nome: nomeTodas }, ...equipes].map((e) => (
              <button key={e.id} className={(atual?.id ?? TODAS) === e.id ? 'ativo' : ''} onClick={() => escolher(e.id)}>
                <span className="linha-principal"><strong>{ponto(e.id)}{e.nome}</strong><span className="mini">{resumo(e.id === TODAS ? undefined : e.id)}</span></span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function PainelApp({ app, abrirId }: { app: AppId; abrirId?: string }) {
  const { banco, usuario, alterar } = useDados()
  const acesso = useAcesso()
  const { podeCriar, podeApagar, visivel, podeEditar } = usePersonalizacao()
  const lista = banco.paineis.filter((p) => visivel(p) && p.app === app)
  const salvo = usuario ? lerPreferido(usuario.id, app) : null
  const padrao = lista.find((p) => p.sistema) ?? lista[0]
  const [selId, setSelId] = useState<string | undefined>(abrirId ?? (salvo && lista.some((p) => p.id === salvo) ? salvo : padrao?.id))
  const [menu, setMenu] = useState(false)
  const [rascunho, setRascunho] = useState<Painel | null>(null)
  const [config, setConfig] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)
  const [registros, setRegistros] = useState<{ titulo: string; t: TabelaMeta; linhas: unknown[]; colunas: string[] } | null>(null)
  const atual = lista.find((p) => p.id === selId) ?? padrao
  const p = rascunho ?? atual
  // Equipe escolhida (guardada neste navegador). Se a pessoa sair da equipe, volta para todas as dela.
  const equipes = acesso.equipesDoApp(app)
  const [equipeSel, setEquipeSel] = useState<string>(() => (usuario && lerPreferido(usuario.id, `${app}-equipe`)) || TODAS)
  const doApp = banco.equipes.filter((e) => e.fila?.app === app).length
  const temEscolha = doApp > 1 // com uma equipe só no aplicativo, não há o que separar
  const equipe = !temEscolha ? undefined : equipes.length === 1 ? equipes[0].id : equipes.find((e) => e.id === equipeSel)?.id
  // Uma equipe escolhida, ou as que a pessoa vê. Quem vê todas não precisa de filtro.
  const filtroEquipes = equipe ? [equipe] : temEscolha && equipes.length > 0 && equipes.length < doApp ? equipes.map((e) => e.id) : undefined
  const escolherEquipe = (id: string) => { setEquipeSel(id); if (usuario) guardarPreferido(usuario.id, `${app}-equipe`, id) }

  useEffect(() => { if (abrirId) setSelId(abrirId) }, [abrirId])
  const escolher = (id: string) => { setSelId(id); setMenu(false); setRascunho(null); if (usuario) guardarPreferido(usuario.id, app, id) }

  if (!p) return <Aviso>Nenhum painel disponível ainda.</Aviso>
  const editavel = podeEditar(p)

  function salvar() {
    if (!rascunho) return
    const final = { ...rascunho, nome: rascunho.nome.trim() || 'Sem nome', atualizadoEm: new Date().toISOString() }
    const salvou = alterar((b) => ({ ...b, paineis: b.paineis.some((x) => x.id === final.id) ? b.paineis.map((x) => (x.id === final.id ? final : x)) : [...b.paineis, final] }), 'Painel salvo', `${final.nome} · ${NOME_APP(final.app)}${final.sistema ? ' · para todos' : final.equipeId ? ` · para a equipe ${nomeEquipe(banco, final.equipeId)}` : ' · pessoal'}`, EMPRESA_PRINCIPAL)
    if (!salvou) return
    setRascunho(null)
    // Painel criado para outro aplicativo: vai até ele
    if (final.app !== app) { if (usuario) guardarPreferido(usuario.id, final.app, final.id); irPara(`${final.app}/paineis/${final.id}`) } else escolher(final.id)
  }
  function duplicar() {
    const copia: Painel = { ...p!, id: novoId('pn'), nome: `${p!.nome} (minha cópia)`, sistema: false, donoId: usuario?.id, equipeId: undefined, componentes: p!.componentes.map((c) => ({ ...c, id: novoId('cp') })) }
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
            <QuemVe x={rascunho} p={banco.paineis.some((x) => x.id === rascunho.id) ? 'editar' : 'criar'} onChange={(m) => setRascunho({ ...rascunho, ...m })} />
          </div>
        ) : (
          <div className="seletores">
          <div className="seletor-painel">
            <button className="botao-seletor" onClick={() => setMenu(!menu)} aria-expanded={menu}>
              <span className="linha-principal"><span className="mini">{p.sistema ? 'Painel do sistema' : p.equipeId ? 'Painel da equipe' : 'Meu painel'}</span><strong>{p.nome}</strong></span>
              <span aria-hidden="true">▾</span>
            </button>
            {menu && (
              <>
                <div className="fundo-invisivel" onClick={() => setMenu(false)} />
                <div className="menu-paineis">
                  {lista.map((x) => (
                    <button key={x.id} className={x.id === p.id ? 'ativo' : ''} onClick={() => escolher(x.id)}>
                      <span className="linha-principal"><strong>{x.nome}</strong><span className="mini">{x.descricao || `${x.componentes.filter((c) => c.exibicaoId).length} blocos`}</span></span>
                      <TagQuemVe x={x} />
                    </button>
                  ))}
                  {podeCriar && <button className="menu-novo" onClick={() => { setMenu(false); setNovo(true) }}>+ Criar painel…</button>}
                </div>
              </>
            )}
          </div>
          <SeletorEquipe app={app} valor={equipe ?? TODAS} onChange={escolherEquipe} />
          </div>
        )}
        <div className="acoes-linha">
          {rascunho ? (
            <>
              <button className="secundario" onClick={() => { const c: ComponentePainel = { id: novoId('cp'), titulo: '', visual: 'fila', agregacao: 'contagem', largura: 1 }; setRascunho({ ...rascunho, componentes: [...rascunho.componentes, c] }); setConfig(c.id) }}>+ Bloco</button>
              <button onClick={salvar}>Salvar painel</button>
              <button className="secundario" onClick={() => setRascunho(null)}>Cancelar</button>
            </>
          ) : (
            <>
              {podeCriar && <button className="secundario" onClick={() => setNovo(true)}>+ Novo painel</button>}
              {editavel && <button className="secundario" onClick={() => setRascunho(structuredClone(p))}>Editar</button>}
              {podeCriar && <button className="secundario" onClick={duplicar} title="Fazer uma cópia sua para mudar à vontade">Duplicar</button>}
              {podeApagar(p) && !PAINEIS_BASE.includes(p.id) && <button className="texto" onClick={apagar}>Apagar</button>}
            </>
          )}
        </div>
      </div>
      {p.descricao && !rascunho && <p className="mini painel-descricao">{p.descricao}</p>}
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
            {c.exibicaoId ? <ConteudoComponente comp={c} equipes={rascunho ? undefined : filtroEquipes} mostrarEquipe={temEscolha && !equipe} abrir={(titulo, t, linhas, colunas) => setRegistros({ titulo, t, linhas, colunas })} /> : (
              <button className="comp-reservado" onClick={() => setConfig(c.id)}>
                <span aria-hidden="true">{VISUAIS.find((v) => v.id === c.visual)?.icone}</span>
                + Escolher o que mostrar
              </button>
            )}
          </section>
        ))}
        {rascunho && componentes.length === 0 && <div className="comp-reservado largo" style={{ gridColumn: `span ${p.colunas}` }}>Painel vazio. Use “+ Bloco”.</div>}
      </div>

      <Gaveta aberta={!!compConfig} titulo="Configurar bloco" sub="Escolha a exibição e como mostrar os dados" onFechar={() => setConfig(null)} largura={980}>
        {compConfig && rascunho && <ConfigComponente key={compConfig.id} inicial={compConfig} colunas={rascunho.colunas} onFechar={() => setConfig(null)} onSalvar={(n) => { mexer((cs) => cs.map((x) => (x.id === n.id ? n : x))); setConfig(null) }} />}
      </Gaveta>
      <GavetaRegistros titulo={registros?.titulo ?? ''} tabela={registros?.t} linhas={registros?.linhas ?? []} colunas={registros?.colunas ?? []} onFechar={() => setRegistros(null)} />
      <NovoPainel aberto={novo} appInicial={app} onFechar={() => setNovo(false)} onCriar={(n) => { setNovo(false); setRascunho(n) }} />
    </div>
  )
}

export function NovoPainel({ aberto, appInicial, onFechar, onCriar }: { aberto: boolean; appInicial: AppId; onFechar: () => void; onCriar: (p: Painel) => void }) {
  const { usuario } = useDados()
  const acesso = useAcesso()
  const [nome, setNome] = useState('')
  const [app, setApp] = useState<AppId>(appInicial)
  const [formato, setFormato] = useState<FormatoPainel>('fila')
  const [quem, setQuem] = useState<Personalizavel>({ sistema: false, donoId: usuario?.id })
  const apps = acesso.appsDisponiveis().filter((a) => a.areas.some((x) => x.id === 'paineis'))
  const f = FORMATOS.find((x) => x.id === formato)!
  function criar() {
    onCriar({
      id: novoId('pn'), nome: nome.trim() || `Novo painel ${f.nome.toLowerCase()}`, app, formato, colunas: f.colunas, ...quem, atualizadoEm: '',
      componentes: f.slots.map((s) => ({ id: novoId('cp'), titulo: '', visual: s.visual, largura: s.largura, agregacao: 'contagem' as const })),
    })
    setNome('')
  }
  return (
    <Gaveta aberta={aberto} titulo="Novo painel" sub="Escolha um formato. Depois, cada bloco recebe uma exibição e um gráfico." onFechar={onFechar} largura={820}>
      <div className="form-coluna">
        <div className="form-linha">
          <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Cobrança da semana" autoFocus /></label>
          <label className="campo">Em qual aplicativo
            <select value={app} onChange={(e) => setApp(e.target.value as AppId)}>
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
        <QuemVe x={quem} p="criar" onChange={setQuem} />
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
      <Cabecalho titulo={`Painéis · ${info.nome}`} sub="Chamados, ocorrências e outros itens que as pessoas desta área assumem e resolvem" />
      <PainelApp key={app} app={app} abrirId={abrirId} />
    </>
  )
}
