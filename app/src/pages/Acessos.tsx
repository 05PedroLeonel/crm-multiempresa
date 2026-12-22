import { Fragment, useMemo, useState } from 'react'
import { useAcesso, useDados, novoId, fontesDe, efetivoDe } from '../lib/store'
import {
  APPS, CAMPOS, NIVEIS, NIVEIS_CAMPO, NOME_PRIVILEGIO, PRIVILEGIOS, TABELAS, GRUPOS_TABELAS, ACESSO_VAZIO, ACESSO_TOTAL,
  campoDe, contarAcessos, nivelDe, origensTabela, mascarar,
  type AcessoCampo, type Acessos, type AppId, type CampoId, type Nivel, type Privilegio, type TabelaId,
} from '../lib/acessos'
import { Aviso, Avatar, Busca, Cabecalho, NivelIcone, Painel, Segmentado, Tag, Vazio, Sensivel } from '../components/ui'
import { COR_EQUIPE_HEX, dataHora, data } from '../lib/formato'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import type { CorEquipe, Equipe, Membro } from '../types'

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
                  {g.tabelas.map((id) => TABELAS.find((x) => x.id === id)!).map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.nome}</strong>
                      <div className="mini">{t.descricao}</div>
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
                            title={`${NOME_PRIVILEGIO[p]} em ${t.nome}: ${NIVEIS[n].nome}${h > n ? ` (a equipe já dá ${NIVEIS[h].nome})` : ''}`}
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
                  ))}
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
    const eq: Equipe = { id: novoId('eq'), nome: nome.trim(), descricao: descricao.trim(), cor: CORES[banco.equipes.length % CORES.length], acessos: ACESSO_VAZIO, criadaEm: new Date().toISOString() }
    alterar((b) => ({ ...b, equipes: [...b.equipes, eq] }), 'Equipe criada', eq.nome, EMPRESA_PRINCIPAL, 'acesso')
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
                <strong>{e.nome}</strong>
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
  const [aba, setAba] = useState<'acessos' | 'membros' | 'dados'>('acessos')
  const [rascunho, setRascunho] = useState<Acessos>(equipe.acessos)
  const [adicionar, setAdicionar] = useState('')
  const podeEditar = acesso.pode('equipes', 'editar')
  const podeMembros = acesso.pode('usuarios', 'editar')
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(equipe.acessos)
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const membros = internos.filter((m) => m.equipes.includes(equipe.id))
  const fora = internos.filter((m) => !m.equipes.includes(equipe.id))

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
        <button role="tab" aria-selected={aba === 'membros'} className={aba === 'membros' ? 'ativa' : ''} onClick={() => setAba('membros')}>Membros <span className="contagem">{membros.length}</span></button>
        <button role="tab" aria-selected={aba === 'dados'} className={aba === 'dados' ? 'ativa' : ''} onClick={() => setAba('dados')}>Dados</button>
      </div>

      {aba === 'acessos' && (
        <Painel>
          {!acesso.admin && podeEditar && <Aviso tom="alerta">Você só consegue liberar até o nível que você mesmo tem.</Aviso>}
          <EditorAcessos acessos={rascunho} onChange={podeEditar ? setRascunho : undefined} teto={acesso.efetivo} />
        </Painel>
      )}

      {aba === 'membros' && (
        <Painel>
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
                  {podeMembros && <button className="secundario" onClick={() => membro(m, false)}>Tirar da equipe</button>}
                </li>
              ))}
            </ul>
          )}
        </Painel>
      )}

      {aba === 'dados' && <DadosEquipe equipe={equipe} podeEditar={podeEditar} voltar={voltar} />}
    </>
  )
}

