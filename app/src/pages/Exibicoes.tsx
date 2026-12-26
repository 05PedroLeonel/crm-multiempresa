import { useMemo, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { TABELAS_META, campoMeta, tabelaMeta, NOME_TIPO_CAMPO, type CampoMeta, type TabelaMeta } from '../lib/metadados'
import { OPERADORES, operadorInfo, executar, valorCelula, campoVisivel, filtroVazio, contarCondicoes, opcoesVisiveis, type Contexto } from '../lib/exibicoes'
import { Aviso, Gaveta, Segmentado, Tag } from '../components/ui'
import { EMPRESA_PRINCIPAL, dia } from '../data/base'
import type { Condicao, Exibicao, GrupoFiltro } from '../types'
import { COMPORTAMENTO, nomeAcao, type AcaoRegistro } from '../lib/acoes'
import type { AppId } from '../lib/acessos'
import { irPara } from './Clientes'
import { abrirChamado, abrirProblema, nomeEquipe } from '../lib/areas'
import type { Personalizavel } from '../lib/regras'

// ---------------------------------------------------------------------
// Contexto do usuário para rodar exibições
// ---------------------------------------------------------------------
export function useContexto(): Contexto | null {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  return useMemo(() => (usuario ? { banco, usuario, campo: acesso.campo, nivel: acesso.nivel, filtrar: acesso.filtrar } : null), [banco, usuario, acesso])
}

export function usePersonalizacao() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const soMeu = { sistema: false, donoId: usuario?.id }
  const podeCriar = acesso.podePersonalizar('criar', soMeu)
  const visivel = acesso.vePersonalizado
  const podeEditar = (x: Personalizavel) => acesso.podePersonalizar('editar', x)
  const podeApagar = (x: Personalizavel) => acesso.podePersonalizar('apagar', x)
  const tabelasLiberadas = TABELAS_META.filter((t) => acesso.nivel(t.acesso, 'ler') > 0)
  const exibicoes = banco.exibicoes.filter(visivel)
  return { podeCriar, visivel, podeEditar, podeApagar, tabelasLiberadas, exibicoes }
}

// Etiqueta de quem vê: do sistema, da equipe ou só da pessoa
export function TagQuemVe({ x, meu = 'Meu', sistema }: { x: Personalizavel; meu?: string; sistema?: string }) {
  const { banco } = useDados()
  if (x.sistema) return sistema ? <Tag cor="roxo">{sistema}</Tag> : null
  return x.equipeId ? <Tag cor="teal">{nomeEquipe(banco, x.equipeId)}</Tag> : <Tag cor="azul">{meu}</Tag>
}

// Quem vê a exibição ou o painel. Só mostra o que o nível de "Personalização do sistema" da pessoa deixa.
export function QuemVe({ x, p, onChange }: { x: Personalizavel; p: 'criar' | 'editar'; onChange: (m: Personalizavel) => void }) {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const equipes = banco.equipes.filter((e) => acesso.podePersonalizar(p, { sistema: false, equipeId: e.id }) && (usuario?.admin || usuario?.equipes.includes(e.id)))
  const todos = acesso.podePersonalizar(p, { sistema: true })
  if (!equipes.length && !todos) return null
  return (
    <label className="campo curto-quem">Quem vê
      <select value={x.sistema ? 'todos' : x.equipeId ?? 'eu'} onChange={(e) => { const v = e.target.value; onChange(v === 'todos' ? { sistema: true, donoId: undefined, equipeId: undefined } : { sistema: false, donoId: usuario?.id, equipeId: v === 'eu' ? undefined : v }) }}>
        <option value="eu">Só eu</option>
        {equipes.map((e) => <option key={e.id} value={e.id}>Equipe {e.nome}</option>)}
        {todos && <option value="todos">Todos da LN</option>}
      </select>
    </label>
  )
}

