import { useEffect, useState, type ReactElement } from 'react'
import { ProvedorDados, useAcesso, useDados } from './lib/store'
import { type AppId } from './lib/acessos'
import { podePortal, NOME_PAPEL, type AcaoPortal } from './lib/permissoes'
import { NOME_EMPRESA } from './data/base'
import { UAI, PORTAL } from './data/edicao'
import { COR_EQUIPE_HEX } from './lib/formato'
import { Avatar, Tag } from './components/ui'
import type { Banco } from './types'
import { Entrada } from './pages/Entrada'
import { EntradaReal } from './pages/EntradaReal'
import { MinhaConta } from './pages/MinhaConta'
import { Conexoes } from './pages/Conexoes'
import { CaixaInterno, CaixaPortal, temCaixa } from './pages/Caixa'
import { Novidades } from './pages/Novidades'
import { agentesParaMim, FalarComAgente } from './components/papo'
import { Combinados, MeuDia, Reunioes } from './pages/Gestao'
import { Iniciativas, PessoasGestao, SaudeSemana } from './pages/GestaoPessoas'
import { Sentinelas } from './pages/Sentinelas'
import { EMPRESA_PRINCIPAL } from './data/base'
import { Equipes, Usuarios, Solicitacoes, AuditoriaAcessos } from './pages/Acessos'
import { RegrasSeguranca } from './pages/Seguranca'
import { Oportunidades } from './pages/Vendas'
import { ResumoVendas, Atividades, Propostas, Metas } from './pages/VendasExtras'
import { CatalogoInterno, ConsumoInterno } from './pages/Comum'
import { ListaContas, UsuariosClientes } from './pages/Clientes'
import { PainelAtendimento, FilaChamados, PrazosSla, BaseConhecimento, DadosClientes } from './pages/Atendimento'
import { JanelaChamado } from './pages/Chamado'
import { contar } from './lib/contadores'
import { Lateral } from './components/lateral'
import { JanelaProblema, Problemas } from './pages/Problemas'
import { CentralAjuda } from './pages/Ajuda'
import { PainelJuridico, ContratosJuridico, Renovacoes, Lgpd, Modelos } from './pages/Juridico'
import { Resultado, ReceitaRecorrente, Faturas, Inadimplencia, CustosFixos } from './pages/Financeiro'
import { SaudeAgentes, Incidentes } from './pages/IA'
import { AgentesIA } from './pages/Agentes'
import { ModelosAgente } from './pages/ModelosAgente'
import { Implantacoes } from './pages/Implantacoes'
import { ConversasLN } from './pages/Conversas'
import { Auditor } from './pages/Auditor'
import { AgendasLN } from './pages/Agenda'
import { Execucoes } from './pages/Execucoes'
import { Fornecedores } from './pages/Fornecedores'
import { AgendaPortal, AprovarPortal, ConversasPortal, PrivacidadePortal, ResultadosPortal } from './pages/PortalOperacao'
import { Inicio } from './pages/Inicio'
import { BuscaGlobal, Sino } from './pages/Topo'
import { ConexaoMeta, ProjetosMkt, PublicosMkt, ResumoCampanhas, VerbaMkt, VisaoMeta } from './pages/Marketing'
import { Campanhas, Criativos, Leads } from './pages/MarketingCampanhas'
import { PaineisDoApp } from './pages/Paineis'
import { Desenvolvimento } from './pages/Desenvolvimento'
import { InicioAssinante, PrivacidadeAssinante } from './pages/PortalAssinante'
import { InicioPortal, CrmPortal, AgentesPortal, ConsumoPortal, ContratarPortal, ChamadosPortal, MembrosPortal, ContratosPortal } from './pages/Portal'

function useRota() {
  const ler = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [partes, setPartes] = useState(ler())
  useEffect(() => {
    const ouvir = () => { setPartes(ler()); document.querySelector('.conteudo')?.scrollTo(0, 0) }
    window.addEventListener('hashchange', ouvir)
    return () => window.removeEventListener('hashchange', ouvir)
  }, [])
  return partes
}

