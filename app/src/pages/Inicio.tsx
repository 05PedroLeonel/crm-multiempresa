// Tela inicial: o resumo da empresa, conforme o acesso de cada pessoa.
// Não tem painel aqui de propósito. Painel é fila de trabalho e fica dentro de cada aplicativo.
import { useMemo } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { APPS, type AppId, type TabelaId } from '../lib/acessos'
import { numero, reais } from '../lib/formato'
import { DA_AREA, NOME_AREA, resumirArea, resumirEmpresa, type AtencaoResumo, type Leitor, type ResumoArea } from '../lib/resumos'
import { executar } from '../lib/exibicoes'
import { pedidosDeAcesso } from '../lib/chamados'
import { equipeDeAcesso, nomeEquipe } from '../lib/areas'
import { indicadores } from '../lib/indicadores'
import { Indicador, Painel, Tag } from '../components/ui'
import { GraficoBarras, GraficoColunas, GraficoLinha } from '../components/graficos'
import { TONS } from '../components/anuncio'
import { useContexto } from './Exibicoes'
import { irPara } from './Clientes'
import type { CorEquipe } from '../types'

const COR_AREA: Record<AppId, CorEquipe> = { marketing: 'rosa', vendas: 'azul', contratos: 'ambar', ia: 'roxo', atendimento: 'teal', financeiro: 'verde', acessos: 'cinza' }
// Tons claros das mesmas cores, para a linha do caminho sobre fundo escuro
const LUZ: Record<AppId, string> = { marketing: '#ed93b1', vendas: '#85b7eb', contratos: '#fac775', ia: '#afa9ec', atendimento: '#5dcaa5', financeiro: '#a9d06d', acessos: '#d3d1c7' }
// Na ordem em que o cliente passa pela empresa
const ORDEM: AppId[] = ['marketing', 'vendas', 'contratos', 'ia', 'atendimento', 'financeiro', 'acessos']
const TABELA_BASE: Record<AppId, TabelaId> = { vendas: 'oportunidades', marketing: 'campanhas', atendimento: 'chamados', contratos: 'contratos', financeiro: 'faturas', ia: 'agentes', acessos: 'usuarios' }
const ALCANCE = ['', 'Só o que está com você', 'Você e a sua equipe', 'A área toda']
const SITUACAO = { bom: 'Em ordem', atencao: 'Pede atenção', ruim: 'Precisa agir' } as const