function DadosEquipe({ equipe, podeEditar, voltar }: { equipe: Equipe; podeEditar: boolean; voltar: () => void }) {
  const { banco, alterar } = useDados()
  const [nome, setNome] = useState(equipe.nome)
  const [descricao, setDescricao] = useState(equipe.descricao)
  const [cor, setCor] = useState<CorEquipe>(equipe.cor)
  const membros = banco.membros.filter((m) => m.equipes.includes(equipe.id)).length
  return (
    <Painel>
      <div className="form-coluna estreito">
        <label className="campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} disabled={!podeEditar} /></label>
        <label className="campo">Para que serve<textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} disabled={!podeEditar} /></label>
        <div className="campo">Cor
          <div className="cores">
            {CORES.map((c) => <button key={c} type="button" className={`cor ${c === cor ? 'ativa' : ''}`} style={{ background: COR_EQUIPE_HEX[c] }} onClick={() => podeEditar && setCor(c)} aria-label={c} disabled={!podeEditar} />)}
          </div>
        </div>
        <p className="mini">Criada em {data(equipe.criadaEm.slice(0, 10))}.</p>
        {podeEditar && (
          <div className="form-linha">
            <button onClick={() => alterar((b) => ({ ...b, equipes: b.equipes.map((e) => (e.id === equipe.id ? { ...e, nome: nome.trim() || e.nome, descricao, cor } : e)) }), 'Equipe editada', nome, EMPRESA_PRINCIPAL, 'acesso')}>Salvar</button>
            <button className="perigo" disabled={membros > 0} title={membros > 0 ? 'Tire os membros antes de apagar' : ''} onClick={() => { alterar((b) => ({ ...b, equipes: b.equipes.filter((e) => e.id !== equipe.id) }), 'Equipe apagada', equipe.nome, EMPRESA_PRINCIPAL, 'acesso'); voltar() }}>Apagar equipe</button>
          </div>
        )}
        {membros > 0 && podeEditar && <p className="mini">Para apagar, primeiro tire os {membros} membros.</p>}
      </div>
    </Painel>
  )
}

// =====================================================================
// Usuários
// =====================================================================
export function Usuarios() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [aberto, setAberto] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [filtroEquipe, setFiltroEquipe] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativo' | 'bloqueado'>('todos')
  const campoEmail = acesso.campo('usuarios.email')

  const usuario = banco.membros.find((m) => m.id === aberto)
  if (usuario) return <DetalheUsuario membro={usuario} voltar={() => setAberto(null)} />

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