const ir = (caminho: string) => { window.location.hash = `/${caminho}` }

// Aparece quando o Painel de Acessos barra uma gravação. Na prática é raro: a tela já esconde o que a pessoa não pode.
function Bloqueio() {
  const { bloqueio, fecharBloqueio } = useDados()
  if (!bloqueio) return null
  return <div className="aviso alerta bloqueio" role="alert"><span><strong>Não foi salvo.</strong> {bloqueio}{bloqueio.includes('modo privado') ? '' : ' Quem libera é o Painel de Acessos.'}</span><button className="texto" onClick={fecharBloqueio}>Fechar</button></div>
}

// ---------------- Tela interna (LN) ----------------
type Pagina = (id?: string) => ReactElement
const PAGINAS: Record<string, Pagina> = {
  'gestao/meudia': () => <MeuDia />,
  'gestao/reunioes': (id) => <Reunioes key={id ?? 'lista'} abrirId={id} />,
  'gestao/combinados': () => <Combinados />,
  'gestao/pessoas': () => <PessoasGestao />,
  'gestao/iniciativas': () => <Iniciativas />,
  'gestao/saude': () => <SaudeSemana />,
  'gestao/novidades': () => <Novidades contaId={EMPRESA_PRINCIPAL} />,
  'ia/sentinelas': () => <Sentinelas />,
  'vendas/paineis': (id) => <PaineisDoApp app="vendas" abrirId={id} />,
  'atendimento/paineis': (id) => <PaineisDoApp app="atendimento" abrirId={id} />,
  'contratos/paineis': (id) => <PaineisDoApp app="contratos" abrirId={id} />,
  'financeiro/paineis': (id) => <PaineisDoApp app="financeiro" abrirId={id} />,
  'ia/paineis': (id) => <PaineisDoApp app="ia" abrirId={id} />,
  'ia/desenvolvimento': () => <Desenvolvimento />,
  'vendas/resumo': () => <ResumoVendas />,
  'vendas/atividades': () => <Atividades />,
  'vendas/oportunidades': (id) => <Oportunidades key={id ?? 'quadro'} abrirId={id} />,
  'vendas/propostas': (id) => <Propostas key={id ?? 'lista'} abrirId={id} />,
  'vendas/contas': (id) => <ListaContas key={id ?? 'lista'} base="vendas/contas" abrirId={id} modo="vendas" />,
  'vendas/metas': () => <Metas />,
  'vendas/modelos': (id) => <ModelosAgente key={id ?? 'lista'} abrirId={id} />,
  'vendas/catalogo': () => <CatalogoInterno />,
  'marketing/paineis': (id) => <PaineisDoApp app="marketing" abrirId={id} />,
  'marketing/resumo': () => <ResumoCampanhas />,
  'marketing/projetos': () => <ProjetosMkt />,
  'marketing/campanhas': (id) => <Campanhas key={id ?? 'lista'} abrirId={id} />,
  'marketing/meta': () => <VisaoMeta />,
  'marketing/criativos': (id) => <Criativos key={id ?? 'quadro'} abrirId={id} />,
  'marketing/publicos': () => <PublicosMkt />,
  'marketing/leads': (id) => <Leads key={id ?? 'lista'} abrirId={id} />,
  'marketing/verba': () => <VerbaMkt />,
  'marketing/conexao': () => <ConexaoMeta />,
  'atendimento/painel': () => <PainelAtendimento />,
  'atendimento/fila': (id) => <FilaChamados key={id ?? 'fila'} abrirId={id} />,
  'atendimento/problemas': () => <Problemas />,
  'atendimento/clientes': (id) => <ListaContas key={id ?? 'lista'} base="atendimento/clientes" abrirId={id} modo="atendimento" />,
  'atendimento/usuarios': () => <UsuariosClientes />,
  'atendimento/conhecimento': () => <BaseConhecimento />,
  'atendimento/sla': () => <PrazosSla />,
  'atendimento/dados': () => <DadosClientes />,
  'atendimento/conversas': (id) => <ConversasLN key={id ?? 'lista'} abrirId={id} />,
  'atendimento/agendas': (id) => <AgendasLN key={id ?? 'lista'} abrirId={id} base="atendimento/agendas" />,
  'contratos/painel': () => <PainelJuridico />,
  'contratos/contratos': (id) => <ContratosJuridico key={id ?? 'lista'} abrirId={id} />,
  'contratos/renovacoes': () => <Renovacoes />,
  'contratos/lgpd': () => <Lgpd />,
  'contratos/fornecedores': () => <Fornecedores />,
  'contratos/modelos': () => <Modelos />,
  'financeiro/resultado': () => <Resultado />,
  'financeiro/recorrente': () => <ReceitaRecorrente />,
  'financeiro/faturas': () => <Faturas />,
  'financeiro/inadimplencia': () => <Inadimplencia />,
  'financeiro/caixa': () => <CaixaInterno />,
  'financeiro/custos': () => <CustosFixos />,
  'financeiro/consumo': () => <ConsumoInterno />,
  'ia/saude': () => <SaudeAgentes />,
  'ia/agentes': (id) => <AgentesIA key={id ?? 'lista'} abrirId={id} />,
  'ia/modelos': (id) => <ModelosAgente key={id ?? 'lista'} abrirId={id} />,
  'ia/conversas': (id) => <ConversasLN key={id ?? 'lista'} abrirId={id} />,
  'ia/auditor': (id) => <Auditor key={id ?? 'lista'} abrirId={id} />,
  'ia/agendas': (id) => <AgendasLN key={id ?? 'lista'} abrirId={id} base="ia/agendas" />,
  'ia/execucoes': (id) => <Execucoes key={id ?? 'lista'} abrirId={id} />,
  'ia/implantacoes': (id) => <Implantacoes key={id ?? 'quadro'} abrirId={id} />,
  'ia/incidentes': (id) => <Incidentes key={id ?? 'lista'} abrirId={id} />,
  'ia/consumo': () => <ConsumoInterno />,
  'ia/catalogo': () => <CatalogoInterno />,
  'acessos/usuarios': (id) => <Usuarios key={id ?? 'lista'} abrirId={id} />,
  'acessos/equipes': () => <Equipes />,
  'acessos/solicitacoes': () => <Solicitacoes />,
  'acessos/seguranca': () => <RegrasSeguranca />,
  'acessos/conexoes': () => <Conexoes />,
  'acessos/auditoria': () => <AuditoriaAcessos />,
}