export function Inicio({ exibicao, aviso }: { exibicao?: string; aviso?: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const u = acesso.usuario!
  const apps = acesso.appsDisponiveis()
  const geral = acesso.pode('iniciogeral', 'ler')
  const abas: { id: string; nome: string; app?: AppId }[] = [
    ...(geral ? [{ id: 'geral', nome: 'Geral da empresa' }, { id: 'indicadores', nome: 'Indicadores' }] : apps.length > 1 ? [{ id: 'minhas', nome: 'Minhas áreas' }] : []),
    ...ORDEM.filter((id) => apps.some((a) => a.id === id)).map((id) => ({ id, nome: NOME_AREA[id], app: id })),
  ]
  const atual = abas.find((a) => a.id === exibicao) ?? abas[0]
  const negada = exibicao && !abas.some((a) => a.id === exibicao)
  const meuPedido = pedidosDeAcesso(banco).find((p) => p.membro.id === u.id)?.chamado

  // O que esta pessoa pode ver
  const meu = useMemo<Leitor>(() => ({ ve: (t) => acesso.pode(t, 'ler'), lista: (t, l) => acesso.filtrar(t, l), campo: acesso.campo, nomes: () => true }), [acesso])
  // Geral da empresa: soma tudo, mas só cita nome se a pessoa puder ler aquela tabela inteira
  const tudo = useMemo<Leitor>(() => ({ ve: () => true, lista: (_t, l) => l, campo: () => 3, nomes: (t) => acesso.nivel(t, 'ler') === 3 }), [acesso])

  const h = new Date().getHours()
  const saudacao = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const equipes = u.equipes.map((id) => banco.equipes.find((e) => e.id === id)).filter((e) => !!e)

  return (
    <div className="inicio">
      {(aviso || negada) && <div className="aviso alerta">{aviso ?? 'Essa exibição não está liberada para você. Mostrando a sua.'}</div>}
      <header className="inicio-topo">
        <div>
          <h1>{saudacao}, {u.nome.split(' ')[0]}</h1>
          <div className="linha-tags">
            <span className="mini">{hoje.charAt(0).toUpperCase() + hoje.slice(1)}</span>
            {u.admin && <Tag cor="coral">Administrador</Tag>}
            {equipes.map((e) => <Tag key={e.id} cor={e.cor}>{e.nome}</Tag>)}
          </div>
        </div>
        <div className="atalhos">
          {acesso.temApp('vendas') && acesso.pode('oportunidades', 'criar') && <a className="botao-link secundario" href="#/vendas/oportunidades">Nova oportunidade</a>}
          {acesso.temApp('atendimento') && acesso.pode('chamados', 'criar') && acesso.areasDe('atendimento').some((a) => a.id === 'fila') && <a className="botao-link secundario" href="#/atendimento/fila">Novo chamado</a>}
          <a className="botao-link" href="#/ajuda">Pedir ajuda a outra área</a>
        </div>
      </header>

      {abas.length > 1 && (
        <nav className="exibicoes-inicio" aria-label="Exibições do início">
          {abas.map((a) => (
            <a key={a.id} href={`#/inicio/${a.id}`} className={a.id === atual?.id ? 'ativa' : ''} aria-current={a.id === atual?.id ? 'page' : undefined}>
              {a.app && <i style={{ background: TONS[COR_AREA[a.app]].medio }} aria-hidden="true" />}{a.nome}
            </a>
          ))}
        </nav>
      )}

      {!atual ? <p className="vazio">Você ainda não tem acesso a nenhum aplicativo. {meuPedido ? `O seu pedido (${meuPedido.numero}) está com ${nomeEquipe(banco, meuPedido.equipeId)}: assim que escolherem as suas equipes, eles aparecem aqui.` : 'Peça na Central de ajuda, no assunto “Acesso a sistema”.'}</p>
        : atual.id === 'geral' ? <GeralEmpresa leitor={tudo} />
          : atual.id === 'indicadores' ? <Indicadores />
          : atual.id === 'minhas' ? <MinhasAreas leitor={meu} apps={ORDEM.filter((id) => apps.some((a) => a.id === id))} />
            : <VisaoArea r={resumirArea(banco, meu, atual.app!)} />}

      {['geral', 'minhas'].includes(atual?.id ?? '') && <SeusApps />}
    </div>
  )
}

// ---------------------------------------------------------------------
// Geral da empresa (Diretoria)
// ---------------------------------------------------------------------
function GeralEmpresa({ leitor }: { leitor: Leitor }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const g = resumirEmpresa(banco, leitor, ORDEM)
  return (
    <>
      <section className="faixa-empresa">
        <p className="frase-empresa">{g.frase}</p>
        <h2 className="so-leitor">O caminho do cliente dentro da empresa</h2>
        <ol className="linha-cliente">
          {g.estacoes.map((e) => {
            const dentro = (
              <>
                <span className="estacao-nome">{e.nome}</span>
                <span className="estacao-ponto" aria-hidden="true" />
                <strong>{e.valor}</strong>
                <span className="estacao-detalhe">{e.detalhe}</span>
                {e.alerta && <span className={`estacao-alerta ${e.tom}`}>{e.alerta}</span>}
              </>
            )
            return <li key={e.nome} style={{ ['--luz' as string]: LUZ[e.app] }}>{acesso.temApp(e.app) ? <a href={`#/inicio/${e.app}`}>{dentro}</a> : <div>{dentro}</div>}</li>
          })}
        </ol>
      </section>
      <div className="duas-colunas inicio-geral">
        <section>
          <h2 className="titulo-secao">Como está cada área</h2>
          <TabelaAreas areas={g.areas} />
        </section>
        <section>
          <h2 className="titulo-secao">O que pede atenção</h2>
          <ListaAtencao itens={g.atencao} limite={8} vazio="Nada pedindo atenção hoje." />
        </section>
      </div>
    </>
  )
}

// Só números somados: não mostra nome de cliente nem de pessoa
function Indicadores() {
  const { banco } = useDados()
  return (
    <>
      {indicadores(banco).map((g) => (
        <section key={g.grupo}>
          <h2 className="titulo-secao">{g.grupo}</h2>
          <div className="grade-indicadores">{g.itens.map((i) => <Indicador key={i.nome} rotulo={i.nome} valor={i.valor} detalhe={i.detalhe} tom={i.tom} />)}</div>
        </section>
      ))}
      <p className="mini">Últimos 30 dias, calculado do que está no CRM. Onde ainda não há dado, aparece um traço.</p>
    </>
  )
}

function MinhasAreas({ leitor, apps }: { leitor: Leitor; apps: AppId[] }) {
  const { banco } = useDados()
  const areas = apps.map((a) => resumirArea(banco, leitor, a))
  return (
    <>
      <div className="duas-colunas inicio-geral">
        <section>
          <h2 className="titulo-secao">Suas áreas hoje</h2>
          <TabelaAreas areas={areas} />
        </section>
        <section>
          <h2 className="titulo-secao">O que pede atenção</h2>
          <ListaAtencao itens={areas.flatMap((a) => a.atencao)} limite={8} vazio="Tudo em ordem nas suas áreas." />
        </section>
      </div>
      <h2 className="titulo-secao">Em gráfico</h2>
      <div className="graficos-areas">
        {areas.slice(0, 4).map((a) => a.graficos[0] && (
          <div key={a.app} style={{ ['--s1' as string]: TONS[COR_AREA[a.app]].medio }}><Grafico g={a.graficos[0]} area={NOME_AREA[a.app]} /></div>
        ))}
      </div>
    </>
  )
}

function Grafico({ g, area }: { g: ResumoArea['graficos'][number]; area?: string }) {
  const fmt = (v: number | null) => (g.moeda ? reais(v ?? 0) : numero(v ?? 0))
  return (
    <Painel titulo={area ? `${area}: ${g.titulo.charAt(0).toLowerCase()}${g.titulo.slice(1)}` : g.titulo}>
      {g.dados.every((d) => !d.valor) ? <p className="vazio">Sem registros por enquanto.</p>
        : g.tipo === 'barras' ? <GraficoBarras dados={g.dados} fmt={fmt} /> : g.tipo === 'colunas' ? <GraficoColunas dados={g.dados} fmt={fmt} altura={170} /> : <GraficoLinha dados={g.dados} fmt={fmt} altura={170} />}
    </Painel>
  )
}

function TabelaAreas({ areas }: { areas: ResumoArea[] }) {
  const acesso = useAcesso()
  return (
    <div className="areas-resumo">
      {areas.map((r) => {
        const app = APPS.find((a) => a.id === r.app)!
        const dentro = (
          <>
            <span className="app-sigla" style={{ background: app.cor }}>{app.sigla}</span>
            <span className="area-texto"><strong>{NOME_AREA[r.app]} <span className={`situacao ${r.situacao}`}>{SITUACAO[r.situacao]}</span></strong><span>{r.frase}</span></span>
            <span className="area-numeros">{r.numeros.slice(0, 3).map((n) => <span key={n.rotulo}><b className={n.tom === 'ruim' ? 'neg' : n.tom === 'bom' ? 'pos' : ''}>{n.valor}</b><span>{n.rotulo}</span></span>)}</span>
          </>
        )
        return acesso.temApp(r.app) ? <a key={r.app} className="area-linha" href={`#/inicio/${r.app}`}>{dentro}</a> : <div key={r.app} className="area-linha">{dentro}</div>
      })}
    </div>
  )
}

function ListaAtencao({ itens, limite, vazio, semArea }: { itens: AtencaoResumo[]; limite: number; vazio: string; semArea?: boolean }) {
  const acesso = useAcesso()
  if (itens.length === 0) return <div className="tudo-em-dia"><span aria-hidden="true">✓</span><strong>{vazio}</strong></div>
  return (
    <div className="lista-atencao">
      {itens.slice(0, limite).map((a) => {
        const abre = acesso.temApp(a.ir.split('/')[0] as AppId)
        const dentro = <><span className={`marca-tom ${a.tom}`} aria-hidden="true" /><span className="linha-principal"><strong>{a.texto}</strong><span className="mini">{semArea ? a.detalhe : `${NOME_AREA[a.app]}: ${a.detalhe}`}</span></span></>
        return abre
          ? <button key={a.id} className="linha-acao" onClick={() => irPara(a.ir)}>{dentro}{a.decisao && acesso.pode(...a.decisao) && <Tag cor="ambar">Decidir</Tag>}<span className="seta">›</span></button>
          : <div key={a.id} className="linha-acao parada">{dentro}</div>
      })}
    </div>
  )
}

// ---------------------------------------------------------------------
// Uma área
// ---------------------------------------------------------------------
function VisaoArea({ r }: { r: ResumoArea }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const app = APPS.find((a) => a.id === r.app)!
  const cor = TONS[COR_AREA[r.app]]
  const naFila = useFila(r.app)
  const alcance = ALCANCE[acesso.nivel(TABELA_BASE[r.app], 'ler')]
  const areas = acesso.areasDe(r.app)
  const temPainel = areas.some((a) => a.id === 'paineis')
  // Acessos não tem painel: o pedido é atendido por quem entrega acesso, na fila dele
  const entrega = r.app === 'acessos' ? equipeDeAcesso(banco) : undefined
  const pedidos = pedidosDeAcesso(banco).length
  const veFila = !!entrega && acesso.temApp('atendimento') && acesso.equipesDoApp('atendimento').some((e) => e.id === entrega.id)
  return (
    <div className="visao-area" style={{ ['--s1' as string]: cor.medio, ['--claro' as string]: cor.claro, ['--forte' as string]: cor.forte }}>
      <section className="faixa-area">
        <div className="faixa-area-topo"><span className="app-sigla" style={{ background: app.cor }}>{app.sigla}</span><strong>{app.nome}</strong><span className="mini">{alcance}</span></div>
        <p className="frase-empresa">{r.frase}</p>
        <dl className="numeros-area">
          {r.numeros.map((n) => <div key={n.rotulo}><dt>{n.rotulo}</dt><dd className={n.tom === 'ruim' ? 'neg' : n.tom === 'bom' ? 'pos' : ''}>{n.valor}</dd>{n.detalhe && <dd className="detalhe">{n.detalhe}</dd>}</div>)}
        </dl>
      </section>
      <div className="duas-colunas">
        {r.graficos.map((g) => <Grafico key={g.titulo} g={g} />)}
      </div>
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="O que pede atenção"><ListaAtencao itens={r.atencao} limite={6} vazio="Tudo em ordem por aqui." semArea /></Painel>
        <Painel titulo="Onde resolver">
          {temPainel && <a className="ir-painel" href={`#/${r.app}/paineis`}><span className="linha-principal"><strong>{r.app === 'atendimento' ? 'Painel do Agente' : `Painel ${DA_AREA[r.app]}`}</strong><span className="mini">{naFila === 0 ? 'Fila vazia agora' : `${numero(naFila)} ${naFila === 1 ? 'item' : 'itens'} na fila para assumir ou resolver`}</span></span><span className="seta">›</span></a>}
          {entrega && <a className="ir-painel" href={veFila ? '#/atendimento/paineis' : '#/acessos/solicitacoes'}><span className="linha-principal"><strong>{veFila ? 'Painel do Agente' : 'Pedidos de acesso'}</strong><span className="mini">{pedidos === 0 ? `Nenhum pedido de acesso em aberto. Quem atende é a equipe ${entrega.nome}` : `${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'} de acesso com a equipe ${entrega.nome}`}</span></span><span className="seta">›</span></a>}
          <div className="chips-areas">{areas.filter((a) => a.id !== 'paineis').map((a) => <a key={a.id} href={`#/${r.app}/${a.id}`}>{a.nome}</a>)}</div>
        </Painel>
      </div>
    </div>
  )
}

// Quantos registros diferentes estão no painel de fila daquele aplicativo
function useFila(app: AppId) {
  const ctx = useContexto()
  const { banco } = useDados()
  return useMemo(() => {
    if (!ctx) return 0
    const painel = banco.paineis.find((p) => p.app === app && p.sistema && p.formato === 'fila')
    const vistos = new Set<string>()
    for (const c of painel?.componentes ?? []) {
      const ex = c.visual === 'fila' && banco.exibicoes.find((e) => e.id === c.exibicaoId)
      if (!ex) continue
      const res = executar(ex, ctx)
      if (!res.semAcesso) for (const l of res.linhas) vistos.add(`${ex.tabela}:${(l as { id: string }).id}`)
    }
    return vistos.size
  }, [ctx, banco, app])
}

function SeusApps() {
  const acesso = useAcesso()
  return (
    <>
      <h2 className="titulo-secao">Seus aplicativos</h2>
      <div className="apps-inicio">
        {acesso.appsDisponiveis().map((a) => (
          <a key={a.id} href={`#/${a.id}/${acesso.areasDe(a.id)[0].id}`}>
            <span className="app-sigla grande" style={{ background: a.cor }}>{a.sigla}</span>
            <span className="linha-principal"><strong>{a.nome}</strong><span className="mini">{a.descricao}</span></span>
          </a>
        ))}
      </div>
    </>
  )
}
