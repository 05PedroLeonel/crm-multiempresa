import { Fragment, useMemo, useState } from 'react'
import { useAcesso, useDados, novoId, fontesDe, efetivoDe } from '../lib/store'
import {
  APPS, CAMPOS, NIVEIS, NIVEIS_CAMPO, NOME_PRIVILEGIO, PRIVILEGIOS, TABELAS, GRUPOS_TABELAS, ACESSO_VAZIO, ACESSO_TOTAL,
  campoDe, contarAcessos, explicarNivel, nivelDe, origensTabela, mascarar,
  type AcessoCampo, type Acessos, type AppId, type CampoId, type Nivel, type Privilegio, type TabelaId,
} from '../lib/acessos'
import { Aviso, Avatar, Busca, Cabecalho, NivelIcone, Painel, Segmentado, Tag, Vazio, Sensivel } from '../components/ui'
import { COR_EQUIPE_HEX, dataHora, data, NOME_STATUS_CHAMADO } from '../lib/formato'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { ehProtegida } from '../lib/regras'
import { emAberto, mudarChamado, pedidosDeAcesso, resolver } from '../lib/chamados'
import { abrirChamado, ASSUNTO_ACESSO, equipeDeAcesso, NOME_ATENDE, nomeEquipe } from '../lib/areas'
import { LinkDeAcesso } from './MinhaConta'
import { EntregaAcesso } from './EntregaAcesso'
import { irPara } from './Clientes'
import type { CorEquipe, Equipe, FilaEquipe, Membro } from '../types'

// =====================================================================
// Editor de acessos — usado nas equipes e nos acessos individuais
// =====================================================================
interface PropsEditor {
  acessos: Acessos
  onChange?: (a: Acessos) => void
  teto?: Acessos // o máximo que quem está editando pode conceder
  herdado?: Acessos // o que a pessoa já recebe das equipes (só para mostrar)
}

