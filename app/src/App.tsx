import { useEffect, useState, type ReactElement } from 'react'
import { ProvedorDados, useAcesso, useDados } from './lib/store'
import { type AppId } from './lib/acessos'
import { podePortal, NOME_PAPEL, type AcaoPortal } from './lib/permissoes'
import { NOME_EMPRESA } from './data/seed'
import { COR_EQUIPE_HEX } from './lib/formato'
import { Avatar, Tag } from './components/ui'
import { Entrada } from './pages/Entrada'
import { Equipes, Usuarios, Solicitacoes, AuditoriaAcessos } from './pages/Acessos'
import { ResumoVendas, Oportunidades, Contas } from './pages/Vendas'
import { CatalogoInterno, ConsumoInterno } from './pages/Comum'
import { FilaChamados, DadosClientes, Contratos, Modelos, Resultado, Faturas, AgentesInterno } from './pages/Operacao'
import { InicioPortal, CrmPortal, AgentesPortal, ConsumoPortal, ContratarPortal, ChamadosPortal, MembrosPortal, ContratosPortal } from './pages/Portal'

function useRota() {
  const ler = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [partes, setPartes] = useState(ler())
  useEffect(() => {
    const ouvir = () => setPartes(ler())
    window.addEventListener('hashchange', ouvir)
    return () => window.removeEventListener('hashchange', ouvir)
  }, [])
  return partes
}

const ir = (caminho: string) => { window.location.hash = `/${caminho}` }

// ---------------- Tela interna (LN) ----------------
const PAGINAS: Record<string, () => ReactElement> = {
  'vendas/resumo': () => <ResumoVendas />,
  'vendas/oportunidades': () => <Oportunidades />,
  'vendas/contas': () => <Contas />,
  'vendas/catalogo': () => <CatalogoInterno />,
  'atendimento/fila': () => <FilaChamados />,
  'atendimento/clientes': () => <Contas somenteLeitura />,
  'atendimento/dados': () => <DadosClientes />,
  'contratos/contratos': () => <Contratos />,
  'contratos/modelos': () => <Modelos />,
  'financeiro/resultado': () => <Resultado />,
  'financeiro/faturas': () => <Faturas />,
  'financeiro/consumo': () => <ConsumoInterno />,
  'ia/agentes': () => <AgentesInterno />,
  'ia/consumo': () => <ConsumoInterno />,
  'ia/catalogo': () => <CatalogoInterno />,
  'acessos/usuarios': () => <Usuarios />,
  'acessos/equipes': () => <Equipes />,
  'acessos/solicitacoes': () => <Solicitacoes />,
  'acessos/auditoria': () => <AuditoriaAcessos />,
}