function DetalheUsuario({ membro, voltar }: { membro: Membro; voltar: () => void }) {
  const { banco, usuario: eu, alterar } = useDados()
  const acesso = useAcesso()
  const [aba, setAba] = useState<'resumo' | 'individual' | 'efetivo'>('resumo')
  const [rascunho, setRascunho] = useState<Acessos>(membro.acessos)
  const podeEditar = acesso.pode('usuarios', 'editar')
  const souEu = eu?.id === membro.id
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(membro.acessos)
  const herdado = useMemo(() => efetivoDe(banco, { ...membro, acessos: ACESSO_VAZIO, admin: false }), [banco, membro])
  const campoEmail = acesso.campo('usuarios.email')

  const mudar = (fn: (m: Membro) => Membro, acao: string, detalhe: string) =>
    alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === membro.id ? fn(x) : x)) }), acao, `${membro.nome}${detalhe ? ' · ' + detalhe : ''}`, EMPRESA_PRINCIPAL, 'acesso')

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
          {aba === 'individual' && podeEditar && !souEu && (
            <>
              {mudou && <button className="secundario" onClick={() => setRascunho(membro.acessos)}>Descartar</button>}
              <button disabled={!mudou} onClick={() => mudar((m) => ({ ...m, acessos: rascunho }), 'Acesso individual alterado', '')}>{mudou ? 'Salvar alterações' : 'Salvo'}</button>
            </>
          )}
        </div>
      </div>
      <div className="abas grandes" role="tablist">
        <button role="tab" aria-selected={aba === 'resumo'} className={aba === 'resumo' ? 'ativa' : ''} onClick={() => setAba('resumo')}>Equipes e situação</button>
        <button role="tab" aria-selected={aba === 'individual'} className={aba === 'individual' ? 'ativa' : ''} onClick={() => setAba('individual')}>Acessos individuais</button>
        <button role="tab" aria-selected={aba === 'efetivo'} className={aba === 'efetivo' ? 'ativa' : ''} onClick={() => setAba('efetivo')}>Acesso final</button>
      </div>

      {aba === 'resumo' && (
        <div className="duas-colunas alinhar-topo">
          <Painel titulo="Equipes">
            <ul className="lista-check">
              {banco.equipes.map((e) => {
                const dentro = membro.equipes.includes(e.id)
                return (
                  <li key={e.id}>
                    <label>
                      <input type="checkbox" checked={dentro} disabled={!podeEditar || souEu} onChange={() => mudar((m) => ({ ...m, equipes: dentro ? m.equipes.filter((x) => x !== e.id) : [...m.equipes, e.id] }), dentro ? 'Saiu da equipe' : 'Entrou na equipe', e.nome)} />
                      <span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[e.cor] }} />
                      <span><strong>{e.nome}</strong><span className="mini"> · {e.descricao}</span></span>
                    </label>
                  </li>
                )
              })}
            </ul>
            {souEu && <p className="mini">Você não pode mudar os próprios acessos. Peça a outro administrador.</p>}
          </Painel>
          <Painel titulo="Situação">
            <dl className="ficha-dados">
              <dt>Cadastro</dt><dd>{data(membro.criadoEm.slice(0, 10))}</dd>
              <dt>Último acesso</dt><dd>{membro.ultimoAcesso ? dataHora(membro.ultimoAcesso) : 'Nunca entrou'}</dd>
              <dt>Situação</dt><dd>{membro.status === 'ativo' ? <Tag cor="verde">Ativo</Tag> : <Tag cor="vermelho">Bloqueado</Tag>}</dd>
              <dt>Administrador</dt><dd>{membro.admin ? 'Sim — acessa tudo' : 'Não'}</dd>
            </dl>
            {podeEditar && !souEu && (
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
          </Painel>
        </div>
      )}

      {aba === 'individual' && (
        <Painel>
          <Aviso>Use para exceções: algo que só esta pessoa precisa, sem mudar a equipe inteira. O que a equipe já dá aparece marcado.</Aviso>
          <EditorAcessos acessos={rascunho} onChange={podeEditar && !souEu ? setRascunho : undefined} teto={acesso.efetivo} herdado={herdado} />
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
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const pendentes = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente')
  const [escolhas, setEscolhas] = useState<Record<string, string[]>>({})
  const podeEditar = acesso.pode('usuarios', 'editar')

  const sugestao = (m: Membro) => banco.equipes.filter((e) => m.areaPedida && e.nome.toLowerCase().includes(m.areaPedida.toLowerCase())).map((e) => e.id)

  return (
    <>
      <Cabecalho titulo="Pedidos de acesso" sub="Quem se cadastrou como colaborador da LN espera aqui até alguém liberar." />
      <Aviso>Ninguém entra como colaborador sozinho: o cadastro fica parado até um administrador escolher as equipes da pessoa. Assim, se alguém de fora tentar se passar por funcionário, não ganha acesso a nada.</Aviso>
      {pendentes.length === 0 && <Vazio>Nenhum pedido esperando.</Vazio>}
      <div className="lista-cartoes">
        {pendentes.map((m) => {
          const sel = escolhas[m.id] ?? sugestao(m)
          return (
            <article key={m.id} className="cartao">
              <div className="cartao-topo estatico">
                <div className="linha-pessoa">
                  <Avatar nome={m.nome} />
                  <div>
                    <strong>{m.nome}</strong>
                    <div className="mini">{m.email} · {m.cargo || 'cargo não informado'} · pediu em {dataHora(m.criadoEm)}</div>
                    {m.areaPedida && <div className="mini">Disse que trabalha em: <strong>{m.areaPedida}</strong></div>}
                  </div>
                </div>
              </div>
              {podeEditar && (
                <div className="cartao-corpo">
                  <p className="mini">Escolha as equipes:</p>
                  <div className="linha-tags espaco">
                    {banco.equipes.map((e) => {
                      const ligado = sel.includes(e.id)
                      return (
                        <button key={e.id} type="button" className={`chip ${ligado ? 'ligado' : ''}`} style={ligado ? { borderColor: COR_EQUIPE_HEX[e.cor], color: COR_EQUIPE_HEX[e.cor] } : undefined} onClick={() => setEscolhas({ ...escolhas, [m.id]: ligado ? sel.filter((x) => x !== e.id) : [...sel, e.id] })}>
                          {ligado ? '✓ ' : ''}{e.nome}
                        </button>
                      )
                    })}
                  </div>
                  <div className="form-linha">
                    <button disabled={sel.length === 0} onClick={() => alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, status: 'ativo', equipes: sel } : x)) }), 'Acesso liberado', `${m.nome} → ${sel.map((id) => banco.equipes.find((e) => e.id === id)?.nome).join(', ')}`, EMPRESA_PRINCIPAL, 'acesso')}>Liberar acesso</button>
                    <button className="perigo" onClick={() => alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, status: 'bloqueado' } : x)) }), 'Pedido recusado', m.nome, EMPRESA_PRINCIPAL, 'acesso')}>Recusar</button>
                  </div>
                </div>
              )}
            </article>
          )
        })}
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