// ---------------------------------------------------------------------
// Ações sobre registros (abrir, assumir, resolver…), sempre conferindo o acesso
// ---------------------------------------------------------------------
export function useAcoesRegistro() {
  const { banco, usuario, operar } = useDados()
  const acesso = useAcesso()
  const acoesDe = (t: TabelaMeta, r: unknown): AcaoRegistro[] => {
    const c = COMPORTAMENTO[t.id]
    if (!c || !usuario) return []
    return c.acoes.filter((a) => a.disponivel(r, usuario) && (a.permitido ? a.permitido(acesso, r) : acesso.pode(a.tabela, a.privilegio, r as { id: string })))
  }
  // Para onde o clique leva. null = a pessoa não tem o aplicativo daquele registro.
  const rota = (t: TabelaMeta, r: unknown) => {
    const c = COMPORTAMENTO[t.id]
    if (c?.abrirAqui) return acesso.pode(t.acesso, 'ler', r as { id: string }) ? 'aqui' : null
    let destino = c?.abrir?.(r)
    if (!destino) return null
    if (t.id === 'contas' && !acesso.temApp('atendimento')) destino = destino.replace('atendimento/clientes', 'vendas/contas')
    if (['conversas', 'agendamentos'].includes(t.id) && !acesso.temApp('ia')) destino = destino.replace('ia/', 'atendimento/')
    return acesso.temApp(destino.split('/')[0] as AppId) ? destino : null
  }
  const abrir = (t: TabelaMeta, r: unknown) => { const d = rota(t, r); const id = (r as { id: string }).id; if (d === 'aqui') (COMPORTAMENTO[t.id].abrirAqui === 'problema' ? abrirProblema : abrirChamado)(id); else if (d) irPara(d) }
  const executar = (a: AcaoRegistro, t: TabelaMeta, r: unknown) => {
    if (!usuario) return
    if (a.soAbre) return abrir(t, r)
    const titulo = t.titulo(r, banco)
    operar('acaoPainel', { tabela: t.id, acao: a.id, id: (r as { id: string }).id }, a.auditoria, `${t.nome}: ${titulo}`, ((r as { contaId?: string }).contaId) ?? EMPRESA_PRINCIPAL)
  }
  const responsavel = (t: TabelaMeta, r: unknown) => {
    const campo = COMPORTAMENTO[t.id]?.responsavel
    const id = campo ? (r as Record<string, string | undefined>)[campo] : undefined
    return campo ? { id, nome: id ? banco.membros.find((m) => m.id === id)?.nome : undefined, sou: id === usuario?.id } : null
  }
  return { acoesDe, rota, executar, responsavel, abrir }
}

export function BotoesAcao({ tabela, registro, compacto }: { tabela: TabelaMeta; registro: unknown; compacto?: boolean }) {
  const { acoesDe, executar } = useAcoesRegistro()
  const acoes = acoesDe(tabela, registro)
  if (!acoes.length) return null
  return (
    <span className="botoes-acao" onClick={(e) => e.stopPropagation()}>
      {acoes.slice(0, compacto ? 2 : 3).map((a) => <button key={a.id} className={a.principal ? 'pequeno' : 'secundario pequeno'} onClick={() => executar(a, tabela, registro)}>{nomeAcao(a, registro)}</button>)}
    </span>
  )
}