function Inicio() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const apps = acesso.appsDisponiveis()
  const u = acesso.usuario!
  const pedidos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente').length
  const meusChamados = banco.chamados.filter((c) => c.responsavelId === u.id && !['entregue', 'recusado'].includes(c.status)).length
  return (
    <div className="inicio">
      <h1>Olá, {u.nome.split(' ')[0]}</h1>
      <p className="sub">
        {u.admin ? 'Administrador · acesso total' : u.equipes.map((id) => banco.equipes.find((e) => e.id === id)).filter(Boolean).map((e) => e!.nome).join(' · ') || 'Sem equipe'}
      </p>
      {(pedidos > 0 && acesso.pode('usuarios', 'editar')) || meusChamados > 0 ? (
        <div className="pendencias">
          {pedidos > 0 && acesso.pode('usuarios', 'editar') && <button className="pendencia" onClick={() => ir('acessos/solicitacoes')}><strong>{pedidos}</strong> pedido{pedidos > 1 ? 's' : ''} de acesso esperando liberação</button>}
          {meusChamados > 0 && acesso.temApp('atendimento') && <button className="pendencia" onClick={() => ir('atendimento/fila')}><strong>{meusChamados}</strong> chamado{meusChamados > 1 ? 's' : ''} com você</button>}
        </div>
      ) : null}
      <h2>Seus aplicativos</h2>
      {apps.length === 0 ? <p className="vazio">Você ainda não tem acesso a nenhum aplicativo. Fale com um administrador.</p> : (
        <div className="grade-apps">
          {apps.map((a) => (
            <button key={a.id} className="cartao-app" onClick={() => ir(`${a.id}/${acesso.areasDe(a.id)[0].id}`)}>
              <span className="app-sigla grande" style={{ background: a.cor }}>{a.sigla}</span>
              <strong>{a.nome}</strong>
              <span>{a.descricao}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Interno({ partes }: { partes: string[] }) {
  const acesso = useAcesso()
  const { usuario, sair, banco } = useDados()
  const [menuApps, setMenuApps] = useState(false)
  const apps = acesso.appsDisponiveis()
  const appId = partes[0] as AppId | undefined
  const app = apps.find((a) => a.id === appId)
  const areas = app ? acesso.areasDe(app.id) : []
  const area = areas.find((a) => a.id === partes[1]) ?? areas[0]
  const pedidos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente').length
  useEffect(() => setMenuApps(false), [appId])

  const pagina = app && area ? PAGINAS[`${app.id}/${area.id}`] : null
  return (
    <div className="sistema">
      <header className="topo">
        <button className="marca-topo" onClick={() => ir('')}>{NOME_EMPRESA}</button>
        <div className="seletor-app">
          <button className="botao-apps" onClick={() => setMenuApps(!menuApps)} aria-expanded={menuApps} aria-label="Trocar de aplicativo">
            <span className="grade-icone" aria-hidden="true">⋮⋮⋮</span>
            {app ? app.nome : 'Aplicativos'}
          </button>
          {menuApps && (
            <div className="menu-apps" role="menu">
              {apps.map((a) => (
                <button key={a.id} role="menuitem" className={a.id === app?.id ? 'ativo' : ''} onClick={() => ir(`${a.id}/${acesso.areasDe(a.id)[0].id}`)}>
                  <span className="app-sigla" style={{ background: a.cor }}>{a.sigla}</span>
                  <span>{a.nome}</span>
                </button>
              ))}
              {apps.length === 0 && <span className="mini">Nenhum aplicativo liberado.</span>}
            </div>
          )}
        </div>
        <div className="topo-direita">
          {usuario?.admin && <Tag cor="coral">Administrador</Tag>}
          {!usuario?.admin && usuario?.equipes.map((id) => {
            const e = banco.equipes.find((x) => x.id === id)
            return e ? <span key={id} className="ponto-equipe" title={e.nome} style={{ background: COR_EQUIPE_HEX[e.cor] }} /> : null
          })}
          <span className="nome-topo"><Avatar nome={usuario?.nome ?? ''} /> {usuario?.nome}</span>
          <button className="secundario pequeno" onClick={sair}>Sair</button>
        </div>
      </header>
      <div className={`corpo ${app ? '' : 'sem-lateral'}`}>
        {app && (
          <nav className="lateral" aria-label={app.nome}>
            <div className="lateral-app"><span className="app-sigla" style={{ background: app.cor }}>{app.sigla}</span>{app.nome}</div>
            {areas.map((a) => (
              <a key={a.id} href={`#/${app.id}/${a.id}`} className={a.id === area?.id ? 'ativo' : ''}>
                {a.nome}
                {a.id === 'solicitacoes' && pedidos > 0 && <span className="bolinha">{pedidos}</span>}
              </a>
            ))}
          </nav>
        )}
        <main className="conteudo">
          <div className="faixa-maquete">Maquete · dados de exemplo salvos só neste navegador</div>
          {pagina ? pagina() : <>{appId && !app && <div className="aviso alerta">Você não tem acesso a esse aplicativo. Estes são os seus:</div>}<Inicio /></>}
        </main>
      </div>
    </div>
  )
}

// ---------------- Portal do cliente ----------------
const AREAS_PORTAL: { id: string; nome: string; acao?: AcaoPortal }[] = [
  { id: 'inicio', nome: 'Início' },
  { id: 'crm', nome: 'CRM', acao: 'usar_crm' },
  { id: 'agentes', nome: 'Meus agentes', acao: 'ver_agentes' },
  { id: 'consumo', nome: 'Consumo', acao: 'ver_consumo' },
  { id: 'contratar', nome: 'Contratar', acao: 'contratar' },
  { id: 'chamados', nome: 'Chamados', acao: 'abrir_chamado' },
  { id: 'contratos', nome: 'Contratos', acao: 'ver_contratos' },
  { id: 'membros', nome: 'Membros', acao: 'gerir_membros' },
]

function Portal({ partes }: { partes: string[] }) {
  const { usuario, visivel, sair } = useDados()
  const areas = AREAS_PORTAL.filter((a) => !a.acao || podePortal(usuario?.papel, a.acao))
  const area = areas.find((a) => a.id === partes[0]) ?? areas[0]
  const conta = visivel.contas[0]
  const pendentes = visivel.membros.filter((m) => m.status === 'pendente').length
  const irPara = (r: string) => ir(r)
  const paginas: Record<string, ReactElement> = {
    inicio: <InicioPortal irPara={irPara} />,
    crm: <CrmPortal />,
    agentes: <AgentesPortal />,
    consumo: <ConsumoPortal />,
    contratar: <ContratarPortal irPara={irPara} />,
    chamados: <ChamadosPortal />,
    contratos: <ContratosPortal />,
    membros: <MembrosPortal />,
  }
  return (
    <div className="sistema portal">
      <header className="topo">
        <span className="marca-topo">{conta?.nome}</span>
        <span className="mini claro">Portal do cliente · {NOME_EMPRESA}</span>
        <div className="topo-direita">
          <span className="nome-topo"><Avatar nome={usuario?.nome ?? ''} /> {usuario?.nome} · {usuario?.papel ? NOME_PAPEL[usuario.papel] : ''}</span>
          <button className="secundario pequeno" onClick={sair}>Sair</button>
        </div>
      </header>
      <div className="corpo">
        <nav className="lateral" aria-label="Portal">
          {areas.map((a) => (
            <a key={a.id} href={`#/${a.id}`} className={a.id === area.id ? 'ativo' : ''}>
              {a.nome}
              {a.id === 'membros' && pendentes > 0 && <span className="bolinha">{pendentes}</span>}
            </a>
          ))}
        </nav>
        <main className="conteudo">
          <div className="faixa-maquete">Maquete · você só enxerga os dados da sua empresa</div>
          {paginas[area.id]}
        </main>
      </div>
    </div>
  )
}

function Sistema() {
  const { usuario } = useDados()
  const partes = useRota()
  if (!usuario) return <Entrada />
  return usuario.tipo === 'interno' ? <Interno partes={partes} /> : <Portal partes={partes} />
}

export default function App() {
  return (
    <ProvedorDados>
      <Sistema />
    </ProvedorDados>
  )
}