function NomeNoTopo({ extra }: { extra?: string }) {
  const { usuario, modo, espiando } = useDados()
  const [aberta, setAberta] = useState(false)
  const nome = <><Avatar nome={usuario?.nome ?? ''} /> <span>{usuario?.nome}{extra ? `, ${extra}` : ''}</span></>
  if (modo === 'exemplo' || espiando) return <span className="nome-topo">{nome}</span>
  return <><button className="nome-topo" onClick={() => setAberta(true)} title="Minha conta" aria-label="Minha conta">{nome}</button>{aberta && <MinhaConta fechar={() => setAberta(false)} />}</>
}

function IconeApps() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {[0, 6, 12].flatMap((y) => [0, 6, 12].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" rx="1" fill="currentColor" />))}
    </svg>
  )
}

/** No topo, o tempo todo: os agentes estão trabalhando? */
function SituacaoAgentes() {
  const { banco, modo } = useDados()
  const acesso = useAcesso()
  const lista = acesso.filtrar('agentes', banco.agentes).filter((a) => a.status === 'ativo' || (a.status === 'pausado' && a.pausadoPor === 'limite')) // pausado por alguém é escolha, não problema
  if (!lista.length || !acesso.temApp('ia')) return null
  const daqui = lista.some((a) => !a.externo), semIA = modo === 'real' && daqui && !banco.config.agentes.iaLigada
  if (semIA) return <a className="pilula-topo atencao" href={acesso.pode('configuracoes', 'ler') && acesso.temApp('acessos') ? '#/acessos/conexoes' : '#/ia/saude'}><i />IA desligada</a>
  const comProblema = new Set(banco.incidentes.filter((i) => !i.resolvido && i.tipo !== 'lentidao').map((i) => i.agenteId)), bem = lista.filter((a) => a.status === 'ativo' && !comProblema.has(a.id)).length
  return <a className={`pilula-topo ${bem < lista.length ? 'atencao' : ''}`} href="#/ia/saude" title="Agentes no ar e sem incidente aberto"><i />{bem < lista.length ? `${bem} de ${lista.length} agentes bem` : `${bem} ${bem === 1 ? 'agente' : 'agentes'} no ar`}</a>
}