export function EditorAcessos({ acessos, onChange, teto = ACESSO_TOTAL, herdado }: PropsEditor) {
  const editavel = !!onChange
  const [secao, setSecao] = useState<'apps' | 'tabelas' | 'campos'>('apps')
  const c = contarAcessos(acessos)

  const setApp = (app: AppId, ligado: boolean) =>
    onChange?.({ ...acessos, apps: ligado ? [...acessos.apps, app] : acessos.apps.filter((a) => a !== app) })

  const setNivel = (t: TabelaId, p: Privilegio, n: Nivel) =>
    onChange?.({ ...acessos, tabelas: { ...acessos.tabelas, [t]: { ...(acessos.tabelas[t] ?? {}), [p]: n } } })

  const setLinha = (t: TabelaId, n: Nivel) => {
    const privs = TABELAS.find((x) => x.id === t)!.privilegios
    onChange?.({ ...acessos, tabelas: { ...acessos.tabelas, [t]: Object.fromEntries(privs.map((p) => [p, Math.min(n, nivelDe(teto, t, p))])) } })
  }

  // Acesso individual a uma tabela sem o aplicativo onde ela é usada não abre em lugar nenhum
  const temApp = (a: AppId) => acessos.apps.includes(a) || !!herdado?.apps.includes(a)
  const faltaApp = (t: TabelaId) => {
    if (!herdado || !editavel || nivelDe(acessos, t, 'ler') <= nivelDe(herdado, t, 'ler')) return undefined
    const onde = APPS.filter((a) => a.areas.some((x) => x.tabela === t))
    return onde.some((a) => temApp(a.id)) ? undefined : onde.find((a) => teto.apps.includes(a.id)) ?? onde[0]
  }

  const setCampo = (campo: CampoId, n: AcessoCampo) => onChange?.({ ...acessos, campos: { ...acessos.campos, [campo]: n } })

  return (
    <div className="editor">
      <div className="abas" role="tablist">
        <button role="tab" aria-selected={secao === 'apps'} className={secao === 'apps' ? 'ativa' : ''} onClick={() => setSecao('apps')}>Aplicativos <span className="contagem">{c.apps}</span></button>
        <button role="tab" aria-selected={secao === 'tabelas'} className={secao === 'tabelas' ? 'ativa' : ''} onClick={() => setSecao('tabelas')}>Tabelas <span className="contagem">{c.tabelas}</span></button>
        <button role="tab" aria-selected={secao === 'campos'} className={secao === 'campos' ? 'ativa' : ''} onClick={() => setSecao('campos')}>Campos sensíveis <span className="contagem">{c.campos}</span></button>
      </div>

      {secao === 'apps' && (
        <div className="lista-apps">
          {APPS.map((app) => {
            const ligado = acessos.apps.includes(app.id)
            const viaEquipe = herdado?.apps.includes(app.id)
            const permitido = teto.apps.includes(app.id)
            return (
              <label key={app.id} className={`item-app ${ligado ? 'ligado' : ''} ${!editavel || !permitido ? 'travado' : ''}`}>
                <span className="app-sigla" style={{ background: app.cor }}>{app.sigla}</span>
                <span className="item-app-texto">
                  <strong>{app.nome}</strong>
                  <span>{app.descricao}</span>
                  {viaEquipe && !ligado && <span className="mini">Já recebe pela equipe</span>}
                </span>
                <input type="checkbox" className="chave" checked={ligado} disabled={!editavel || (!permitido && !ligado)} onChange={(e) => setApp(app.id, e.target.checked)} aria-label={`Acesso ao ${app.nome}`} />
              </label>
            )
          })}
          <p className="mini">O aplicativo é a porta de entrada. As áreas dele só aparecem se a pessoa também puder ler a tabela correspondente.</p>
        </div>
      )}

      {secao === 'tabelas' && (
        <>
          <div className="legenda-niveis">
            {NIVEIS.map((n) => (
              <span key={n.valor} title={n.explicacao}><NivelIcone nivel={n.valor} /> {n.nome}</span>
            ))}
            {editavel && <span className="mini">Clique no círculo para trocar o nível.</span>}
          </div>
          <p className="mini">Sem o círculo em <strong>Criar</strong>, o botão nem aparece. Em <strong>Atribuir</strong>: Próprio só assume para si, Equipe passa para colegas e para as equipes liberadas em “Fila e envio”, Tudo passa para qualquer pessoa ou equipe. Passe o mouse no círculo para ver o que ele quer dizer.</p>
          <div className="rolagem">
            <table className="matriz-acessos">
              <thead>
                <tr>
                  <th>Tabela</th>
                  {PRIVILEGIOS.map((p) => <th key={p} className="centro">{NOME_PRIVILEGIO[p]}</th>)}
                  {editavel && <th className="centro">Linha toda</th>}
                </tr>
              </thead>
              <tbody>
                {GRUPOS_TABELAS.map((g) => (
                  <Fragment key={g.nome}>
                  <tr className="grupo-tabela"><td colSpan={PRIVILEGIOS.length + (editavel ? 2 : 1)}>{g.nome}</td></tr>
                  {g.tabelas.map((id) => TABELAS.find((x) => x.id === id)!).map((t) => {
                  const falta = faltaApp(t.id)
                  return (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.nome}</strong>
                      <div className="mini">{t.descricao}</div>
                      {falta && <div className="mini neg">Aparece dentro do aplicativo {falta.nome}, que a pessoa ainda não tem.{teto.apps.includes(falta.id) && <> <button className="texto" onClick={() => setApp(falta.id, true)}>Liberar o aplicativo também</button></>}</div>}
                    </td>
                    {PRIVILEGIOS.map((p) => {
                      if (!t.privilegios.includes(p)) return <td key={p} className="centro nao-aplica">—</td>
                      const n = nivelDe(acessos, t.id, p)
                      const h = herdado ? nivelDe(herdado, t.id, p) : 0
                      const max = nivelDe(teto, t.id, p)
                      const prox = ((n + 1) % 4) as Nivel
                      const alvo = (prox > max ? 0 : prox) as Nivel
                      return (
                        <td key={p} className="centro">
                          <button
                            type="button"
                            className="celula-nivel"
                            disabled={!editavel}
                            onClick={() => setNivel(t.id, p, alvo)}
                            title={`${NOME_PRIVILEGIO[p]} em ${t.nome}: ${NIVEIS[n].nome}. ${explicarNivel(t.id, p, n)}${h > n ? ` (a equipe já dá ${NIVEIS[h].nome})` : ''}`}
                            aria-label={`${NOME_PRIVILEGIO[p]} em ${t.nome}: ${NIVEIS[n].nome}`}
                          >
                            <NivelIcone nivel={n} />
                            {h > n && <span className="herdado-ponto" aria-hidden="true" />}
                          </button>
                        </td>
                      )
                    })}
                    {editavel && (
                      <td className="centro">
                        <select aria-label={`Definir a linha ${t.nome}`} value="" onChange={(e) => setLinha(t.id, Number(e.target.value) as Nivel)}>
                          <option value="" disabled>Definir…</option>
                          {NIVEIS.map((n) => <option key={n.valor} value={n.valor}>{n.nome}</option>)}
                        </select>
                      </td>
                    )}
                  </tr>
                  )
                  })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {herdado && <p className="mini"><span className="herdado-ponto inline" /> = a pessoa já recebe um nível maior por uma equipe.</p>}
        </>
      )}

      {secao === 'campos' && (
        <div className="lista-campos">
          <p className="mini">Mesmo com acesso à tabela, estes campos seguem regra própria. Mascarado mostra só o final (ex.: ••••4410).</p>
          {CAMPOS.map((campo) => {
            const n = campoDe(acessos, campo.id)
            const h = herdado ? campoDe(herdado, campo.id) : 0
            return (
              <div key={campo.id} className="linha-campo">
                <div>
                  <strong>{campo.nome}</strong>
                  <div className="mini">{TABELAS.find((t) => t.id === campo.tabela)?.nome} · {campo.porque}{h > n ? ` · a equipe já dá "${NIVEIS_CAMPO[h].nome}"` : ''}</div>
                </div>
                <Segmentado rotulo={campo.nome} opcoes={NIVEIS_CAMPO} valor={n} onChange={editavel ? (v) => setCampo(campo.id, v) : undefined} maximo={campoDe(teto, campo.id)} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Visão só-leitura do acesso final de uma pessoa, com a origem de cada coisa
function AcessoEfetivo({ membro }: { membro: Membro }) {
  const { banco } = useDados()
  const fontes = fontesDe(banco, membro)
  const ef = efetivoDe(banco, membro)
  return (
    <div className="efetivo">
      <Aviso>
        É o que a pessoa realmente consegue fazer: a soma das equipes {membro.equipes.length ? '' : '(nenhuma) '}com os acessos individuais. Vale sempre o maior nível.
        {membro.admin && ' Como é administrador, tem acesso total.'}
      </Aviso>
      <h3>Aplicativos</h3>
      <div className="linha-tags espaco">
        {ef.apps.length ? ef.apps.map((a) => {
          const app = APPS.find((x) => x.id === a)!
          const de = fontes.filter((f) => f.acessos.apps.includes(a)).map((f) => f.origem.nome)
          return <Tag key={a} cor="roxo" title={`Vem de: ${de.join(', ')}`}>{app.nome}</Tag>
        }) : <Vazio>Nenhum aplicativo.</Vazio>}
      </div>
      <h3>Tabelas</h3>
      <div className="rolagem">
        <table className="matriz-acessos">
          <thead><tr><th>Tabela</th>{PRIVILEGIOS.map((p) => <th key={p} className="centro">{NOME_PRIVILEGIO[p]}</th>)}<th>Vem de</th></tr></thead>
          <tbody>
            {GRUPOS_TABELAS.map((g) => (
              <Fragment key={g.nome}>
              <tr className="grupo-tabela"><td colSpan={PRIVILEGIOS.length + 2}>{g.nome}</td></tr>
              {g.tabelas.map((id) => TABELAS.find((x) => x.id === id)!).map((t) => {
              const de = new Set(PRIVILEGIOS.flatMap((p) => origensTabela(fontes, t.id, p).map((o) => o.nome)))
              return (
                <tr key={t.id} className={de.size ? '' : 'apagada'}>
                  <td><strong>{t.nome}</strong></td>
                  {PRIVILEGIOS.map((p) => (
                    <td key={p} className="centro">
                      {t.privilegios.includes(p) ? <span title={origensTabela(fontes, t.id, p).map((o) => `${o.nome}: ${NIVEIS[o.nivel].nome}`).join(' · ') || 'Sem acesso'}><NivelIcone nivel={nivelDe(ef, t.id, p)} /></span> : <span className="nao-aplica">—</span>}
                    </td>
                  ))}
                  <td className="mini">{[...de].join(', ') || '—'}</td>
                </tr>
              )
              })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Campos sensíveis</h3>
      <ul className="simples">
        {CAMPOS.map((c) => (
          <li key={c.id} className="linha-efetivo">
            <span>{c.nome}</span>
            <Tag cor={campoDe(ef, c.id) >= 2 ? 'verde' : campoDe(ef, c.id) === 1 ? 'ambar' : 'cinza'}>{NIVEIS_CAMPO[campoDe(ef, c.id)].nome}</Tag>
          </li>
        ))}
      </ul>
    </div>
  )
}

// =====================================================================
// Equipes
// =====================================================================
const CORES: CorEquipe[] = ['roxo', 'azul', 'teal', 'verde', 'ambar', 'coral', 'rosa', 'cinza']

export function Equipes() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [aberta, setAberta] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')

  const podeCriar = acesso.pode('equipes', 'criar')
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status !== 'pendente')

  function criar() {
    if (!nome.trim()) return
    const eq: Equipe = { id: novoId('eq'), nome: nome.trim(), descricao: descricao.trim(), cor: CORES[banco.equipes.length % CORES.length], acessos: ACESSO_VAZIO, enviaPara: [], criadaEm: new Date().toISOString() }
    const foi = alterar((b) => ({ ...b, equipes: [...b.equipes, eq] }), 'Equipe criada', eq.nome, EMPRESA_PRINCIPAL, 'acesso')
    if (!foi) return
    setNome('')
    setDescricao('')
    setCriando(false)
    setAberta(eq.id)
  }

  const equipe = banco.equipes.find((e) => e.id === aberta)
  if (equipe) return <DetalheEquipe equipe={equipe} voltar={() => setAberta(null)} />

  const lista = banco.equipes.filter((e) => (e.nome + e.descricao).toLowerCase().includes(busca.toLowerCase()))
  return (
    <>
      <Cabecalho titulo="Equipes" sub="Cada equipe dá um conjunto de acessos. Quem entra na equipe recebe tudo dela." acoes={podeCriar && <button onClick={() => setCriando(!criando)}>Nova equipe</button>} />
      {criando && (
        <Painel titulo="Nova equipe">
          <div className="form-coluna">
            <div className="form-linha">
              <input placeholder="Nome da equipe (ex.: Marketing)" value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
              <input placeholder="Para que serve" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
              <button onClick={criar} disabled={!nome.trim()}>Criar e configurar</button>
            </div>
            <p className="mini">A equipe nasce sem acesso nenhum. Você libera o que ela precisa na próxima tela.</p>
          </div>
        </Painel>
      )}
      <div className="barra-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Buscar equipe" /></div>
      <div className="lista-linhas">
        {lista.map((e) => {
          const membros = internos.filter((m) => m.equipes.includes(e.id))
          const c = contarAcessos(e.acessos)
          return (
            <button key={e.id} className="linha-item" onClick={() => setAberta(e.id)}>
              <span className="marca-cor" style={{ background: COR_EQUIPE_HEX[e.cor] }} />
              <span className="linha-principal">
                <strong>{e.nome} {ehProtegida(e) && <Tag title="Só um administrador coloca ou tira gente">Protegida</Tag>}</strong>
                <span className="mini">{e.descricao || 'Sem descrição'}</span>
              </span>
              <span className="avatares">
                {membros.slice(0, 4).map((m) => <Avatar key={m.id} nome={m.nome} cor={COR_EQUIPE_HEX[e.cor]} />)}
                {membros.length > 4 && <span className="mais">+{membros.length - 4}</span>}
                {membros.length === 0 && <span className="mini">sem membros</span>}
              </span>
              <span className="resumo-acessos">
                <span>{c.apps} {c.apps === 1 ? 'app' : 'apps'}</span>
                <span>{c.tabelas} {c.tabelas === 1 ? 'tabela' : 'tabelas'}</span>
                <span>{c.campos} {c.campos === 1 ? 'campo' : 'campos'}</span>
              </span>
              <span className="seta" aria-hidden="true">›</span>
            </button>
          )
        })}
        {lista.length === 0 && <Vazio>Nenhuma equipe encontrada.</Vazio>}
      </div>
    </>
  )
}

function DetalheEquipe({ equipe, voltar }: { equipe: Equipe; voltar: () => void }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [aba, setAba] = useState<'acessos' | 'fila' | 'membros' | 'dados'>('acessos')
  const [rascunho, setRascunho] = useState<Acessos>(equipe.acessos)
  const [adicionar, setAdicionar] = useState('')
  const travada = ehProtegida(equipe) && !acesso.admin
  const podeEditar = acesso.pode('equipes', 'editar') && !travada
  const podeMembros = acesso.podeEntregarEquipe(equipe)
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(equipe.acessos)
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const membros = internos.filter((m) => m.equipes.includes(equipe.id))
  const fora = internos.filter((m) => !m.equipes.includes(equipe.id) && !acesso.porqueNaoMexe(m))

  function salvar() {
    const antes = contarAcessos(equipe.acessos)
    const depois = contarAcessos(rascunho)
    alterar((b) => ({ ...b, equipes: b.equipes.map((e) => (e.id === equipe.id ? { ...e, acessos: rascunho } : e)) }), 'Acessos da equipe alterados', `${equipe.nome}: ${antes.apps}→${depois.apps} apps, ${antes.tabelas}→${depois.tabelas} tabelas, ${antes.campos}→${depois.campos} campos`, EMPRESA_PRINCIPAL, 'acesso')
  }

  function membro(m: Membro, entrar: boolean) {
    alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, equipes: entrar ? [...x.equipes, equipe.id] : x.equipes.filter((e) => e !== equipe.id) } : x)) }), entrar ? 'Entrou na equipe' : 'Saiu da equipe', `${m.nome} · ${equipe.nome}`, EMPRESA_PRINCIPAL, 'acesso')
  }

  return (
    <>
      <button className="voltar" onClick={voltar}>‹ Equipes</button>
      <Cabecalho
        titulo={equipe.nome}
        sub={equipe.descricao}
        acoes={aba === 'acessos' && podeEditar && (
          <>
            {mudou && <button className="secundario" onClick={() => setRascunho(equipe.acessos)}>Descartar</button>}
            <button onClick={salvar} disabled={!mudou}>{mudou ? 'Salvar alterações' : 'Salvo'}</button>
          </>
        )}
      />
      <div className="abas grandes" role="tablist">
        <button role="tab" aria-selected={aba === 'acessos'} className={aba === 'acessos' ? 'ativa' : ''} onClick={() => setAba('acessos')}>Acessos da equipe</button>
        <button role="tab" aria-selected={aba === 'fila'} className={aba === 'fila' ? 'ativa' : ''} onClick={() => setAba('fila')}>Fila e envio</button>
        <button role="tab" aria-selected={aba === 'membros'} className={aba === 'membros' ? 'ativa' : ''} onClick={() => setAba('membros')}>Membros <span className="contagem">{membros.length}</span></button>
        <button role="tab" aria-selected={aba === 'dados'} className={aba === 'dados' ? 'ativa' : ''} onClick={() => setAba('dados')}>Dados</button>
      </div>

      {aba === 'acessos' && (
        <Painel>
          {travada && <Aviso>Equipe protegida: só um administrador muda o que ela acessa.</Aviso>}
          {!acesso.admin && podeEditar && <Aviso tom="alerta">Você só consegue liberar até o nível que você mesmo tem.</Aviso>}
          <EditorAcessos acessos={rascunho} onChange={podeEditar ? setRascunho : undefined} teto={acesso.efetivo} />
        </Painel>
      )}

      {aba === 'fila' && <FilaEnvio key={equipe.id} equipe={equipe} podeEditar={podeEditar} />}

      {aba === 'membros' && (
        <Painel>
          {!podeMembros && <Aviso>{ehProtegida(equipe) ? 'Equipe protegida: só um administrador coloca ou tira gente.' : 'Você pode ver quem está na equipe, mas não mudar.'}</Aviso>}
          {podeMembros && (
            <div className="form-linha espaco">
              <select value={adicionar} onChange={(e) => setAdicionar(e.target.value)} aria-label="Pessoa para adicionar">
                <option value="">Adicionar pessoa à equipe…</option>
                {fora.map((m) => <option key={m.id} value={m.id}>{m.nome} — {m.cargo}</option>)}
              </select>
              <button disabled={!adicionar} onClick={() => { const m = fora.find((x) => x.id === adicionar); if (m) membro(m, true); setAdicionar('') }}>Adicionar</button>
            </div>
          )}
          {membros.length === 0 ? <Vazio>Ninguém nesta equipe ainda.</Vazio> : (
            <ul className="lista-pessoas">
              {membros.map((m) => (
                <li key={m.id}>
                  <Avatar nome={m.nome} cor={COR_EQUIPE_HEX[equipe.cor]} />
                  <span className="linha-principal"><strong>{m.nome}</strong><span className="mini">{m.cargo}</span></span>
                  {podeMembros && !acesso.porqueNaoMexe(m) && <button className="secundario" onClick={() => membro(m, false)}>Tirar da equipe</button>}
                </li>
              ))}
            </ul>
          )}
        </Painel>
      )}

      {aba === 'dados' && <DadosEquipe equipe={equipe} podeEditar={podeEditar} podeApagar={acesso.pode('equipes', 'apagar') && !travada} voltar={voltar} />}
    </>
  )
}

// Onde a fila da equipe aparece e para quais outras equipes ela pode mandar
function FilaEnvio({ equipe, podeEditar }: { equipe: Equipe; podeEditar: boolean }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [fila, setFila] = useState<FilaEquipe | undefined>(equipe.fila)
  const [assuntos, setAssuntos] = useState((equipe.fila?.assuntos ?? []).join(', '))
  const [envia, setEnvia] = useState(equipe.enviaPara)
  const [protegida, setProtegida] = useState(!!equipe.protegida)
  const final = fila && { ...fila, ajuda: fila.ajuda.trim(), assuntos: assuntos.split(',').map((x) => x.trim()).filter(Boolean) }
  const mudou = JSON.stringify([final, envia, protegida]) !== JSON.stringify([equipe.fila, equipe.enviaPara, !!equipe.protegida])
  const nivel = (p: Privilegio) => nivelDe(equipe.acessos, 'chamados', p)
  const abertos = banco.chamados.filter((c) => c.equipeId === equipe.id && emAberto(c)).length
  const outras = banco.equipes.filter((e) => e.id !== equipe.id && e.fila)
  const vizinhas = fila ? banco.equipes.filter((e) => e.id !== equipe.id && e.fila?.app === fila.app) : []
  const semLer = !!fila && nivel('ler') === 0
  const appFechado = !!fila && !equipe.acessos.apps.includes(fila.app)
  const travaPeloPoder = ehProtegida({ ...equipe, protegida: false }) // dá poder sobre os acessos: fica protegida sempre
  const salvar = () => alterar((b) => ({ ...b, equipes: b.equipes.map((e) => (e.id === equipe.id ? { ...e, fila: final, enviaPara: envia, protegida: protegida || undefined } : e)) }), 'Fila e envio da equipe alterados', `${equipe.nome}: ${final ? `fila em ${APPS.find((a) => a.id === final.app)?.nome}` : 'sem fila'} · manda para ${envia.length ? envia.map((e) => nomeEquipe(banco, e)).join(', ') : 'ninguém'}${protegida ? ' · protegida' : ''}`, EMPRESA_PRINCIPAL, 'acesso')

  return (
    <>
      <Painel titulo="O que esta equipe recebe" acoes={podeEditar && <button disabled={!mudou} onClick={salvar}>{mudou ? 'Salvar alterações' : 'Salvo'}</button>}>
        <div className="form-coluna estreito">
          <label className="campo">Em qual aplicativo a fila aparece
            <select value={fila?.app ?? ''} disabled={!podeEditar || abertos > 0} onChange={(e) => setFila(e.target.value ? { atende: 'interno', ajuda: '', ...fila, assuntos: fila?.assuntos ?? [], app: e.target.value as AppId } : undefined)}>
              <option value="">Não recebe chamado nem ocorrência</option>
              {APPS.filter((a) => a.areas.some((x) => x.id === 'paineis')).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </label>
          {abertos > 0 && podeEditar && <p className="mini">{abertos === 1 ? 'Há 1 ocorrência aberta' : `Há ${abertos} ocorrências abertas`} nesta fila. Resolva ou passe adiante antes de trocar o aplicativo.</p>}
          {fila && (
            <>
              {vizinhas.length > 0 && <p className="mini">No painel desse aplicativo aparece o seletor de equipe: {[equipe.nome, ...vizinhas.map((e) => e.nome)].join(', ')}. Cada pessoa só abre a fila das equipes dela.</p>}
              {semLer && <Aviso tom="alerta">A equipe não pode ler Chamados e ocorrências, então não vai ver a própria fila. Ajuste em Acessos da equipe → Tabelas.</Aviso>}
              {appFechado && <Aviso tom="alerta">A equipe não tem esse aplicativo liberado. Ajuste em Acessos da equipe → Aplicativos.</Aviso>}
              <div className="campo">Quem pode pedir para ela<Segmentado rotulo="Quem pode pedir" opcoes={(['clientes', 'interno', 'ambos'] as const).map((v) => ({ valor: v, nome: NOME_ATENDE[v] }))} valor={fila.atende} onChange={podeEditar ? (v) => setFila({ ...fila, atende: v }) : undefined} /></div>
              <label className="campo">Com o que ela ajuda (aparece na Central de ajuda)<input value={fila.ajuda} disabled={!podeEditar} placeholder="Ex.: nota fiscal, reembolso, cobrança de cliente" onChange={(e) => setFila({ ...fila, ajuda: e.target.value })} /></label>
              <label className="campo">Assuntos, separados por vírgula<input value={assuntos} disabled={!podeEditar} placeholder="Ex.: Nota fiscal, Reembolso, Outro" onChange={(e) => setAssuntos(e.target.value)} /></label>
              {final?.assuntos.includes(ASSUNTO_ACESSO) && <p className="mini">Por ter o assunto “{ASSUNTO_ACESSO}”, é esta equipe que recebe os cadastros novos e os pedidos de acesso.</p>}
            </>
          )}
        </div>
      </Painel>
      <Painel titulo="Para quem ela pode mandar">
        <p>Vale para abrir ocorrência, escalar e passar adiante. A própria equipe já está liberada.</p>
        {nivel('criar') === 0 && nivel('atribuir') === 0 ? <Aviso tom="alerta">Hoje a equipe não cria nem atribui em Chamados e ocorrências, então esta lista não tem efeito. Ajuste em Acessos da equipe → Tabelas.</Aviso>
          : nivel('criar') === 3 && <Aviso>Como “Criar” está em Tudo, a equipe já pode abrir ocorrência para qualquer outra.{nivel('atribuir') === 3 ? ' “Atribuir” também.' : ''}</Aviso>}
        <div className="linha-tags espaco">
          {outras.map((e) => {
            const ligado = envia.includes(e.id)
            return <button key={e.id} type="button" disabled={!podeEditar} aria-pressed={ligado} className={`chip ${ligado ? 'ligado' : ''}`} style={ligado ? { borderColor: COR_EQUIPE_HEX[e.cor], color: COR_EQUIPE_HEX[e.cor] } : undefined} onClick={() => setEnvia(ligado ? envia.filter((x) => x !== e.id) : [...envia, e.id])}>{ligado ? '✓ ' : ''}{e.nome}</button>
          })}
        </div>
        <p className="mini">Recebe de: {banco.equipes.filter((e) => e.enviaPara.includes(equipe.id)).map((e) => e.nome).join(', ') || 'nenhuma equipe'}{banco.config.politicas.ajudaPara.includes(equipe.id) ? ', e de qualquer colaborador que pedir ajuda' : ''}.</p>
      </Painel>
      <Painel titulo="Quem coloca gente nesta equipe">
        <label className="check"><input type="checkbox" checked={protegida || travaPeloPoder} disabled={!acesso.admin || travaPeloPoder} onChange={(e) => setProtegida(e.target.checked)} /> Protegida: só um administrador coloca ou tira gente</label>
        <p className="mini">{travaPeloPoder ? 'Fica protegida sozinha porque dá poder sobre os acessos dos outros.' : `Sem a proteção, quem entrega acesso também pode colocar gente aqui. Hoje quem entrega é ${equipeDeAcesso(banco)?.nome ?? 'só o administrador'}.`}</p>
      </Painel>
    </>
  )
}

function DadosEquipe({ equipe, podeEditar, podeApagar, voltar }: { equipe: Equipe; podeEditar: boolean; podeApagar: boolean; voltar: () => void }) {
  const { banco, alterar } = useDados()
  const [nome, setNome] = useState(equipe.nome)
  const [descricao, setDescricao] = useState(equipe.descricao)
  const [cor, setCor] = useState<CorEquipe>(equipe.cor)
  const [lider, setLider] = useState(equipe.liderId ?? '')
  const membros = banco.membros.filter((m) => m.equipes.includes(equipe.id)).length
  const naFila = banco.chamados.filter((c) => c.equipeId === equipe.id && emAberto(c)).length + banco.problemas.filter((x) => x.equipeId === equipe.id && x.status !== 'resolvido').length
  function apagar() {
    const sem = (l: string[]) => l.filter((x) => x !== equipe.id)
    const foi = alterar((b) => ({
      ...b,
      equipes: b.equipes.filter((e) => e.id !== equipe.id).map((e) => (e.enviaPara.includes(equipe.id) ? { ...e, enviaPara: sem(e.enviaPara) } : e)),
      config: b.config.politicas.ajudaPara.includes(equipe.id) ? { ...b.config, politicas: { ...b.config.politicas, ajudaPara: sem(b.config.politicas.ajudaPara) } } : b.config,
    }), 'Equipe apagada', equipe.nome, EMPRESA_PRINCIPAL, 'acesso')
    if (foi) voltar()
  }
  return (
    <Painel>
      <div className="form-coluna estreito">
        <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} disabled={!podeEditar} /></label>
        <label className="campo">Para que serve<textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} disabled={!podeEditar} /></label>
        <label className="campo">Quem lidera<select value={lider} disabled={!podeEditar} onChange={(e) => setLider(e.target.value)}><option value="">Ninguém ainda</option>{banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo').map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select><span className="mini">Faz o 1 a 1 com cada pessoa e acompanha o plano dela, em Gestão e Liderança. Não dá acesso a mais nada.</span></label>
        <div className="campo">Cor
          <div className="cores">
            {CORES.map((c) => <button key={c} type="button" className={`cor ${c === cor ? 'ativa' : ''}`} style={{ background: COR_EQUIPE_HEX[c] }} onClick={() => podeEditar && setCor(c)} aria-label={c} disabled={!podeEditar} />)}
          </div>
        </div>
        <p className="mini">Criada em {data(equipe.criadaEm.slice(0, 10))}.</p>
        <div className="form-linha">
          {podeEditar && <button onClick={() => alterar((b) => ({ ...b, equipes: b.equipes.map((e) => (e.id === equipe.id ? { ...e, nome: nome.trim() || e.nome, descricao, cor, liderId: lider || undefined } : e)) }), 'Equipe editada', nome, EMPRESA_PRINCIPAL, 'acesso')}>Salvar</button>}
          {podeApagar && <button className="perigo" disabled={membros > 0 || naFila > 0} onClick={apagar}>Apagar equipe</button>}
        </div>
        {podeApagar && (membros > 0 || naFila > 0) && <p className="mini">Para apagar, primeiro {[membros > 0 && `tire ${membros === 1 ? 'o membro' : `os ${membros} membros`}`, naFila > 0 && `esvazie a fila (${naFila} em aberto)`].filter(Boolean).join(' e ')}.</p>}
      </div>
    </Painel>
  )
}

// =====================================================================
// Usuários
// =====================================================================
export function Usuarios({ abrirId }: { abrirId?: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const setAberto = (id: string | null) => irPara(`acessos/usuarios${id ? `/${id}` : ''}`)
  const [busca, setBusca] = useState('')
  const [filtroEquipe, setFiltroEquipe] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativo' | 'bloqueado'>('todos')
  const campoEmail = acesso.campo('usuarios.email')

  const [idAberto, abaAberta] = (abrirId ?? '').split('/')
  const usuario = banco.membros.find((m) => m.id === idAberto && m.tipo === 'interno')
  if (usuario) return <DetalheUsuario key={usuario.id} membro={usuario} abaInicial={abaAberta === 'individual' ? 'individual' : 'resumo'} voltar={() => setAberto(null)} />

  const lista = banco.membros
    .filter((m) => m.tipo === 'interno' && m.status !== 'pendente')
    .filter((m) => (m.nome + m.email + (m.cargo ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .filter((m) => !filtroEquipe || m.equipes.includes(filtroEquipe) || (filtroEquipe === 'admin' && m.admin))
    .filter((m) => filtroStatus === 'todos' || m.status === filtroStatus)

  return (
    <>
      <Cabecalho titulo="Usuários" sub="Pessoas da LN. Cada uma pertence a equipes e pode ter acessos individuais." />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar por nome, e-mail ou cargo" />
        <select value={filtroEquipe} onChange={(e) => setFiltroEquipe(e.target.value)} aria-label="Filtrar por equipe">
          <option value="">Todas as equipes</option>
          <option value="admin">Administradores</option>
          {banco.equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as typeof filtroStatus)} aria-label="Filtrar por situação">
          <option value="todos">Ativos e bloqueados</option>
          <option value="ativo">Só ativos</option>
          <option value="bloqueado">Só bloqueados</option>
        </select>
      </div>
      <div className="lista-linhas">
        {lista.map((m) => {
          const temIndividual = contarAcessos(m.acessos)
          return (
            <button key={m.id} className="linha-item" onClick={() => setAberto(m.id)}>
              <Avatar nome={m.nome} />
              <span className="linha-principal">
                <strong>{m.nome} {m.admin && <Tag cor="coral">Administrador</Tag>} {m.status === 'bloqueado' && <Tag cor="vermelho">Bloqueado</Tag>}</strong>
                <span className="mini">{m.cargo} · <Sensivel acesso={campoEmail} mascara={mascarar(m.email)}>{m.email}</Sensivel></span>
              </span>
              <span className="linha-tags">
                {m.equipes.map((id) => {
                  const e = banco.equipes.find((x) => x.id === id)
                  return e ? <Tag key={id} cor={e.cor}>{e.nome}</Tag> : null
                })}
                {temIndividual.apps + temIndividual.tabelas + temIndividual.campos > 0 && <Tag cor="ambar" title="Tem acessos além das equipes">+ individual</Tag>}
              </span>
              <span className="mini ultimo">{m.ultimoAcesso ? `Entrou ${dataHora(m.ultimoAcesso)}` : 'Nunca entrou'}</span>
              <span className="seta" aria-hidden="true">›</span>
            </button>
          )
        })}
        {lista.length === 0 && <Vazio>Ninguém encontrado com esses filtros.</Vazio>}
      </div>
    </>
  )
}

function DetalheUsuario({ membro, abaInicial, voltar }: { membro: Membro; abaInicial: 'resumo' | 'individual'; voltar: () => void }) {
  const { banco, usuario: eu, alterar } = useDados()
  const acesso = useAcesso()
  const [aba, setAba] = useState<'resumo' | 'individual' | 'efetivo'>(abaInicial)
  const [rascunho, setRascunho] = useState<Acessos>(membro.acessos)
  const naoEntrega = acesso.porqueNaoMexe(membro) // motivo de não poder mexer no acesso
  const naoBloqueia = acesso.porqueNaoMexe(membro, 'editar')
  const souEu = eu?.id === membro.id
  const teto = acesso.tetoDeEntrega()
  const podeIndividual = !naoEntrega && (teto.apps.length > 0 || Object.keys(teto.tabelas).length > 0)
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(membro.acessos)
  // Pedido de acesso em aberto desta pessoa: quem resolve por aqui lembra de fechar a ocorrência
  const pedido = pedidosDeAcesso(banco).find((x) => x.membro.id === membro.id && x.chamado && acesso.pode('chamados', 'editar', x.chamado))?.chamado
  const herdado = useMemo(() => efetivoDe(banco, { ...membro, acessos: ACESSO_VAZIO, admin: false }), [banco, membro])
  const campoEmail = acesso.campo('usuarios.email')

  const mudar = (fn: (m: Membro) => Membro, acao: string, detalhe: string) =>
    alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === membro.id ? fn(x) : x)) }), acao, `${membro.nome}${detalhe ? ' · ' + detalhe : ''}`, EMPRESA_PRINCIPAL, 'acesso')

  function salvarIndividual(fecharPedido: boolean) {
    alterar((b) => {
      const nb = { ...b, membros: b.membros.map((x) => (x.id === membro.id ? { ...x, acessos: rascunho } : x)) }
      if (!fecharPedido || !pedido || !eu) return nb
      return { ...mudarChamado(nb, pedido.id, { ...(pedido.responsavelId ? {} : { responsavelId: eu.id }), ...resolver(pedido) }), mensagens: [...nb.mensagens, { id: novoId('ms'), chamadoId: pedido.id, autor: eu.nome, tipo: 'resposta', texto: `Pronto, ${membro.nome.split(' ')[0]}. Liberei só o que você pediu, sem mudar a sua equipe. Já está valendo.`, quando: new Date().toISOString() }] }
    }, 'Acesso individual alterado', `${membro.nome}${fecharPedido && pedido ? `, pela ${pedido.numero}` : ''}`, EMPRESA_PRINCIPAL, 'acesso')
  }

  return (
    <>
      <button className="voltar" onClick={voltar}>‹ Usuários</button>
      <div className="cabecalho-pessoa">
        <Avatar nome={membro.nome} />
        <div>
          <h1>{membro.nome}</h1>
          <p className="sub">{membro.cargo} · <Sensivel acesso={campoEmail} mascara={mascarar(membro.email)}>{membro.email}</Sensivel></p>
        </div>
        <div className="acoes">
          {aba === 'individual' && podeIndividual && (
            <>
              {mudou && <button className="secundario" onClick={() => setRascunho(membro.acessos)}>Descartar</button>}
              {pedido && mudou && <button className="secundario" onClick={() => salvarIndividual(true)}>Salvar e resolver a {pedido.numero}</button>}
              <button disabled={!mudou} onClick={() => salvarIndividual(false)}>{mudou ? 'Salvar alterações' : 'Salvo'}</button>
            </>
          )}
        </div>
      </div>
      <div className="abas grandes" role="tablist">
        <button role="tab" aria-selected={aba === 'resumo'} className={aba === 'resumo' ? 'ativa' : ''} onClick={() => setAba('resumo')}>Equipes e situação</button>
        <button role="tab" aria-selected={aba === 'individual'} className={aba === 'individual' ? 'ativa' : ''} onClick={() => setAba('individual')}>Acessos individuais</button>
        <button role="tab" aria-selected={aba === 'efetivo'} className={aba === 'efetivo' ? 'ativa' : ''} onClick={() => setAba('efetivo')}>Acesso final</button>
      </div>

      {pedido && <Aviso>Pedido em aberto: <strong>{pedido.titulo}</strong> ({pedido.numero}). {pedido.descricao} <button className="texto" onClick={() => abrirChamado(pedido.id)}>Abrir a ocorrência</button></Aviso>}

      {aba === 'resumo' && (
        <div className="duas-colunas alinhar-topo">
          <Painel titulo="Equipes">
            {naoEntrega && !souEu && <p className="mini">{naoEntrega}</p>}
            <ul className="lista-check">
              {banco.equipes.map((e) => {
                const dentro = membro.equipes.includes(e.id)
                return (
                  <li key={e.id}>
                    <label title={!naoEntrega && !acesso.podeEntregarEquipe(e) ? 'Equipe protegida: só um administrador' : undefined}>
                      <input type="checkbox" checked={dentro} disabled={!!naoEntrega || !acesso.podeEntregarEquipe(e)} onChange={() => mudar((m) => ({ ...m, equipes: dentro ? m.equipes.filter((x) => x !== e.id) : [...m.equipes, e.id] }), dentro ? 'Saiu da equipe' : 'Entrou na equipe', e.nome)} />
                      <span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[e.cor] }} />
                      <span><strong>{e.nome}</strong>{ehProtegida(e) && <> <Tag>Protegida</Tag></>}<span className="mini"> · {e.descricao}</span></span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {souEu && <p className="mini">Ninguém muda o próprio acesso. Peça a outra pessoa.</p>}
          </Painel>
          <Painel titulo="Situação">
            <dl className="ficha-dados">
              <dt>Cadastro</dt><dd>{data(membro.criadoEm.slice(0, 10))}</dd>
              <dt>Último acesso</dt><dd>{membro.ultimoAcesso ? dataHora(membro.ultimoAcesso) : 'Nunca entrou'}</dd>
              <dt>Situação</dt><dd>{membro.status === 'ativo' ? <Tag cor="verde">Ativo</Tag> : <Tag cor="vermelho">Bloqueado</Tag>}</dd>
              <dt>Administrador</dt><dd>{membro.admin ? 'Sim — acessa tudo' : 'Não'}</dd>
            </dl>
            {(!naoBloqueia || (acesso.admin && !souEu)) && (
              <div className="form-coluna">
                {acesso.admin && (
                  <button className="secundario" onClick={() => mudar((m) => ({ ...m, admin: !m.admin }), membro.admin ? 'Deixou de ser administrador' : 'Virou administrador', '')}>
                    {membro.admin ? 'Tirar de administrador' : 'Tornar administrador'}
                  </button>
                )}
                <button className={membro.status === 'ativo' ? 'perigo' : 'secundario'} onClick={() => mudar((m) => ({ ...m, status: m.status === 'ativo' ? 'bloqueado' : 'ativo' }), membro.status === 'ativo' ? 'Acesso bloqueado' : 'Acesso desbloqueado', '')}>
                  {membro.status === 'ativo' ? 'Bloquear acesso' : 'Desbloquear acesso'}
                </button>
                <p className="mini">Bloquear corta o acesso na hora (ex.: quando a pessoa sai da empresa). Nada é apagado.</p>
              </div>
            )}
            {!naoEntrega && <LinkDeAcesso key={membro.id} m={membro} />}
          </Painel>
        </div>
      )}

      {aba === 'individual' && (
        <Painel>
          <Aviso>Use para exceções: algo que só esta pessoa precisa, sem mudar a equipe inteira. O que a equipe já dá aparece marcado.</Aviso>
          {naoEntrega ? <Aviso tom="alerta">{naoEntrega}</Aviso> : !acesso.admin && podeIndividual && <p className="mini">Você entrega até o nível que alguma equipe não protegida já dá. Acima disso, só um administrador.</p>}
          <EditorAcessos acessos={rascunho} onChange={podeIndividual ? setRascunho : undefined} teto={podeIndividual ? teto : ACESSO_TOTAL} herdado={herdado} />
        </Painel>
      )}

      {aba === 'efetivo' && <Painel><AcessoEfetivo membro={membro} /></Painel>}
    </>
  )
}

// =====================================================================
// Pedidos de acesso (cadastros "Trabalho na LN")
// =====================================================================
export function Solicitacoes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const quem = equipeDeAcesso(banco)
  const pedidos = pedidosDeAcesso(banco)
  const entrega = acesso.pode('usuarios', 'atribuir')
  const minhaFila = !!quem && acesso.temApp('atendimento') && acesso.equipesDoApp('atendimento').some((e) => e.id === quem.id)

  return (
    <>
      <Cabecalho titulo="Pedidos de acesso" sub="Cadastro novo e pedido de quem já trabalha na LN" acoes={minhaFila && <a className="botao-link secundario" href="#/atendimento/paineis">Abrir no Painel do Agente</a>} />
      <Aviso>{quem ? <>Quem atende é a equipe <strong>{quem.nome}</strong>: cada pedido é uma ocorrência na fila dela, e o acesso é entregue pela própria ocorrência. </> : 'Nenhuma equipe está recebendo pedidos de acesso. Escolha uma em Equipes → Fila e envio. '}Ninguém entra como colaborador sozinho: o cadastro fica parado até alguém escolher as equipes da pessoa.</Aviso>
      {pedidos.length === 0 && <Vazio>Nenhum pedido esperando.</Vazio>}
      <div className="lista-cartoes">
        {pedidos.map(({ chamado: c, membro: m }) => (
          <article key={c?.id ?? m.id} className="cartao">
            <div className="cartao-topo estatico">
              <div className="linha-pessoa">
                <Avatar nome={m.nome} />
                <div>
                  <strong>{m.nome}</strong> {m.status === 'pendente' ? <Tag cor="ambar">Cadastro novo</Tag> : <Tag cor="azul">Já trabalha na LN</Tag>}
                  <div className="mini"><Sensivel acesso={acesso.campo('usuarios.email')} mascara={mascarar(m.email)}>{m.email}</Sensivel> · {m.cargo || 'cargo não informado'} · pediu em {dataHora(c?.criadoEm ?? m.criadoEm)}</div>
                  {c ? <div className="mini">{c.numero} · {NOME_STATUS_CHAMADO[c.status]}{c.responsavelId ? ` com ${banco.membros.find((x) => x.id === c.responsavelId)?.nome}` : ''}</div> : m.areaPedida && <div className="mini">Disse que trabalha em: <strong>{m.areaPedida}</strong></div>}
                </div>
              </div>
              {c && acesso.porqueAcompanha(c) && <button className="secundario" onClick={() => abrirChamado(c.id)}>Abrir a ocorrência</button>}
            </div>
            <div className="cartao-corpo">
              {c && <p>{m.status === 'pendente' ? c.descricao : <><strong>{c.titulo}.</strong> {c.descricao}</>}</p>}
              {entrega ? <EntregaAcesso membro={m} chamado={c && acesso.pode('chamados', 'editar', c) ? c : undefined} solto /> : <p className="mini">Você acompanha os pedidos, mas não entrega acesso.</p>}
              {entrega && c && !acesso.pode('chamados', 'editar', c) && <p className="mini">A {c.numero} continua aberta: quem fecha é {nomeEquipe(banco, c.equipeId)}.</p>}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

export function AuditoriaAcessos() {
  const { banco } = useDados()
  const [cat, setCat] = useState<'todas' | 'acesso' | 'dados'>('todas')
  const [busca, setBusca] = useState('')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = banco.auditoria
    .filter((a) => cat === 'todas' || (a.categoria ?? 'dados') === cat)
    .filter((a) => (a.quem + a.acao + a.detalhe).toLowerCase().includes(busca.toLowerCase()))
  return (
    <>
      <Cabecalho titulo="Auditoria" sub="Tudo que muda fica registrado: quem, quando e o quê. Ninguém apaga." />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar pessoa ou ação" />
        <Segmentado rotulo="Categoria" opcoes={[{ valor: 'todas', nome: 'Tudo' }, { valor: 'acesso', nome: 'Acessos' }, { valor: 'dados', nome: 'Dados' }]} valor={cat} onChange={setCat} />
      </div>
      <Painel>
        {lista.length === 0 ? <Vazio>Nada encontrado.</Vazio> : (
          <table>
            <thead><tr><th>Quando</th><th>Quem</th><th>Conta</th><th>Ação</th><th>Detalhe</th></tr></thead>
            <tbody>
              {lista.slice(0, 300).map((a) => (
                <tr key={a.id}><td className="nowrap">{dataHora(a.quando)}</td><td>{a.quem}</td><td>{nomeConta(a.contaId)}</td><td>{a.categoria === 'acesso' ? <Tag cor="roxo">{a.acao}</Tag> : a.acao}</td><td>{a.detalhe}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
    </>
  )
}
