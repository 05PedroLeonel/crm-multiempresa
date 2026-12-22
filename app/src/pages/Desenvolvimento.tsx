import { useState } from 'react'
import { useDados } from '../lib/store'
import { APPS, CAMPOS, TABELAS } from '../lib/acessos'
import { TABELAS_META, tabelaMeta, type TabelaMeta } from '../lib/metadados'
import { executar, descreverFiltro, contarCondicoes, opcoesVisiveis } from '../lib/exibicoes'
import { dataHora } from '../lib/formato'
import { Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Tag } from '../components/ui'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { GavetaEditorExibicao, GradeResultados, TagQuemVe, TagTipoCampo, useContexto, usePersonalizacao } from './Exibicoes'
import { NovoPainel } from './Paineis'
import { irPara } from './Clientes'
import type { Exibicao, Painel as TPainel } from '../types'

const NOME_APP = (a: string) => APPS.find((x) => x.id === a)?.nome ?? a

export function Desenvolvimento() {
  const [aba, setAba] = useState<'exibicoes' | 'paineis' | 'tabelas'>('exibicoes')
  const { banco } = useDados()
  const { exibicoes, tabelasLiberadas } = usePersonalizacao()
  return (
    <>
      <Cabecalho titulo="Desenvolvimento" sub="Monte exibições (filtros salvos sobre qualquer tabela) e use-as nos painéis de cada aplicativo" />
      <div className="grade-indicadores">
        <Indicador rotulo="Tabelas disponíveis" valor={String(tabelasLiberadas.length)} detalhe={`${tabelasLiberadas.reduce((s, t) => s + t.campos.length, 0)} campos`} />
        <Indicador rotulo="Exibições" valor={String(exibicoes.length)} detalhe={`${exibicoes.filter((e) => e.sistema).length} do sistema · ${exibicoes.filter((e) => !e.sistema).length} pessoais`} />
        <Indicador rotulo="Painéis" valor={String(banco.paineis.length)} detalhe={`${banco.paineis.filter((p) => p.sistema).length} do sistema`} />
      </div>
      <div className="abas grandes" role="tablist">
        {([['exibicoes', 'Exibições'], ['paineis', 'Painéis'], ['tabelas', 'Tabelas e campos']] as const).map(([id, nome]) => (
          <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </div>
      {aba === 'exibicoes' && <ListaExibicoes />}
      {aba === 'paineis' && <ListaPaineis />}
      {aba === 'tabelas' && <TabelasECampos />}
    </>
  )
}

// ---------------------------------------------------------------------
function ListaExibicoes() {
  const { banco, alterar } = useDados()
  const ctx = useContexto()
  const { exibicoes, tabelasLiberadas, podeCriar, podeEditar, podeApagar } = usePersonalizacao()
  const [busca, setBusca] = useState('')
  const [tabela, setTabela] = useState('todas')
  const [quem, setQuem] = useState<'todas' | 'sistema' | 'minhas'>('todas')
  const [editar, setEditar] = useState<Exibicao | 'nova' | null>(null)
  const [ver, setVer] = useState<Exibicao | null>(null)
  if (!ctx) return null
  const lista = exibicoes.filter((e) => (tabela === 'todas' || e.tabela === tabela) && (quem === 'todas' || (quem === 'sistema' ? e.sistema : !e.sistema)) && (e.nome + (e.descricao ?? '')).toLowerCase().includes(busca.toLowerCase()) && tabelasLiberadas.some((t) => t.id === e.tabela))
  const usoEm = (id: string) => banco.paineis.filter((p) => p.componentes.some((c) => c.exibicaoId === id))
  const resVer = ver ? executar(ver, ctx) : null

  function apagar(e: Exibicao) {
    const usos = usoEm(e.id)
    if (!confirm(usos.length ? `“${e.nome}” é usada em ${usos.length} painel(is): ${usos.map((p) => p.nome).join(', ')}. Apagar mesmo assim?` : `Apagar a exibição “${e.nome}”?`)) return
    alterar((b) => ({ ...b, exibicoes: b.exibicoes.filter((x) => x.id !== e.id) }), 'Exibição apagada', e.nome, EMPRESA_PRINCIPAL)
  }

  return (
    <>
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar exibição" />
        <select value={tabela} onChange={(e) => setTabela(e.target.value)} aria-label="Tabela">
          <option value="todas">Todas as tabelas</option>
          {tabelasLiberadas.map((t) => <option key={t.id} value={t.id}>{t.plural}</option>)}
        </select>
        <Segmentado rotulo="Tipo" opcoes={[{ valor: 'todas', nome: 'Todas' }, { valor: 'sistema', nome: 'Do sistema' }, { valor: 'minhas', nome: 'Minhas' }]} valor={quem} onChange={setQuem} />
        {podeCriar && <button onClick={() => setEditar('nova')}>+ Nova exibição</button>}
      </div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhuma exibição.</div> : (
          <table>
            <thead><tr><th>Exibição</th><th>Tabela</th><th>Filtro</th><th className="num">Registros</th><th>Usada em</th><th>Tipo</th><th /></tr></thead>
            <tbody>
              {lista.map((e) => {
                const t = tabelaMeta(e.tabela)
                const n = executar(e, ctx).linhas.length
                const usos = usoEm(e.id)
                return (
                  <tr key={e.id} className="clicavel" onClick={() => setVer(e)}>
                    <td><strong>{e.nome}</strong>{e.descricao && <div className="mini">{e.descricao}</div>}</td>
                    <td>{t?.plural}</td>
                    <td className="mini filtro-frase">{descreverFiltro(e.filtro, t, ctx)}</td>
                    <td className="num">{n}</td>
                    <td className="mini">{usos.length ? `${usos.length} painel${usos.length > 1 ? 'is' : ''}` : '—'}</td>
                    <td><TagQuemVe x={e} meu="Minha" sistema="Sistema" /></td>
                    <td className="nowrap" onClick={(x) => x.stopPropagation()}>
                      {(podeEditar(e) || podeCriar) && <button className="texto" onClick={() => setEditar(e)}>{podeEditar(e) ? 'Editar' : 'Copiar'}</button>}
                      {podeApagar(e) && <button className="texto" onClick={() => apagar(e)}>Apagar</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Painel>
      <GavetaEditorExibicao aberta={!!editar} inicial={editar && editar !== 'nova' ? editar : undefined} onFechar={() => setEditar(null)} />
      <Gaveta aberta={!!ver} titulo={ver?.nome ?? ''} sub={ver ? `${tabelaMeta(ver.tabela)?.plural} · ${contarCondicoes(ver.filtro)} condições · ${resVer?.linhas.length} registros` : ''} onFechar={() => setVer(null)} largura={960}>
        {ver && resVer && (
          <>
            <p className="filtro-frase">{descreverFiltro(ver.filtro, resVer.tabela, ctx)}</p>
            <GradeResultados tabela={resVer.tabela} linhas={resVer.linhas} colunas={ver.colunas} />
            <div className="form-linha espaco-topo"><button className="secundario" disabled={!podeEditar(ver) && !podeCriar} onClick={() => { setEditar(ver); setVer(null) }}>{podeEditar(ver) ? 'Editar filtros' : 'Fazer uma cópia para editar'}</button></div>
          </>
        )}
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
function ListaPaineis() {
  const { banco, alterar } = useDados()
  const { visivel, podeCriar, podeApagar } = usePersonalizacao()
  const [novo, setNovo] = useState(false)
  const lista = banco.paineis.filter(visivel)
  const abrir = (p: TPainel) => irPara(`${p.app}/paineis/${p.id}`)
  return (
    <>
      <div className="barra-filtros"><span className="mini">Cada painel fica na área “Painéis” de um aplicativo. O Início é só resumo.</span>{podeCriar && <button onClick={() => setNovo(true)}>+ Novo painel</button>}</div>
      <Painel className="sem-padding">
        <table>
          <thead><tr><th>Painel</th><th>Aplicativo</th><th className="num">Blocos</th><th>Exibições usadas</th><th>Atualizado</th><th>Tipo</th><th /></tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className="clicavel" onClick={() => abrir(p)}>
                <td><strong>{p.nome}</strong>{p.descricao && <div className="mini">{p.descricao}</div>}</td>
                <td>{NOME_APP(p.app)}</td>
                <td className="num">{p.componentes.filter((c) => c.exibicaoId).length}</td>
                <td className="mini">{[...new Set(p.componentes.map((c) => banco.exibicoes.find((e) => e.id === c.exibicaoId)?.nome).filter(Boolean))].slice(0, 3).join(', ')}</td>
                <td className="mini">{p.atualizadoEm ? dataHora(p.atualizadoEm) : '—'}</td>
                <td><TagQuemVe x={p} sistema="Sistema" /></td>
                <td onClick={(x) => x.stopPropagation()}>{podeApagar(p) && !p.id.startsWith('pn-') && <button className="texto" onClick={() => confirm(`Apagar “${p.nome}”?`) && alterar((b) => ({ ...b, paineis: b.paineis.filter((x) => x.id !== p.id) }), 'Painel apagado', p.nome, EMPRESA_PRINCIPAL)}>Apagar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Painel>
      <NovoPainel aberto={novo} appInicial="ia" onFechar={() => setNovo(false)} onCriar={(p) => {
        setNovo(false)
        const criou = alterar((b) => ({ ...b, paineis: [...b.paineis, { ...p, atualizadoEm: new Date().toISOString() }] }), 'Painel criado', `${p.nome} · ${NOME_APP(p.app)}`, EMPRESA_PRINCIPAL)
        if (criou) irPara(`${p.app}/paineis/${p.id}`)
      }} />
    </>
  )
}

// ---------------------------------------------------------------------
function TabelasECampos() {
  const ctx = useContexto()
  const { tabelasLiberadas } = usePersonalizacao()
  const [aberta, setAberta] = useState<TabelaMeta | null>(null)
  const [busca, setBusca] = useState('')
  if (!ctx) return null
  const porApp = APPS.map((a) => ({ a, tabelas: tabelasLiberadas.filter((t) => t.app === a.id) })).filter((g) => g.tabelas.length)
  const escondidas = TABELAS_META.length - tabelasLiberadas.length
  return (
    <>
      {escondidas > 0 && <p className="mini">{escondidas} tabela(s) não aparecem porque você não tem acesso de leitura a elas.</p>}
      <div className="grade-tabelas">
        {porApp.map(({ a, tabelas }) => (
          <Painel key={a.id} titulo={<span className="linha-pessoa"><span className="app-sigla" style={{ background: a.cor }}>{a.sigla}</span>{a.nome}</span>}>
            <div className="lista-acoes">
              {tabelas.map((t) => (
                <button key={t.id} className="linha-acao" onClick={() => setAberta(t)}>
                  <span className="linha-principal"><strong>{t.plural}</strong><span className="mini">{t.descricao} · {t.campos.length} campos · {executar({ tabela: t.id, filtro: { tipo: 'grupo', id: 'r', juncao: 'e', itens: [] } }, ctx).linhas.length} registros visíveis</span></span>
                  <span className="seta">›</span>
                </button>
              ))}
            </div>
          </Painel>
        ))}
      </div>
      <Gaveta aberta={!!aberta} titulo={aberta?.plural ?? ''} sub={aberta ? `Nome técnico: ${aberta.id} · acesso controlado por “${TABELAS.find((x) => x.id === aberta.acesso)?.nome}”` : ''} onFechar={() => setAberta(null)} largura={900}>
        {aberta && (
          <>
            <Busca valor={busca} onChange={setBusca} placeholder="Buscar campo" />
            <table className="espaco-topo">
              <thead><tr><th>Campo</th><th>Nome técnico</th><th>Tipo</th><th>Valores possíveis</th><th>Segurança</th></tr></thead>
              <tbody>
                {aberta.campos.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase())).map((c) => {
                  const ops = opcoesVisiveis(ctx, c)
                  return (
                    <tr key={c.id}>
                      <td><strong>{c.nome}</strong>{c.calculado && <div className="mini">calculado pelo sistema</div>}</td>
                      <td><code>{c.id}</code></td>
                      <td><TagTipoCampo tipo={c.tipo} /></td>
                      <td className="mini">{c.tipo === 'booleano' ? 'Sim / Não' : ops.length ? `${ops.slice(0, 5).map((o) => o.nome).join(', ')}${ops.length > 5 ? ` e mais ${ops.length - 5}` : ''}` : '—'}</td>
                      <td>{c.sensivel ? <Tag cor="ambar">{CAMPOS.find((x) => x.id === c.sensivel)?.nome}</Tag> : <span className="mini">—</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}
      </Gaveta>
    </>
  )
}