function IconeOlho({ fechado }: { fechado: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" />{fechado && <path d="M4 4l16 16" />}</svg>
}

function IconeConversa() {
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.4 2.8A.4.4 0 0 1 3 13.5V11A1.5 1.5 0 0 1 2 9.5z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M5 5.5h6M5 7.8h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
}

function Interno({ partes }: { partes: string[] }) {
  const acesso = useAcesso()
  const { usuario, sair, banco, modo, privado, trocarPrivado } = useDados()
  const [menuApps, setMenuApps] = useState(false)
  const [falando, setFalando] = useState(false)
  const temAgente = agentesParaMim(banco, usuario).length > 0
  const apps = acesso.appsDisponiveis()
  const appId = partes[0] as AppId | undefined
  const app = apps.find((a) => a.id === appId)
  const areas = app ? acesso.areasDe(app.id) : []
  const area = areas.find((a) => a.id === partes[1]) ?? areas[0]
  useEffect(() => setMenuApps(false), [appId])

  const ajuda = partes[0] === 'ajuda'
  const inicio = !partes[0] || partes[0] === 'inicio'
  const pagina = app && area ? PAGINAS[`${app.id}/${area.id}`] : null
  const semArea = app && partes[1] && area?.id !== partes[1] // pediu uma área que não existe ou não está liberada
  return (
    <div className="sistema">
      <header className="topo">
        <button className="marca-topo" onClick={() => ir('')}>{NOME_EMPRESA}</button>
        <div className="seletor-app">
          <button className="botao-apps" onClick={() => setMenuApps(!menuApps)} aria-expanded={menuApps} aria-label="Trocar de aplicativo">
            <IconeApps />
            <span>{app ? app.nome : ajuda ? 'Central de ajuda' : 'Início'}</span>
          </button>
          {menuApps && (
            <div className="menu-apps" role="menu">
              <button role="menuitem" className={!app && !ajuda ? 'ativo' : ''} onClick={() => { ir(''); setMenuApps(false) }}>
                <span className="app-sigla" style={{ background: '#444441' }}>⌂</span>
                <span>Início</span>
              </button>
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
        <BuscaGlobal />
        <div className="topo-direita">
          <SituacaoAgentes />
          {temAgente && <button className="botao-agentes" onClick={() => setFalando(true)} title="Falar com um agente"><IconeConversa /><span>Agentes</span></button>}
          <button className={`botao-icone ${privado ? 'ligado' : ''}`} aria-pressed={privado} onClick={trocarPrivado} title={privado ? 'Desligar o modo privado' : 'Modo privado: esconde nomes e valores para mostrar a tela a alguém'} aria-label="Modo privado"><IconeOlho fechado={privado} /></button>
          <a className="botao-icone" href="#/ajuda" title="Central de ajuda interna" aria-label="Central de ajuda">?</a>
          <Sino />
          {usuario?.admin && <Tag cor="coral">Administrador</Tag>}
          {!usuario?.admin && usuario?.equipes.map((id) => {
            const e = banco.equipes.find((x) => x.id === id)
            return e ? <span key={id} className="ponto-equipe" title={e.nome} style={{ background: COR_EQUIPE_HEX[e.cor] }} /> : null
          })}
          <NomeNoTopo />
          <button className="secundario pequeno" onClick={sair}>Sair</button>
        </div>
      </header>
      {menuApps && <div className="fundo-invisivel" onClick={() => setMenuApps(false)} />}
      <div className={`corpo ${app ? '' : 'sem-lateral'}`}>
        {app && (
          <Lateral
            rotulo={app.nome} atual={area?.id} voltar topo={<><span className="app-sigla" style={{ background: app.cor }}>{app.sigla}</span>{app.nome}</>}
            itens={areas.map((a) => ({ id: a.id, nome: a.nome, grupo: a.grupo, href: `#/${app.id}/${a.id}`, contador: acesso.quem && contar(banco, acesso.quem, app.id, a.id) }))}
          />
        )}
        <main className="conteudo">
          {modo === 'exemplo' && <div className="faixa-maquete">Demonstração. Os dados são inventados e ficam só neste navegador.</div>}
          {privado && <div className="faixa-privado" role="status"><span>Modo privado: nomes e valores escondidos. Dá para olhar tudo, mas nada é gravado.</span><button className="texto" onClick={trocarPrivado}>Desligar</button></div>}
          {semArea && <div className="aviso alerta">Essa área não está liberada para você. Mostrando {area?.nome}.</div>}
          {ajuda ? <CentralAjuda /> : pagina ? pagina(semArea ? undefined : partes.slice(2).join('/') || undefined) : <Inicio exibicao={inicio ? partes[1] : undefined} aviso={!inicio && !app ? 'Você não tem acesso a esse aplicativo. Este é o seu início.' : undefined} />}
        </main>
      </div>
      {falando && <FalarComAgente fechar={() => setFalando(false)} />}
      <JanelaChamado />
      <JanelaProblema />
      <Bloqueio />
      <Ligacao />
    </div>
  )
}

// ---------------- Portal do cliente ----------------
const AREAS_PORTAL: { id: string; nome: string; acao?: AcaoPortal; se?: (b: Banco) => boolean }[] = [
  { id: 'inicio', nome: 'Início' },
  { id: 'aprovar', nome: 'Aprovar agente', acao: 'homologar', se: (b) => b.implantacoes.some((i) => i.etapa === 'homologar') },
  { id: 'conversas', nome: 'Conversas', acao: 'ver_conversas' },
  { id: 'agenda', nome: 'Agenda', acao: 'ver_agenda', se: (b) => b.agendas.length > 0 },
  { id: 'crm', nome: 'CRM', acao: 'usar_crm' },
  { id: 'caixa', nome: 'Caixa', acao: 'ver_caixa', se: temCaixa },
  { id: 'novidades', nome: 'Novidades', acao: 'ver_agentes', se: (b) => b.achados.length > 0 },
  { id: 'resultados', nome: 'Resultados', acao: 'ver_resultados' },
  { id: 'agentes', nome: 'Meus agentes', acao: 'ver_agentes' },
  { id: 'consumo', nome: 'Consumo', acao: 'ver_consumo' },
  { id: 'contratar', nome: 'Contratar', acao: 'contratar' },
  { id: 'chamados', nome: 'Chamados', acao: 'abrir_chamado' },
  { id: 'contratos', nome: UAI ? 'Assinatura e faturas' : 'Contratos e faturas', acao: 'ver_contratos' },
  { id: 'membros', nome: 'Membros', acao: 'gerir_membros' },
  { id: 'privacidade', nome: 'Dados e privacidade', acao: 'privacidade' },
]

function Portal({ partes }: { partes: string[] }) {
  const { usuario, visivel, sair, espiando, pararDeVer, usuarioReal, modo } = useDados()
  const areas = AREAS_PORTAL.filter((a) => (!PORTAL || PORTAL.includes(a.id)) && (!a.acao || podePortal(usuario?.papel, a.acao)) && (!a.se || a.se(visivel)))
  const area = areas.find((a) => a.id === partes[0]) ?? areas[0]
  const conta = visivel.contas[0]
  const pendentes = visivel.membros.filter((m) => m.status === 'pendente').length
  const esperando = visivel.conversas.filter((c) => c.situacao === 'esperando').length
  const irPara = (r: string) => ir(r)
  const paginas: Record<string, ReactElement> = {
    inicio: UAI ? <InicioAssinante irPara={irPara} /> : <InicioPortal irPara={irPara} />,
    aprovar: <AprovarPortal />,
    conversas: <ConversasPortal key={partes[1] ?? 'lista'} abrirId={partes[1]} />,
    agenda: <AgendaPortal />,
    resultados: <ResultadosPortal />,
    caixa: <CaixaPortal />,
    novidades: <Novidades contaId={usuario!.contaId} portal />,
    privacidade: UAI ? <PrivacidadeAssinante /> : <PrivacidadePortal />,
    crm: <CrmPortal />,
    agentes: <AgentesPortal />,
    consumo: <ConsumoPortal />,
    contratar: <ContratarPortal irPara={irPara} />,
    chamados: <ChamadosPortal />,
    contratos: <ContratosPortal />,
    membros: <MembrosPortal />,
  }
  return (
    <div className={`sistema portal ${espiando ? 'espiando' : ''}`}>
      {espiando && (
        <div className="faixa-espiando" role="status">
          <span><strong>{usuarioReal?.nome}</strong>, você está vendo o portal do jeito que <strong>{conta?.nome}</strong> enxerga. Só leitura, e esta visita fica na auditoria.</span>
          <button className="pequeno" onClick={pararDeVer}>Voltar para o CRM</button>
        </div>
      )}
      <header className="topo">
        <span className="marca-topo">{conta?.nome}</span>
        <span className="mini claro">{UAI ? 'Portal do assinante' : 'Portal do cliente'} · {NOME_EMPRESA}</span>
        <div className="topo-direita">
          <NomeNoTopo extra={!UAI && usuario?.papel ? NOME_PAPEL[usuario.papel] : undefined} />
          {!espiando && <button className="secundario pequeno" onClick={sair}>Sair</button>}
        </div>
      </header>
      <div className="corpo">
        <Lateral rotulo="Portal" atual={area.id} itens={areas.map((a) => ({
          id: a.id, nome: a.nome, href: `#/${a.id}`,
          contador: a.id === 'membros' ? { n: pendentes } : a.id === 'conversas' && podePortal(usuario?.papel, 'atender_conversas') ? { n: esperando, urgente: true } : null,
        }))} />
        <main className="conteudo">
          {modo === 'exemplo' && <div className="faixa-maquete">Demonstração. Aqui você só enxerga os {UAI ? 'seus dados' : 'dados da sua empresa'}.</div>}
          {paginas[area.id]}
        </main>
      </div>
      <Bloqueio />
      <Ligacao />
    </div>
  )
}

// Com servidor: avisa quando a ligação caiu. O que a pessoa fez fica na fila e vai sozinho quando voltar.
function Ligacao() {
  const { ligado } = useDados()
  return ligado ? null : <div className="aviso alerta bloqueio" role="status"><span><strong>Sem ligação com o servidor.</strong> Estou tentando de novo. O que você acabou de fazer será salvo quando voltar.</span></div>
}

function Sistema() {
  const { usuario, modo, falta2f } = useDados()
  const partes = useRota()
  if (!usuario) return modo === 'real' ? <EntradaReal falta2f={falta2f} /> : <Entrada />
  return usuario.tipo === 'interno' ? <Interno partes={partes} /> : <Portal partes={partes} />
}

export default function App() {
  return (
    <ProvedorDados>
      <Sistema />
    </ProvedorDados>
  )
}