// ---------------------------------------------------------------------
// Grade de resultados de uma exibição
// ---------------------------------------------------------------------
export function GradeResultados({ tabela, linhas, colunas, limite = 200, vazio = 'Nenhum registro atende aos filtros.', interativa }: { tabela: TabelaMeta; linhas: unknown[]; colunas: string[]; limite?: number; vazio?: string; interativa?: boolean }) {
  const ctx = useContexto()
  const { rota, abrir, acoesDe } = useAcoesRegistro()
  if (!ctx) return null
  const cols = colunas.map((c) => campoMeta(tabela, c)).filter((c): c is CampoMeta => !!c && campoVisivel(ctx, c))
  if (interativa) { const atuais = tabela.linhas(ctx.banco) as { id: string }[]; linhas = linhas.map((r) => atuais.find((x) => x.id === (r as { id: string }).id) ?? r) }
  if (linhas.length === 0) return <div className="vazio-grande">{vazio}</div>
  return (
    <div className="grade-rolagem">
      <table className="grade-exibicao">
        <thead><tr>{cols.length === 0 ? <th>{tabela.nome}</th> : cols.map((c) => <th key={c.id} className={c.tipo === 'moeda' || c.tipo === 'numero' ? 'num' : ''}>{c.nome}</th>)}{interativa && linhas.some((r) => acoesDe(tabela, r).length) && <th />}</tr></thead>
        <tbody>
          {linhas.slice(0, limite).map((r, i) => (
            <tr key={i} className={interativa && rota(tabela, r) ? 'clicavel' : ''} onClick={interativa ? () => abrir(tabela, r) : undefined} title={interativa && rota(tabela, r) ? 'Abrir' : undefined}>
              {cols.length === 0 ? <td>{tabela.titulo(r, ctx.banco)}</td> : cols.map((c) => <td key={c.id} className={c.tipo === 'moeda' || c.tipo === 'numero' ? 'num' : ''}>{valorCelula(ctx, c, r)}</td>)}
              {interativa && linhas.some((x) => acoesDe(tabela, x).length) && <td className="td-acoes"><BotoesAcao tabela={tabela} registro={r} compacto /></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {linhas.length > limite && <p className="mini">Mostrando {limite} de {linhas.length}.</p>}
    </div>
  )
}

export function GavetaRegistros({ titulo, sub, tabela, linhas, colunas, onFechar }: { titulo: string; sub?: string; tabela?: TabelaMeta; linhas: unknown[]; colunas: string[]; onFechar: () => void }) {
  return (
    <Gaveta aberta={!!tabela} titulo={titulo} sub={sub ?? `${linhas.length} registro${linhas.length === 1 ? '' : 's'}`} onFechar={onFechar} largura={860}>
      {tabela && <GradeResultados tabela={tabela} linhas={linhas} colunas={colunas} interativa />}
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Construtor de filtros (grupos E/OU com condições)
// ---------------------------------------------------------------------
function valorPadrao(c: CampoMeta, op: Condicao['operador']): Condicao['valor'] {
  const info = operadorInfo(c.tipo, op)
  if (info.valor === 'lista') return []
  if (info.valor === 'dias') return 30
  if (info.valor === 'nenhum') return undefined
  if (c.tipo === 'data') return dia(0)
  if (c.tipo === 'numero' || c.tipo === 'moeda') return 0
  return ''
}

function LinhaCondicao({ cond, tabela, campos, mudar, tirar }: { cond: Condicao; tabela: TabelaMeta; campos: CampoMeta[]; mudar: (c: Condicao) => void; tirar: () => void }) {
  const ctx = useContexto()
  const c = campoMeta(tabela, cond.campo)
  if (!c || !ctx) return null
  const info = operadorInfo(c.tipo, cond.operador)
  const lista = Array.isArray(cond.valor) ? cond.valor : []
  const tipoInput = c.tipo === 'data' ? 'date' : c.tipo === 'numero' || c.tipo === 'moeda' ? 'number' : 'text'
  return (
    <div className="condicao">
      <select value={cond.campo} aria-label="Campo" onChange={(e) => { const n = campoMeta(tabela, e.target.value)!; const op = OPERADORES[n.tipo][0].id; mudar({ ...cond, campo: n.id, operador: op, valor: valorPadrao(n, op), valor2: undefined }) }}>
        {campos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
      </select>
      <select value={cond.operador} aria-label="Operador" onChange={(e) => { const op = e.target.value as Condicao['operador']; const nova = operadorInfo(c.tipo, op).valor; mudar({ ...cond, operador: op, valor: nova === info.valor ? cond.valor : valorPadrao(c, op), valor2: undefined }) }}>
        {OPERADORES[c.tipo].map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </select>
      <div className="condicao-valor">
        {info.valor === 'um' && <input type={tipoInput} value={String(cond.valor ?? '')} aria-label="Valor" onChange={(e) => mudar({ ...cond, valor: tipoInput === 'number' ? Number(e.target.value) : e.target.value })} />}
        {info.valor === 'dois' && <><input type={tipoInput} value={String(cond.valor ?? '')} aria-label="De" onChange={(e) => mudar({ ...cond, valor: tipoInput === 'number' ? Number(e.target.value) : e.target.value })} /><span className="mini">e</span><input type={tipoInput} value={String(cond.valor2 ?? '')} aria-label="Até" onChange={(e) => mudar({ ...cond, valor2: tipoInput === 'number' ? Number(e.target.value) : e.target.value })} /></>}
        {info.valor === 'dias' && <><input type="number" min={0} className="curto" value={Number(cond.valor ?? 0)} aria-label="Dias" onChange={(e) => mudar({ ...cond, valor: Number(e.target.value) })} /><span className="mini">dias</span></>}
        {info.valor === 'lista' && (
          <div className="chips-escolha">
            {opcoesVisiveis(ctx, c).filter((o) => c.ref !== 'contas' || o.valor !== EMPRESA_PRINCIPAL || tabela.id === 'chamados').map((o) => (
              <button key={o.valor} type="button" className={`chip ${lista.includes(o.valor) ? 'ativo' : ''}`} onClick={() => mudar({ ...cond, valor: lista.includes(o.valor) ? lista.filter((x) => x !== o.valor) : [...lista, o.valor] })}>{o.nome}</button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="texto" onClick={tirar} aria-label="Tirar condição">✕</button>
    </div>
  )
}

export function EditorFiltro({ grupo, tabela, campos, mudar, tirar, nivel = 0 }: { grupo: GrupoFiltro; tabela: TabelaMeta; campos: CampoMeta[]; mudar: (g: GrupoFiltro) => void; tirar?: () => void; nivel?: number }) {
  const novaCondicao = (): Condicao => { const c = campos[0]; const op = OPERADORES[c.tipo][0].id; return { tipo: 'condicao', id: novoId('c'), campo: c.id, operador: op, valor: valorPadrao(c, op) } }
  const trocar = (i: number, item: Condicao | GrupoFiltro) => mudar({ ...grupo, itens: grupo.itens.map((x, j) => (j === i ? item : x)) })
  const remover = (i: number) => mudar({ ...grupo, itens: grupo.itens.filter((_, j) => j !== i) })
  return (
    <div className={`grupo-filtro nivel-${nivel}`}>
      <div className="grupo-topo">
        {grupo.itens.length > 1 ? (
          <Segmentado rotulo="Junção" opcoes={[{ valor: 'e', nome: 'Todas (E)' }, { valor: 'ou', nome: 'Qualquer uma (OU)' }]} valor={grupo.juncao} onChange={(v) => mudar({ ...grupo, juncao: v })} />
        ) : <span className="mini">{nivel === 0 ? (grupo.itens.length ? 'Condição' : 'Sem filtro: mostra todos os registros que a pessoa pode ver') : 'Grupo'}</span>}
        {tirar && <button type="button" className="texto" onClick={tirar}>Tirar grupo</button>}
      </div>
      {grupo.itens.map((item, i) => (
        <div key={item.id} className="item-filtro">
          {i > 0 && <span className="juncao">{grupo.juncao === 'e' ? 'E' : 'OU'}</span>}
          {item.tipo === 'grupo'
            ? <EditorFiltro grupo={item} tabela={tabela} campos={campos} nivel={nivel + 1} mudar={(g) => trocar(i, g)} tirar={() => remover(i)} />
            : <LinhaCondicao cond={item} tabela={tabela} campos={campos} mudar={(c) => trocar(i, c)} tirar={() => remover(i)} />}
        </div>
      ))}
      <div className="form-linha">
        <button type="button" className="secundario pequeno" onClick={() => mudar({ ...grupo, itens: [...grupo.itens, novaCondicao()] })}>+ Condição</button>
        {nivel < 2 && <button type="button" className="secundario pequeno" onClick={() => mudar({ ...grupo, itens: [...grupo.itens, { tipo: 'grupo', id: novoId('g'), juncao: grupo.juncao === 'e' ? 'ou' : 'e', itens: [novaCondicao()] }] })}>+ Grupo {grupo.juncao === 'e' ? 'OU' : 'E'}</button>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Editor de exibição (tabela, colunas, filtros, ordem, prévia)
// ---------------------------------------------------------------------
export function EditorExibicao({ inicial, tabelaInicial, onSalvar, onCancelar }: { inicial?: Exibicao; tabelaInicial?: string; onSalvar: (e: Exibicao) => void; onCancelar: () => void }) {
  const { usuario, alterar } = useDados()
  const ctx = useContexto()
  const acesso = useAcesso()
  const { tabelasLiberadas, podeEditar } = usePersonalizacao()
  const editando = !!inicial && podeEditar(inicial)
  const [ex, setEx] = useState<Exibicao>(() => inicial ? { ...inicial, ...(editando ? {} : { id: '', nome: `${inicial.nome} (cópia)`, sistema: false, donoId: usuario?.id, equipeId: undefined }) } : {
    id: '', nome: '', tabela: tabelaInicial ?? tabelasLiberadas[0]?.id ?? 'chamados', colunas: [], filtro: filtroVazio(), sistema: false, donoId: usuario?.id, atualizadaEm: '',
  })
  const tabela = tabelaMeta(ex.tabela)
  if (!ctx || !tabela) return null
  const campos = tabela.campos.filter((c) => campoVisivel(ctx, c) && (!c.sensivel || ctx.campo(c.sensivel) >= 2))
  const colunas = ex.colunas.length ? ex.colunas : tabela.campos.slice(0, 4).map((c) => c.id)
  const res = executar(ex, ctx)
  const mover = (id: string, d: number) => { const l = [...colunas]; const i = l.indexOf(id); const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setEx({ ...ex, colunas: l }) }

  function salvar() {
    if (!ex.nome.trim()) return
    const final: Exibicao = { ...ex, nome: ex.nome.trim(), colunas, id: ex.id || novoId('ex'), atualizadaEm: new Date().toISOString(), donoId: ex.sistema ? undefined : ex.donoId ?? usuario?.id }
    const salvou = alterar((b) => ({ ...b, exibicoes: b.exibicoes.some((x) => x.id === final.id) ? b.exibicoes.map((x) => (x.id === final.id ? final : x)) : [...b.exibicoes, final] }), ex.id ? 'Exibição alterada' : 'Exibição criada', `${final.nome} · ${tabela!.plural}${final.sistema ? ' · para todos' : final.equipeId ? ' · para a equipe' : ' · pessoal'}`, EMPRESA_PRINCIPAL)
    if (salvou) onSalvar(final)
  }

  return (
    <div className="editor-exibicao">
      <div className="editor-exibicao-config">
        {inicial && !editando && <Aviso>Esta exibição é do sistema. Você vai salvar uma cópia sua, que pode mudar à vontade.</Aviso>}
        <label className="campo">Nome<input value={ex.nome} placeholder="Ex.: Faturas vencidas de clientes diretos" onChange={(e) => setEx({ ...ex, nome: e.target.value })} autoFocus /></label>
        <label className="campo">Descrição (opcional)<input value={ex.descricao ?? ''} onChange={(e) => setEx({ ...ex, descricao: e.target.value })} /></label>
        <label className="campo">Tabela
          <select value={ex.tabela} disabled={!!ex.id} onChange={(e) => setEx({ ...ex, tabela: e.target.value, colunas: [], filtro: filtroVazio(), ordem: undefined })}>
            {tabelasLiberadas.map((t) => <option key={t.id} value={t.id}>{t.plural}</option>)}
          </select>
        </label>

        <h3>Filtros</h3>
        <EditorFiltro grupo={ex.filtro} tabela={tabela} campos={campos} mudar={(g) => setEx({ ...ex, filtro: g })} />

        <h3>Colunas</h3>
        <div className="lista-colunas">
          {colunas.map((id, i) => { const c = campoMeta(tabela, id); return c && (
            <div key={id} className="coluna-escolhida">
              <span>{c.nome}</span>
              <span className="acoes-linha">
                <button type="button" className="texto" disabled={i === 0} onClick={() => mover(id, -1)} aria-label="Subir">↑</button>
                <button type="button" className="texto" disabled={i === colunas.length - 1} onClick={() => mover(id, 1)} aria-label="Descer">↓</button>
                <button type="button" className="texto" onClick={() => setEx({ ...ex, colunas: colunas.filter((x) => x !== id) })} aria-label="Tirar coluna">✕</button>
              </span>
            </div>
          ) })}
        </div>
        <select value="" aria-label="Adicionar coluna" onChange={(e) => e.target.value && setEx({ ...ex, colunas: [...colunas, e.target.value] })}>
          <option value="">+ Adicionar coluna…</option>
          {tabela.campos.filter((c) => campoVisivel(ctx, c) && !colunas.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>

        <h3>Ordem</h3>
        <div className="form-linha">
          <select value={ex.ordem?.campo ?? ''} aria-label="Ordenar por" onChange={(e) => setEx({ ...ex, ordem: e.target.value ? { campo: e.target.value, direcao: ex.ordem?.direcao ?? 'asc' } : undefined })}>
            <option value="">Sem ordem definida</option>
            {campos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          {ex.ordem && <Segmentado rotulo="Direção" opcoes={[{ valor: 'asc', nome: 'Crescente' }, { valor: 'desc', nome: 'Decrescente' }]} valor={ex.ordem.direcao} onChange={(v) => setEx({ ...ex, ordem: { ...ex.ordem!, direcao: v } })} />}
        </div>

        <h3>Quem usa</h3>
        <div className="opcoes-publicar">
          {([
            { id: 'eu', nome: 'Só eu', texto: 'Aparece só para você nos painéis', x: { sistema: false, donoId: usuario?.id } },
            ...(usuario?.equipes ?? []).map((id) => ({ id, nome: `Equipe ${nomeEquipe(ctx.banco, id)}`, texto: 'Aparece para quem é dessa equipe', x: { sistema: false, donoId: usuario?.id, equipeId: id } })),
            { id: 'todos', nome: 'Todos da LN', texto: 'Cada pessoa vê só os registros que os acessos dela permitem', x: { sistema: true } },
          ] as { id: string; nome: string; texto: string; x: Personalizavel }[]).map((o) => {
            const livre = acesso.podePersonalizar(ex.id ? 'editar' : 'criar', o.x)
            const marcado = (ex.sistema ? 'todos' : ex.equipeId ?? 'eu') === o.id
            return (
              <label key={o.id} className={`opcao-radio ${livre || marcado ? '' : 'desabilitada'}`}>
                <input type="radio" disabled={!livre && !marcado} checked={marcado} onChange={() => setEx({ ...ex, sistema: o.x.sistema, donoId: o.x.donoId, equipeId: o.x.equipeId })} />
                <span><strong>{o.nome}</strong><span className="mini">{livre || marcado ? o.texto : 'Precisa de um nível maior em “Personalização do sistema”, no Painel de Acessos'}</span></span>
              </label>
            )
          })}
        </div>

        <div className="form-linha espaco-topo">
          <button onClick={salvar} disabled={!ex.nome.trim()}>Salvar exibição</button>
          <button className="secundario" onClick={onCancelar}>Cancelar</button>
        </div>
      </div>
      <div className="editor-exibicao-previa">
        <div className="previa-topo">
          <strong>Prévia</strong>
          <span className="contagem-grande">{res.linhas.length}</span>
          <span className="mini">registro{res.linhas.length === 1 ? '' : 's'} de {tabela.plural.toLowerCase()} · {contarCondicoes(ex.filtro)} condiç{contarCondicoes(ex.filtro) === 1 ? 'ão' : 'ões'}</span>
        </div>
        {res.ignoradas > 0 && <Aviso tom="alerta">{res.ignoradas} condição sobre campo restrito para você foi ignorada.</Aviso>}
        <GradeResultados tabela={tabela} linhas={res.linhas} colunas={colunas} limite={50} />
        <p className="mini">A prévia mostra o que <strong>você</strong> pode ver. Para outra pessoa, a mesma exibição traz só os registros que os acessos dela permitem.</p>
      </div>
    </div>
  )
}

export function GavetaEditorExibicao({ aberta, inicial, tabelaInicial, onFechar, onSalvar }: { aberta: boolean; inicial?: Exibicao; tabelaInicial?: string; onFechar: () => void; onSalvar?: (e: Exibicao) => void }) {
  return (
    <Gaveta aberta={aberta} titulo={inicial ? inicial.nome : 'Nova exibição'} sub="Escolha a tabela, monte os filtros e veja o resultado na hora" onFechar={onFechar} largura={1180}>
      {aberta && <EditorExibicao key={inicial?.id ?? 'nova'} inicial={inicial} tabelaInicial={tabelaInicial} onCancelar={onFechar} onSalvar={(e) => { onSalvar?.(e); onFechar() }} />}
    </Gaveta>
  )
}

export function TagTipoCampo({ tipo }: { tipo: CampoMeta['tipo'] }) {
  const cor = { texto: 'cinza', numero: 'azul', moeda: 'verde', data: 'ambar', opcao: 'roxo', booleano: 'teal', referencia: 'coral' } as const
  return <Tag cor={cor[tipo]}>{NOME_TIPO_CAMPO[tipo]}</Tag>
}
