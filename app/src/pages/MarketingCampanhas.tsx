// Hub de Marketing: campanhas (com o passo a passo para montar), criativos e leads.
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { data, dataHora, numero, reais, ETAPAS_OPORTUNIDADE } from '../lib/formato'
import { dia, diasAte } from '../lib/datas'
import {
  analisar, encaminhar, estimar, fichaParaMeta, leadDeTeste, medir, noPeriodo, leadsNoPeriodo, receberLead, simularDia, verbaDoMes,
  COR_STATUS_CAMPANHA, COR_STATUS_CRIATIVO, COR_STATUS_LEAD, DESTINOS, LINKS_META, NOME_FORMATO, NOME_STATUS_CAMPANHA, NOME_STATUS_CRIATIVO, NOME_STATUS_LEAD, NOME_TIPO_PUBLICO, OBJETIVOS, type Analise,
} from '../lib/marketing'
import { Aviso, Busca, Cabecalho, Gaveta, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { ArteAnuncio, NOME_ARTE, PreviaAnuncio } from '../components/anuncio'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { irPara } from './Clientes'
import { CaminhoLead, FaixaExemplo, Gasto, LinkFora } from './Marketing'
import type { ArteCriativo, Campanha, Criativo, DestinoCampanha, LeadMkt, ObjetivoCampanha, StatusCampanha, StatusCriativo } from '../types'

const nomeDe = (banco: ReturnType<typeof useDados>['banco'], id?: string) => banco.membros.find((m) => m.id === id)?.nome

// Quem cuida: vira lista só para quem pode passar adiante, e só com quem pode receber
function Responsavel({ t, r, trocar }: { t: 'campanhas' | 'criativos' | 'leadsmkt'; r: { responsavelId?: string }; trocar: (id?: string) => void }) {
  const { banco } = useDados()
  const pessoas = useAcesso().pessoasPara(t, r)
  if (!pessoas.length) return <>{nomeDe(banco, r.responsavelId) ?? 'Ninguém ainda'}</>
  return <select value={r.responsavelId ?? ''} aria-label="Responsável" onChange={(e) => trocar(e.target.value || undefined)}><option value="">Ninguém ainda</option>{[...new Set([...pessoas, ...banco.membros.filter((m) => m.id === r.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
}

// ---------------------------------------------------------------------
// Mudanças numa campanha (o mesmo caminho para botão, conselho e gaveta)
// ---------------------------------------------------------------------
function useCampanhas() {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const mudar = (cp: Campanha, m: Partial<Campanha>, acao: string, detalhe = cp.nome) => {
    const anuncio = m.status === 'ativa' ? 'ativo' as const : m.status && ['pausada', 'encerrada'].includes(m.status) ? 'pausado' as const : null
    alterar((b) => ({
      ...b,
      campanhas: b.campanhas.map((c) => (c.id === cp.id ? { ...c, ...m } : c)),
      anuncios: anuncio ? b.anuncios.map((a) => (a.campanhaId === cp.id ? { ...a, status: anuncio } : a)) : b.anuncios,
    }), acao, detalhe, EMPRESA_PRINCIPAL)
  }
  return {
    banco, usuario,
    edita: acesso.pode('campanhas', 'editar'),
    cria: acesso.pode('campanhas', 'criar'),
    aprova: acesso.pode('verbamkt', 'editar'),
    mudar,
    aprovar: (cp: Campanha) => mudar(cp, { status: 'pronta', aprovadaPor: usuario?.nome }, 'Verba de campanha aprovada', `${cp.nome}: ${reais(cp.orcamentoDiario)} por dia`),
    subirVerba: (cp: Campanha) => { const nova = Math.round(cp.orcamentoDiario * 1.2 * 100) / 100; mudar(cp, { orcamentoDiario: nova }, 'Verba de campanha aumentada', `${cp.nome}: ${reais(cp.orcamentoDiario)} → ${reais(nova)} por dia`) },
  }
}

export function AcaoConselho({ cp, conselho }: { cp: Campanha; conselho: Analise['conselho'] }) {
  const { edita, aprova, mudar, aprovar, subirVerba } = useCampanhas()
  if (cp.status === 'aprovacao') return aprova ? <button className="pequeno" onClick={() => aprovar(cp)}>Aprovar {reais(cp.orcamentoDiario)} por dia</button> : <span className="mini">Espera a diretoria.</span>
  if (conselho.acao === 'pausar' && edita) return <button className="pequeno secundario" onClick={() => mudar(cp, { status: 'pausada' }, 'Campanha pausada')}>Pausar campanha</button>
  if (conselho.acao === 'aumentar') return aprova ? <button className="pequeno secundario" onClick={() => subirVerba(cp)}>Subir 20%, para {reais(cp.orcamentoDiario * 1.2)}</button> : <span className="mini">Quem aprova a verba pode subir.</span>
  if (conselho.acao === 'criativo') return <a className="link" href="#/marketing/criativos">Ver os criativos</a>
  if (conselho.acao === 'publico') return <a className="link" href="#/marketing/publicos">Ver os públicos</a>
  return null
}

// ---------------------------------------------------------------------
// Campanhas
// ---------------------------------------------------------------------
const FILTROS: { valor: string; nome: string; status: StatusCampanha[] }[] = [
  { valor: 'todas', nome: 'Todas', status: [] },
  { valor: 'noar', nome: 'No ar', status: ['ativa'] },
  { valor: 'fazer', nome: 'Em preparo', status: ['rascunho', 'aprovacao', 'pronta'] },
  { valor: 'fora', nome: 'Pausadas e encerradas', status: ['pausada', 'encerrada'] },
]

export function Campanhas({ abrirId }: { abrirId?: string }) {
  const { banco, cria } = useCampanhas()
  const [filtro, setFiltro] = useState('todas')
  const [abertaId, setAbertaId] = useState<string | null>(abrirId && abrirId !== 'nova' ? abrirId : null)
  const [nova, setNova] = useState(abrirId === 'nova' && cria)
  const f = FILTROS.find((x) => x.valor === filtro)!
  const lista = banco.campanhas.filter((c) => !f.status.length || f.status.includes(c.status))
  const aberta = banco.campanhas.find((c) => c.id === abertaId)

  return (
    <>
      <Cabecalho titulo="Campanhas" sub="Da ideia até o resultado. Nenhuma vai para o ar sem a verba aprovada" acoes={cria && <button onClick={() => setNova(true)}>Nova campanha</button>} />
      <FaixaExemplo />
      <LinhaDoTempo campanhas={banco.campanhas.filter((c) => c.status !== 'rascunho')} abrir={setAbertaId} />
      <div className="barra-filtros"><Segmentado rotulo="Filtrar" opcoes={FILTROS.map(({ valor, nome }) => ({ valor, nome }))} valor={filtro} onChange={setFiltro} /></div>
      <section className="painel sem-padding">
        <div className="sem-padding-tabela">
          <table>
            <thead><tr><th>Campanha</th><th>Situação</th><th>Objetivo</th><th className="num">Por dia</th><th className="num">Gasto</th><th className="num">Contatos</th><th className="num">Por contato</th><th>Responsável</th></tr></thead>
            <tbody>
              {lista.map((c) => {
                const m = medir(banco.desempenho.filter((l) => l.campanhaId === c.id), 0)
                const pj = banco.projetos.find((p) => p.id === c.projetoId)
                const caro = m.cpl !== null && m.cpl > (c.custoLeadMax ?? banco.config.marketing.custoLeadMax)
                return (
                  <tr key={c.id} className="clicavel" onClick={() => setAbertaId(c.id)}>
                    <td><button className="titulo-link" onClick={(e) => { e.stopPropagation(); setAbertaId(c.id) }}>{c.nome}</button><div className="mini">{pj?.nome}</div></td>
                    <td><Tag cor={COR_STATUS_CAMPANHA[c.status]}>{NOME_STATUS_CAMPANHA[c.status]}</Tag></td>
                    <td>{OBJETIVOS[c.objetivo].nome}</td>
                    <td className="num"><Gasto>{reais(c.orcamentoDiario)}</Gasto></td>
                    <td className="num"><Gasto>{m.gasto ? reais(m.gasto) : '—'}</Gasto></td>
                    <td className="num">{m.gasto ? m.leads : '—'}</td>
                    <td className={`num ${caro ? 'neg' : ''}`}><Gasto>{m.cpl ? reais(m.cpl) : '—'}</Gasto></td>
                    <td>{nomeDe(banco, c.responsavelId) ?? <Tag cor="ambar">Sem responsável</Tag>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {lista.length === 0 && <p className="vazio-grande">Nenhuma campanha aqui.</p>}
        </div>
      </section>
      {aberta && <DetalheCampanha key={aberta.id} cp={aberta} fechar={() => setAbertaId(null)} />}
      {nova && <NovaCampanha fechar={() => setNova(false)} aoCriar={(id) => { setNova(false); setAbertaId(id) }} />}
    </>
  )
}

// Quando cada campanha roda: 30 dias para trás e 35 para a frente
function LinhaDoTempo({ campanhas, abrir }: { campanhas: Campanha[]; abrir: (id: string) => void }) {
  const ANTES = 30, DEPOIS = 35, TOTAL = ANTES + DEPOIS
  const pos = (n: number) => ((Math.max(-ANTES, Math.min(DEPOIS, n)) + ANTES) / TOTAL) * 100
  const marcas = [-28, -14, 0, 14, 28]
  return (
    <Painel titulo="Quando cada uma roda">
      <div className="tempo-campanhas">
        <div className="tempo-eixo">{marcas.map((n) => <span key={n} style={{ left: `${pos(n)}%` }} className={n === 0 ? 'hoje' : ''}>{n === 0 ? 'Hoje' : data(dia(-n)).slice(0, 5)}</span>)}</div>
        {campanhas.map((c) => {
          const ini = diasAte(c.inicio) ?? 0
          const parou = c.status === 'pausada' ? 0 : null
          const fim = parou ?? (c.fim ? diasAte(c.fim) ?? DEPOIS : DEPOIS)
          return (
            <button key={c.id} className="tempo-linha" onClick={() => abrir(c.id)} title={`${c.nome}: ${data(c.inicio)}${c.fim ? ` a ${data(c.fim)}` : ', sem data para acabar'}`}>
              <span className="tempo-nome">{c.nome}</span>
              <span className="tempo-trilho">
                <i className={`tempo-barra ${c.status} ${!c.fim && !parou && c.status !== 'pausada' ? 'aberta' : ''}`} style={{ left: `${pos(ini)}%`, width: `${Math.max(1.5, pos(fim) - pos(ini))}%` }} />
                <i className="tempo-hoje" style={{ left: `${pos(0)}%` }} />
              </span>
            </button>
          )
        })}
      </div>
    </Painel>
  )
}

function DetalheCampanha({ cp, fechar }: { cp: Campanha; fechar: () => void }) {
  const { banco, edita, aprova, mudar, aprovar } = useCampanhas()
  const { alterar } = useDados()
  const acesso = useAcesso()
  const [copiado, setCopiado] = useState(false)
  const [verFicha, setVerFicha] = useState(false)
  const an = analisar(banco, cp)
  const pj = banco.projetos.find((p) => p.id === cp.projetoId)
  const linhas = noPeriodo(banco, 30).filter((l) => l.campanhaId === cp.id)
  const leads = leadsNoPeriodo(banco, 30).filter((l) => l.campanhaId === cp.id)
  const anuncios = banco.anuncios.filter((a) => a.campanhaId === cp.id)
  const publicos = [...new Set(banco.conjuntos.filter((c) => c.campanhaId === cp.id).map((c) => c.publicoId))].map((id) => banco.publicos.find((p) => p.id === id)!).filter(Boolean)
  const criativosPendentes = anuncios.map((a) => banco.criativos.find((c) => c.id === a.criativoId)).filter((c) => c && c.status !== 'aprovado')
  const jaHoje = banco.desempenho.some((l) => l.campanhaId === cp.id && l.data === dia(0))
  const ficha = fichaParaMeta(banco, cp)

  async function copiar() {
    try { await navigator.clipboard.writeText(ficha); setCopiado(true); setTimeout(() => setCopiado(false), 2500) } catch { setVerFicha(true) }
  }

  return (
    <Gaveta aberta titulo={cp.nome} sub={pj?.nome} onFechar={fechar} largura={680}>
      <div className="linha-tags espaco">
        <Tag cor={COR_STATUS_CAMPANHA[cp.status]}>{NOME_STATUS_CAMPANHA[cp.status]}</Tag>
        <Tag>{OBJETIVOS[cp.objetivo].nome}</Tag><Tag>Leva para: {DESTINOS[cp.destino].nome}</Tag>
        {cp.aprovadaPor && <span className="mini">Verba aprovada por {cp.aprovadaPor}</span>}
      </div>

      <div className="barra-acoes-chamado">
        {cp.status === 'rascunho' && edita && <button className="pequeno" onClick={() => mudar(cp, { status: 'aprovacao' }, 'Campanha enviada para aprovação')}>Enviar para aprovação</button>}
        {cp.status === 'aprovacao' && aprova && <><button className="pequeno" onClick={() => aprovar(cp)}>Aprovar {reais(cp.orcamentoDiario)} por dia</button><button className="pequeno secundario" onClick={() => mudar(cp, { status: 'rascunho' }, 'Campanha devolvida para ajuste')}>Devolver para ajuste</button></>}
        {cp.status === 'aprovacao' && !aprova && <span className="mini">Esperando alguém da diretoria aprovar a verba.</span>}
        {cp.status === 'pronta' && edita && <button className="pequeno" onClick={() => mudar(cp, { status: 'ativa', inicio: dia(0) }, 'Campanha publicada no Meta')}>Já publiquei no Meta</button>}
        {cp.status === 'ativa' && edita && <button className="pequeno secundario" onClick={() => mudar(cp, { status: 'pausada' }, 'Campanha pausada')}>Pausar</button>}
        {cp.status === 'pausada' && edita && <button className="pequeno" onClick={() => mudar(cp, { status: 'ativa' }, 'Campanha retomada')}>Voltar para o ar</button>}
        {['ativa', 'pausada'].includes(cp.status) && edita && <button className="pequeno secundario" onClick={() => mudar(cp, { status: 'encerrada', fim: dia(0) }, 'Campanha encerrada')}>Encerrar</button>}
        <button className="pequeno secundario" onClick={copiar}>{copiado ? 'Ficha copiada' : 'Copiar ficha para o Meta'}</button>
        <LinkFora href={LINKS_META.gerenciador}>Abrir o Meta</LinkFora>
      </div>
      {cp.status === 'pronta' && <Aviso>Verba aprovada. Enquanto o Meta não está ligado: copie a ficha, crie a campanha no Gerenciador e depois clique em “Já publiquei no Meta”.</Aviso>}
      {['ativa', 'pausada'].includes(cp.status) && <p className="mini espaco">Enquanto a ligação não existe, pausar ou voltar aqui muda só o CRM. Faça o mesmo no Gerenciador.</p>}
      {criativosPendentes.length > 0 && <Aviso tom="alerta">Falta aprovar o criativo: {criativosPendentes.map((c) => `“${c!.nome}”`).join(', ')}.</Aviso>}
      {pj?.atencao && <Aviso tom="alerta">{pj.atencao}</Aviso>}

      <div className={`conselho ${an.conselho.tom} largo`}>
        <strong>{an.conselho.titulo}</strong>
        <p>{an.conselho.porque}</p>
        <AcaoConselho cp={cp} conselho={an.conselho} />
      </div>

      {an.m.gasto > 0 ? (
        <>
          <h3>Últimos 30 dias</h3>
          <p>{an.frase}</p>
          <CaminhoLead m={an.m} leads={leads} />
        </>
      ) : cp.status === 'ativa' && (
        <div className="simular">
          <div><strong>Ainda sem números</strong><span className="mini">Eles entram sozinhos quando o Meta estiver ligado. Para ver a tela funcionando, crie um dia de exemplo.</span></div>
          {edita && <button className="pequeno secundario" disabled={jaHoje} onClick={() => alterar((b) => simularDia(b, cp, novoId), 'Dia de resultado simulado', cp.nome, EMPRESA_PRINCIPAL, 'dados', ['desempenho', 'leadsmkt', 'oportunidades', 'contatos'])}>Simular um dia</button>}
        </div>
      )}

      <h3>Verba e datas</h3>
      <dl className="ficha-dados">
        <dt>Por dia</dt><dd><Gasto>{reais(cp.orcamentoDiario)}</Gasto></dd>
        <dt>Período</dt><dd>{data(cp.inicio)} {cp.fim ? `até ${data(cp.fim)}` : 'em diante, sem data para acabar'}</dd>
        {cp.fim && <><dt>Total previsto</dt><dd><Gasto>{(() => { const n = Math.max(1, (diasAte(cp.fim) ?? 0) - (diasAte(cp.inicio) ?? 0) + 1); const e = estimar(banco, { orcamentoDiario: cp.orcamentoDiario, dias: n, projetoId: cp.projetoId, objetivo: cp.objetivo }); return `${reais(e.midia)} em ${n} dias, ${reais(e.total)} com imposto` })()}</Gasto></dd></>}
        {cp.objetivo !== 'reconhecimento' && <><dt>Máximo por contato</dt><dd>{reais(cp.custoLeadMax ?? banco.config.marketing.custoLeadMax)}</dd></>}
        <dt>Responsável</dt><dd><Responsavel t="campanhas" r={cp} trocar={(id) => mudar(cp, { responsavelId: id }, 'Responsável da campanha', `${cp.nome} → ${nomeDe(banco, id) ?? 'ninguém'}`)} /></dd>
        {cp.observacao && <><dt>Observação</dt><dd>{cp.observacao}</dd></>}
      </dl>

      <h3>Para quem aparece</h3>
      {publicos.length === 0 ? <Vazio>Nenhum público escolhido.</Vazio> : publicos.map((p) => <p key={p.id}><strong>{p.nome}</strong><br /><span className="mini">{p.local} · {p.idadeMin} a {p.idadeMax} anos{p.interesses.length ? ` · ${p.interesses.join(', ')}` : ''}</span></p>)}

      <h3>Anúncios ({anuncios.length})</h3>
      <div className="anuncios-campanha">
        {anuncios.map((a) => {
          const cr = banco.criativos.find((c) => c.id === a.criativoId)!
          const m = medir(linhas.filter((l) => l.anuncioId === a.id), 0)
          return (
            <button key={a.id} className="mini-anuncio" onClick={() => irPara(`marketing/criativos/${cr.id}`)}>
              <ArteAnuncio arte={cr.arte} formato={cr.formato} cor={pj?.cor ?? 'cinza'} />
              <span className="linha-principal"><strong>{a.nome}</strong><span className="mini">{m.gasto ? <>{m.leads} contatos{m.cpl ? <> · <Gasto>{reais(m.cpl)}</Gasto> cada</> : ''}</> : 'sem números ainda'}</span></span>
            </button>
          )
        })}
        {anuncios.length === 0 && <Vazio>Nenhum anúncio ainda.</Vazio>}
      </div>
      {cp.status === 'rascunho' && acesso.pode('campanhas', 'apagar', cp) && <button className="texto" onClick={() => { if (confirm(`Apagar o rascunho “${cp.nome}”?`) && alterar((b) => ({ ...b, campanhas: b.campanhas.filter((c) => c.id !== cp.id), conjuntos: b.conjuntos.filter((c) => c.campanhaId !== cp.id), anuncios: b.anuncios.filter((a) => a.campanhaId !== cp.id) }), 'Rascunho de campanha apagado', cp.nome, EMPRESA_PRINCIPAL)) fechar() }}>Apagar rascunho</button>}
      {verFicha && <><h3>Ficha para copiar</h3><textarea readOnly rows={12} value={ficha} onFocus={(e) => e.target.select()} /></>}
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Montar uma campanha, passo a passo
// ---------------------------------------------------------------------
export function BotaoNovaCampanha({ projetoId, secundario }: { projetoId?: string; secundario?: boolean }) {
  const acesso = useAcesso()
  const [aberta, setAberta] = useState(false)
  if (!acesso.pode('campanhas', 'criar')) return null
  return (
    <>
      <button className={secundario ? 'secundario pequeno' : ''} onClick={() => setAberta(true)}>Nova campanha</button>
      {aberta && <NovaCampanha projetoInicial={projetoId} fechar={() => setAberta(false)} aoCriar={(id) => { setAberta(false); irPara(`marketing/campanhas/${id}`) }} />}
    </>
  )
}

const PASSOS = ['O que divulgar', 'Para quem', 'O que mostrar', 'Quanto e quando']

function NovaCampanha({ projetoInicial, fechar, aoCriar }: { projetoInicial?: string; fechar: () => void; aoCriar: (id: string) => void }) {
  const { banco, alterar, usuario } = useDados()
  const [passo, irPasso] = useState(0)
  const [visto, setVisto] = useState(0) // só marca como feito o passo que a pessoa já abriu
  const setPasso = (n: number) => { irPasso(n); setVisto(Math.max(visto, n)) }
  const [f, setF] = useState({
    nome: '', projetoId: projetoInicial ?? '', objetivo: 'leads' as ObjetivoCampanha, destino: 'whatsapp' as DestinoCampanha,
    publicoIds: [] as string[], criativoIds: [] as string[], orcamentoDiario: 20, inicio: dia(-2), fim: dia(-16), semFim: false, custoLeadMax: banco.config.marketing.custoLeadMax,
  })
  const pj = banco.projetos.find((p) => p.id === f.projetoId)
  const criativos = banco.criativos.filter((c) => c.projetoId === f.projetoId && c.status !== 'reprovado')
  const periodo = f.semFim ? 30 : Math.max(1, (diasAte(f.fim) ?? 0) - (diasAte(f.inicio) ?? 0) + 1)
  const est = estimar(banco, { orcamentoDiario: f.orcamentoDiario, dias: periodo, projetoId: f.projetoId, objetivo: f.objetivo })
  const verba = verbaDoMes(banco)
  const diasNoMes = Math.max(0, Math.min(verba.restantes, f.semFim ? verba.restantes : diasAte(f.fim) ?? 0) - Math.max(0, diasAte(f.inicio) ?? 0) + 1)
  const passaTeto = verba.previsto + f.orcamentoDiario * diasNoMes > verba.teto
  const nome = f.nome.trim() || (pj ? `${pj.nome}: ${OBJETIVOS[f.objetivo].nome.toLowerCase()}` : '')
  const pronto = [!!f.projetoId, f.publicoIds.length > 0, f.criativoIds.length > 0, f.orcamentoDiario >= 6 && (f.semFim || f.fim >= f.inicio)]
  const alternar = (l: string[], id: string) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])

  function criar(enviar: boolean) {
    if (!pronto[0] || !usuario) return
    const id = novoId('cp')
    const cp: Campanha = { id, nome, projetoId: f.projetoId, objetivo: f.objetivo, destino: f.destino, status: enviar ? 'aprovacao' : 'rascunho', orcamentoDiario: f.orcamentoDiario, inicio: f.inicio, fim: f.semFim ? undefined : f.fim, custoLeadMax: f.custoLeadMax, responsavelId: usuario.id, criadaEm: dia(0) }
    const conjuntos = f.publicoIds.map((p) => ({ id: novoId('cj'), campanhaId: id, nome: banco.publicos.find((x) => x.id === p)?.nome ?? 'Público', publicoId: p }))
    const anuncios = conjuntos.flatMap((cj) => f.criativoIds.map((cr) => ({ id: novoId('an'), campanhaId: id, conjuntoId: cj.id, criativoId: cr, nome: `${NOME_FORMATO[banco.criativos.find((x) => x.id === cr)!.formato]}: ${banco.criativos.find((x) => x.id === cr)!.nome.toLowerCase()}`, status: 'pausado' as const })))
    const foi = alterar((b) => ({ ...b, campanhas: [cp, ...b.campanhas], conjuntos: [...b.conjuntos, ...conjuntos], anuncios: [...b.anuncios, ...anuncios] }), enviar ? 'Campanha enviada para aprovação' : 'Rascunho de campanha criado', `${nome}: ${reais(f.orcamentoDiario)} por dia`, EMPRESA_PRINCIPAL)
    if (foi) aoCriar(id)
  }

  return (
    <Gaveta aberta titulo="Nova campanha" onFechar={fechar} largura={1080}>
      <ol className="passos-campanha">
        {PASSOS.map((p, i) => <li key={p}><button className={i === passo ? 'atual' : pronto[i] && i <= visto ? 'ok' : ''} aria-current={i === passo ? 'step' : undefined} onClick={() => (i === 0 || pronto[0]) && setPasso(i)}><span>{pronto[i] && i <= visto && i !== passo ? '✓' : i + 1}</span>{p}</button></li>)}
      </ol>
      <div className="montar-campanha">
        <div className="montar-esquerda">
          {passo === 0 && (
            <>
              <h3>Qual projeto?</h3>
              <div className="escolha-area">
                {banco.projetos.filter((p) => p.ativo).map((p) => <button key={p.id} className={f.projetoId === p.id ? 'ativo' : ''} aria-pressed={f.projetoId === p.id} onClick={() => setF({ ...f, projetoId: p.id, criativoIds: [], destino: p.contaId ? 'site' : 'whatsapp' })}><strong>{p.nome}</strong><span>{p.descricao}</span></button>)}
              </div>
              {pj?.atencao && <Aviso tom="alerta">{pj.atencao}</Aviso>}
              <h3>O que vocês querem que a pessoa faça?</h3>
              <div className="escolha-area">
                {(Object.keys(OBJETIVOS) as ObjetivoCampanha[]).map((o) => <button key={o} className={f.objetivo === o ? 'ativo' : ''} aria-pressed={f.objetivo === o} onClick={() => setF({ ...f, objetivo: o })}><strong>{OBJETIVOS[o].nome}</strong><span>{OBJETIVOS[o].explica}</span></button>)}
              </div>
              <h3>Para onde o anúncio leva?</h3>
              <div className="escolha-area">
                {(Object.keys(DESTINOS) as DestinoCampanha[]).map((d) => <button key={d} className={f.destino === d ? 'ativo' : ''} aria-pressed={f.destino === d} onClick={() => setF({ ...f, destino: d })}><strong>{DESTINOS[d].nome}</strong><span>{DESTINOS[d].explica}</span></button>)}
              </div>
            </>
          )}
          {passo === 1 && (
            <>
              <h3>Quem deve ver? Dá para marcar mais de um e comparar.</h3>
              <div className="escolha-area">
                {banco.publicos.map((p) => <button key={p.id} className={f.publicoIds.includes(p.id) ? 'ativo' : ''} aria-pressed={f.publicoIds.includes(p.id)} onClick={() => setF({ ...f, publicoIds: alternar(f.publicoIds, p.id) })}><strong>{p.nome}</strong><span>{NOME_TIPO_PUBLICO[p.tipo].nome} · {p.local} · {p.idadeMin} a {p.idadeMax} anos</span></button>)}
              </div>
            </>
          )}
          {passo === 2 && (
            <>
              <h3>Quais anúncios vão rodar? Dois ou três ajudam a descobrir o que funciona.</h3>
              {criativos.length === 0 && <Aviso>Este projeto ainda não tem criativo. Salve o rascunho e crie um em “Criativos”.</Aviso>}
              <div className="escolha-criativos">
                {criativos.map((c) => (
                  <button key={c.id} className={f.criativoIds.includes(c.id) ? 'ativo' : ''} aria-pressed={f.criativoIds.includes(c.id)} onClick={() => setF({ ...f, criativoIds: alternar(f.criativoIds, c.id) })}>
                    <ArteAnuncio arte={c.arte} formato={c.formato} cor={pj?.cor ?? 'cinza'} />
                    <strong>{c.nome}</strong>
                    <span className="mini">{NOME_FORMATO[c.formato]}{c.status !== 'aprovado' ? ` · ${NOME_STATUS_CRIATIVO[c.status].toLowerCase()}` : ''}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {passo === 3 && (
            <div className="form-coluna estreito">
              <label className="campo">Nome da campanha<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder={nome} /></label>
              <label className="campo">Verba por dia: {reais(f.orcamentoDiario)}<input type="range" min={6} max={100} step={1} value={f.orcamentoDiario} onChange={(e) => setF({ ...f, orcamentoDiario: Number(e.target.value) })} /></label>
              {f.orcamentoDiario < 20 && f.objetivo !== 'reconhecimento' && <p className="mini">Abaixo de R$ 20 por dia o Meta demora mais para aprender quem se interessa.</p>}
              <div className="form-linha">
                <label className="campo">Começa em<input type="date" value={f.inicio} min={dia(0)} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></label>
                {!f.semFim && <label className="campo">Termina em<input type="date" value={f.fim} min={f.inicio} onChange={(e) => setF({ ...f, fim: e.target.value })} /></label>}
              </div>
              <label className="check"><input type="checkbox" checked={f.semFim} onChange={(e) => setF({ ...f, semFim: e.target.checked })} /> Sem data para acabar</label>
              {f.objetivo !== 'reconhecimento' && <label className="campo curto">Máximo por contato (R$)<input type="number" min={1} value={f.custoLeadMax} onChange={(e) => setF({ ...f, custoLeadMax: Number(e.target.value) })} /></label>}
            </div>
          )}
          <div className="acoes-linha espaco-topo">
            {passo > 0 && <button className="secundario" onClick={() => setPasso(passo - 1)}>Voltar</button>}
            {passo < 3 && <button disabled={!pronto[passo] && passo === 0} onClick={() => setPasso(passo + 1)}>Continuar</button>}
            {passo === 3 && <button disabled={pronto.some((p) => !p)} onClick={() => criar(true)}>Enviar para aprovação</button>}
            {pronto[0] && <button className="secundario" onClick={() => criar(false)}>Salvar rascunho</button>}
          </div>
        </div>

        <aside className="montar-resumo">
          <h3>{nome || 'Escolha o projeto'}</h3>
          <dl className="ficha-dados compacta">
            <dt>Objetivo</dt><dd>{OBJETIVOS[f.objetivo].nome}</dd>
            <dt>Leva para</dt><dd>{DESTINOS[f.destino].nome}</dd>
            <dt>Públicos</dt><dd>{f.publicoIds.length ? f.publicoIds.map((id) => banco.publicos.find((p) => p.id === id)?.nome).join(', ') : 'a escolher'}</dd>
            <dt>Anúncios</dt><dd>{f.criativoIds.length ? `${f.criativoIds.length * Math.max(1, f.publicoIds.length)}` : 'a escolher'}</dd>
          </dl>
          <div className="conta-campanha">
            <span>{reais(f.orcamentoDiario)} × {periodo} dias</span><b>{reais(est.midia)}</b>
            <span>Imposto do Meta ({(banco.config.marketing.impostoMeta * 100).toLocaleString('pt-BR')}%)</span><b>{reais(est.imposto)}</b>
            <span className="soma">Sai do caixa{f.semFim ? ' em 30 dias' : ''}</span><b className="soma">{reais(est.total)}</b>
          </div>
          {f.projetoId && (est.contatos ? <p>Deve trazer <strong>de {est.contatos.min} a {est.contatos.max} contatos</strong>. <span className="mini">Conta feita pelo {est.origem}. Não é promessa.</span></p> : <p className="mini">Este objetivo é para aparecer, e não para receber contatos.</p>)}
          {passaTeto && <Aviso tom="alerta">Com esta campanha, o mês passa do teto de {reais(verba.teto)}.</Aviso>}
          {f.criativoIds[0] && <PreviaAnuncio criativo={banco.criativos.find((c) => c.id === f.criativoIds[0])!} projeto={pj} />}
        </aside>
      </div>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Criativos
// ---------------------------------------------------------------------
const COLUNAS_CRIATIVO: StatusCriativo[] = ['ideia', 'producao', 'aprovacao', 'reprovado']

// Outros títulos para o mesmo tema. Hoje são frases prontas; depois a IA escreve.
const TITULOS: Record<ArteCriativo, string[]> = {
  chat: ['Seu WhatsApp responde fora do horário?', 'Ninguém mais fica sem resposta', 'Atende vários clientes ao mesmo tempo'],
  agenda: ['Agenda em dia sem ficar no telefone', 'O cliente escolhe o horário e pronto', 'Marcou, confirmou, lembrou'],
  grafico: ['A semana do mercado em 3 minutos', 'Entenda a notícia antes de decidir', 'Direto ao ponto, toda segunda'],
  planilha: ['Seu cliente some no meio da planilha?', 'Contatos, conversas e vendas num lugar só', 'Troque a planilha por um CRM simples'],
  loja: ['Orçamento direto no WhatsApp', 'Perguntou o preço? Já recebeu.', 'Sua loja atende fora do horário também'],
  marca: ['Automação feita por gente de BH', 'IA que trabalha junto com a sua equipe', 'Comece pequeno e cresça quando precisar'],
}

export function Criativos({ abrirId }: { abrirId?: string }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [abertoId, setAbertoId] = useState<string | null>(abrirId ?? null)
  const [novo, setNovo] = useState(false)
  const [comentario, setComentario] = useState('')
  const aberto = banco.criativos.find((c) => c.id === abertoId)
  const edita = acesso.pode('criativos', 'editar')
  const vazio = { nome: '', projetoId: banco.projetos[0]?.id ?? '', formato: 'imagem' as Criativo['formato'], titulo: '', texto: '', botao: 'Falar no WhatsApp', arte: 'chat' as ArteCriativo }
  const [f, setF] = useState(vazio)
  const pjAberto = banco.projetos.find((p) => p.id === aberto?.projetoId)

  function mudar(c: Criativo, m: Partial<Criativo>, acao: string) {
    alterar((b) => ({ ...b, criativos: b.criativos.map((x) => (x.id === c.id ? { ...x, ...m } : x)) }), acao, c.nome, EMPRESA_PRINCIPAL)
  }
  function criar() {
    if (!f.nome.trim() || !f.titulo.trim() || !usuario) return
    const c: Criativo = { ...f, id: novoId('cr'), nome: f.nome.trim(), titulo: f.titulo.trim(), texto: f.texto.trim(), status: 'producao', responsavelId: usuario.id, criadoEm: dia(0) }
    if (!alterar((b) => ({ ...b, criativos: [c, ...b.criativos] }), 'Criativo criado', c.nome, EMPRESA_PRINCIPAL)) return
    setNovo(false); setF(vazio); setAbertoId(c.id)
  }

  return (
    <>
      <Cabecalho titulo="Criativos" sub="A imagem, o vídeo e o texto de cada anúncio, da ideia até a aprovação" acoes={acesso.pode('criativos', 'criar') && <button onClick={() => setNovo(true)}>Novo criativo</button>} />
      <FaixaExemplo />
      <div className="quadro criativos">
        {COLUNAS_CRIATIVO.map((st) => {
          const lista = banco.criativos.filter((c) => c.status === st)
          return (
            <div key={st} className="coluna">
              <h3>{NOME_STATUS_CRIATIVO[st]} <span className="contagem">{lista.length}</span></h3>
              {lista.map((c) => <CartaoCriativo key={c.id} c={c} abrir={() => setAbertoId(c.id)} />)}
              {lista.length === 0 && <span className="mini vazio-coluna">Nada aqui</span>}
            </div>
          )
        })}
      </div>
      <h2 className="titulo-secao">Aprovados, prontos para usar</h2>
      <div className="galeria-criativos">
        {banco.criativos.filter((c) => c.status === 'aprovado').map((c) => <CartaoCriativo key={c.id} c={c} abrir={() => setAbertoId(c.id)} />)}
      </div>

      {aberto && (
        <Gaveta aberta titulo={aberto.nome} sub={pjAberto?.nome} onFechar={() => { setAbertoId(null); setComentario('') }} largura={620}>
          <div className="linha-tags espaco"><Tag cor={COR_STATUS_CRIATIVO[aberto.status]}>{NOME_STATUS_CRIATIVO[aberto.status]}</Tag><Tag>{NOME_FORMATO[aberto.formato]}</Tag><span className="mini">criado em {data(aberto.criadoEm)}</span></div>
          <dl className="ficha-dados compacta"><dt>Responsável</dt><dd><Responsavel t="criativos" r={aberto} trocar={(id) => mudar(aberto, { responsavelId: id }, 'Responsável do criativo')} /></dd></dl>
          {edita && (
            <div className="barra-acoes-chamado">
              {acesso.podeAssumir('criativos', aberto) && <button className="pequeno" onClick={() => mudar(aberto, { responsavelId: usuario?.id, status: aberto.status === 'ideia' ? 'producao' : aberto.status }, 'Assumiu o criativo')}>Assumir</button>}
              {['ideia', 'producao', 'reprovado'].includes(aberto.status) && <button className="pequeno" onClick={() => mudar(aberto, { status: 'aprovacao', comentario: undefined }, 'Criativo enviado para aprovação')}>Enviar para aprovação</button>}
              {aberto.status === 'aprovacao' && <><button className="pequeno" onClick={() => mudar(aberto, { status: 'aprovado', comentario: undefined }, 'Criativo aprovado')}>Aprovar</button><button className="pequeno secundario" disabled={!comentario.trim()} title={comentario.trim() ? undefined : 'Escreva o que precisa mudar'} onClick={() => { mudar(aberto, { status: 'reprovado', comentario: comentario.trim() }, 'Criativo devolvido para refazer'); setComentario('') }}>Pedir para refazer</button></>}
              {aberto.status === 'aprovado' && <span className="mini">Liberado para usar em campanha.</span>}
            </div>
          )}
          {aberto.status === 'aprovacao' && edita && <label className="campo espaco">O que precisa mudar? (só se for pedir para refazer)<textarea rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} /></label>}
          {aberto.comentario && <Aviso tom="alerta">Pediram para mudar: {aberto.comentario}</Aviso>}
          <div className="criativo-aberto">
            <PreviaAnuncio criativo={aberto} projeto={pjAberto} />
            <div className="form-coluna">
              <EditarTexto key={aberto.id} c={aberto} trava={!edita || aberto.status === 'aprovado'} salvar={(m) => mudar(aberto, m, 'Texto do criativo alterado')} />
            </div>
          </div>
          {edita && aberto.status !== 'aprovado' && (
            <>
              <h3>Outros títulos para testar</h3>
              <p className="mini">Frases prontas de exemplo. No sistema de verdade a IA escreve as sugestões.</p>
              <div className="lista-acoes">{TITULOS[aberto.arte].filter((v) => v !== aberto.titulo).map((v) => <button key={v} className="linha-acao" onClick={() => mudar(aberto, { titulo: v }, 'Título do criativo trocado')}><span className="linha-principal">{v}</span><span className="mini">Usar</span></button>)}</div>
            </>
          )}
          {acesso.pode('criativos', 'apagar', aberto) && !banco.anuncios.some((a) => a.criativoId === aberto.id) && <button className="texto" onClick={() => { if (confirm(`Apagar o criativo “${aberto.nome}”?`) && alterar((b) => ({ ...b, criativos: b.criativos.filter((c) => c.id !== aberto.id) }), 'Criativo apagado', aberto.nome, EMPRESA_PRINCIPAL)) setAbertoId(null) }}>Apagar criativo</button>}
          <h3>Onde está sendo usado</h3>
          {banco.anuncios.filter((a) => a.criativoId === aberto.id).length === 0 ? <Vazio>Em nenhuma campanha ainda.</Vazio> : banco.anuncios.filter((a) => a.criativoId === aberto.id).map((a) => <p key={a.id}><a className="link" href={`#/marketing/campanhas/${a.campanhaId}`}>{banco.campanhas.find((c) => c.id === a.campanhaId)?.nome}</a></p>)}
        </Gaveta>
      )}

      <Gaveta aberta={novo} titulo="Novo criativo" onFechar={() => setNovo(false)} largura={760}>
        <div className="criativo-aberto">
          <PreviaAnuncio criativo={f} projeto={banco.projetos.find((p) => p.id === f.projetoId)} />
          <div className="form-coluna">
            <label className="campo">Nome interno<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Recepção às 22h" /></label>
            <div className="form-linha">
              <label className="campo">Projeto<select value={f.projetoId} onChange={(e) => setF({ ...f, projetoId: e.target.value })}>{banco.projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
              <label className="campo">Formato<select value={f.formato} onChange={(e) => setF({ ...f, formato: e.target.value as Criativo['formato'] })}>{Object.entries(NOME_FORMATO).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            </div>
            <label className="campo">Título<input value={f.titulo} maxLength={60} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="O que a pessoa lê primeiro" /></label>
            <label className="campo">Texto<textarea rows={3} value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} /></label>
            <label className="campo">Botão<select value={f.botao} onChange={(e) => setF({ ...f, botao: e.target.value })}>{['Falar no WhatsApp', 'Saiba mais', 'Cadastre-se', 'Ver como funciona'].map((b) => <option key={b}>{b}</option>)}</select></label>
            <div className="campo">Desenho de exemplo
              <div className="escolha-arte">{(Object.keys(NOME_ARTE) as ArteCriativo[]).map((a) => <button key={a} type="button" className={f.arte === a ? 'ativo' : ''} aria-label={NOME_ARTE[a]} aria-pressed={f.arte === a} onClick={() => setF({ ...f, arte: a })}><ArteAnuncio arte={a} cor={banco.projetos.find((p) => p.id === f.projetoId)?.cor ?? 'cinza'} /></button>)}</div>
            </div>
            <button onClick={criar} disabled={!f.nome.trim() || !f.titulo.trim()}>Criar criativo</button>
          </div>
        </div>
      </Gaveta>
    </>
  )
}

function CartaoCriativo({ c, abrir }: { c: Criativo; abrir: () => void }) {
  const { banco } = useDados()
  const pj = banco.projetos.find((p) => p.id === c.projetoId)
  const m = medir(banco.desempenho.filter((l) => banco.anuncios.some((a) => a.id === l.anuncioId && a.criativoId === c.id)), 0)
  return (
    <button className="ficha clicavel ficha-criativo" onClick={abrir}>
      <ArteAnuncio arte={c.arte} formato={c.formato} cor={pj?.cor ?? 'cinza'} />
      <strong>{c.nome}</strong>
      <span className="mini">{pj?.nome} · {NOME_FORMATO[c.formato]}</span>
      {m.leads > 0 ? <span className="mini">{m.leads} contatos · <Gasto>{reais(m.cpl ?? 0)}</Gasto> cada</span> : m.gasto > 0 ? <span className="mini">{numero(m.impressoes)} exibições</span> : null}
    </button>
  )
}

function EditarTexto({ c, trava, salvar }: { c: Criativo; trava: boolean; salvar: (m: Partial<Criativo>) => void }) {
  const [texto, setTexto] = useState(c.texto)
  const [titulo, setTitulo] = useState(c.titulo)
  const [vindoDe, setVindoDe] = useState(c.titulo)
  if (c.titulo !== vindoDe) { setVindoDe(c.titulo); setTitulo(c.titulo) }
  return (
    <>
      <label className="campo">Título<input value={titulo} disabled={trava} onChange={(e) => setTitulo(e.target.value)} /></label>
      <label className="campo">Texto<textarea rows={5} value={texto} disabled={trava} onChange={(e) => setTexto(e.target.value)} /></label>
      {!trava && <button className="secundario" disabled={!titulo.trim() || (titulo === c.titulo && texto === c.texto)} onClick={() => salvar({ titulo: titulo.trim(), texto: texto.trim() })}>Salvar texto</button>}
      {trava && c.status === 'aprovado' && <p className="mini">Texto aprovado não muda. Para alterar, crie outro criativo.</p>}
    </>
  )
}

// ---------------------------------------------------------------------
// Leads: quem chamou por causa do anúncio
// ---------------------------------------------------------------------
const MOTIVOS = ['Não respondeu depois de 3 tentativas', 'Só curiosidade', 'Fora da região', 'Número errado', 'Procurava emprego']

function haQuanto(iso: string) {
  const min = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
}

export function Leads({ abrirId }: { abrirId?: string }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [status, setStatus] = useState<'abertos' | LeadMkt['status'] | 'todos'>('abertos')
  const [campanha, setCampanha] = useState('')
  const [busca, setBusca] = useState('')
  const [abertoId, setAbertoId] = useState<string | null>(abrirId ?? null)
  const [mostrar, setMostrar] = useState(25)
  const [motivo, setMotivo] = useState(MOTIVOS[0])
  const cfg = banco.config.marketing
  const edita = acesso.pode('leadsmkt', 'editar')
  const contato = acesso.campo('leadsmkt.contato')
  const todos = acesso.filtrar('leadsmkt', banco.leadsmkt)
  const conta = (s: LeadMkt['status']) => todos.filter((l) => l.status === s).length
  const lista = todos
    .filter((l) => (status === 'todos' ? true : status === 'abertos' ? ['novo', 'conversa'].includes(l.status) : l.status === status))
    .filter((l) => !campanha || l.campanhaId === campanha)
    .filter((l) => (l.nome + l.cidade + (l.mensagem ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => b.recebidoEm.localeCompare(a.recebidoEm))
  const aberto = todos.find((l) => l.id === abertoId)
  const cpDe = (l: LeadMkt) => banco.campanhas.find((c) => c.id === l.campanhaId)
  const pjDe = (l: LeadMkt) => banco.projetos.find((p) => p.id === cpDe(l)?.projetoId)
  const op = aberto && banco.oportunidades.find((o) => o.id === aberto.oportunidadeId)

  function mandar(l: LeadMkt) { alterar((b) => encaminhar(b, l, usuario, novoId), 'Lead encaminhado', `${l.nome} → ${pjDe(l)?.contaId ? `CRM da ${pjDe(l)?.nome}` : 'Hub de Vendas'}`, EMPRESA_PRINCIPAL, 'dados', ['oportunidades', 'contatos']) }
  function mudar(l: LeadMkt, m: Partial<LeadMkt>, acao: string) { alterar((b) => ({ ...b, leadsmkt: b.leadsmkt.map((x) => (x.id === l.id ? { ...x, ...m } : x)) }), acao, l.nome, EMPRESA_PRINCIPAL) }
  function simular() {
    const l = leadDeTeste(banco, novoId)
    if (!l) return
    if (alterar((b) => receberLead(b, l, novoId), 'Contato de anúncio simulado', l.nome, EMPRESA_PRINCIPAL, 'dados', ['oportunidades', 'contatos'])) setAbertoId(l.id)
  }

  return (
    <>
      <Cabecalho titulo="Leads" sub="Quem chamou por causa de um anúncio. O que for negócio vai para Vendas" acoes={acesso.pode('leadsmkt', 'criar') && <button className="secundario" onClick={simular}>Simular contato chegando</button>} />
      <FaixaExemplo />
      <div className="regra-leads">
        <span className="linha-principal"><strong>Mandar para Vendas sozinho</strong><span className="mini">{cfg.encaminharSozinho ? 'Ligado: todo contato novo já vira oportunidade na fila do Comercial.' : 'Desligado: alguém do Marketing lê antes e decide se vale mandar.'} Contato da uAIInvest sempre vai direto para o CRM dela.</span></span>
        <input type="checkbox" className="chave" role="switch" aria-label="Mandar para Vendas sozinho" checked={cfg.encaminharSozinho} disabled={!edita} onChange={(e) => { const v = e.target.checked; alterar((b) => ({ ...b, config: { ...b.config, marketing: { ...b.config.marketing, encaminharSozinho: v } } }), v ? 'Encaminhamento automático de leads ligado' : 'Encaminhamento automático de leads desligado', 'Hub de Marketing', EMPRESA_PRINCIPAL) }} />
      </div>
      <div className="barra-filtros">
        <Segmentado rotulo="Situação" valor={status} onChange={(v) => { setStatus(v); setMostrar(25) }} opcoes={[{ valor: 'abertos', nome: `Para responder (${conta('novo') + conta('conversa')})` }, { valor: 'novo', nome: `Novos (${conta('novo')})` }, { valor: 'encaminhado', nome: `Encaminhados (${conta('encaminhado')})` }, { valor: 'descartado', nome: `Descartados (${conta('descartado')})` }, { valor: 'todos', nome: 'Todos' }]} />
        <select value={campanha} onChange={(e) => setCampanha(e.target.value)} aria-label="Campanha"><option value="">Todas as campanhas</option>{banco.campanhas.filter((c) => todos.some((l) => l.campanhaId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar nome, cidade ou mensagem" />
      </div>
      <section className="painel sem-padding">
        <div className="sem-padding-tabela">
          <table className="tabela-chamados">
            <thead><tr><th>Quem</th><th>O que disse</th><th>Veio de</th><th>Chegou</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {lista.slice(0, mostrar).map((l) => (
                <tr key={l.id} className="clicavel" onClick={() => setAbertoId(l.id)}>
                  <td><button className="titulo-link" onClick={(e) => { e.stopPropagation(); setAbertoId(l.id) }}>{l.nome}</button><div className="mini">{l.cidade}</div></td>
                  <td>{l.mensagem ?? <span className="mini">Preencheu o formulário do site</span>}</td>
                  <td>{cpDe(l)?.nome}<div className="mini">{banco.anuncios.find((a) => a.id === l.anuncioId)?.nome}</div></td>
                  <td className="nowrap">{l.status === 'novo' ? <strong>{haQuanto(l.recebidoEm)}</strong> : haQuanto(l.recebidoEm)}</td>
                  <td><Tag cor={COR_STATUS_LEAD[l.status]}>{NOME_STATUS_LEAD[l.status]}</Tag></td>
                  <td className="td-acoes">{edita && ['novo', 'conversa'].includes(l.status) && <button className={l.status === 'novo' ? 'pequeno' : 'pequeno secundario'} onClick={(e) => { e.stopPropagation(); mandar(l) }}>Mandar para Vendas</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length === 0 && <p className="vazio-grande">Nenhum contato com esse filtro.</p>}
        </div>
      </section>
      {lista.length > mostrar && <button className="secundario" onClick={() => setMostrar(mostrar + 25)}>Mostrar mais {Math.min(25, lista.length - mostrar)} de {numero(lista.length)}</button>}

      {aberto && (
        <Gaveta aberta titulo={aberto.nome} sub={`${aberto.cidade} · chegou ${haQuanto(aberto.recebidoEm)}`} onFechar={() => setAbertoId(null)}>
          <div className="linha-tags espaco"><Tag cor={COR_STATUS_LEAD[aberto.status]}>{NOME_STATUS_LEAD[aberto.status]}</Tag><Tag>{DESTINOS[aberto.canal].nome}</Tag></div>
          {aberto.mensagem && <div className="msg cliente"><div className="msg-topo"><strong>{aberto.nome}</strong><span className="mini">{dataHora(aberto.recebidoEm)}</span></div><p>{aberto.mensagem}</p></div>}
          <dl className="ficha-dados espaco-topo">
            <dt>Telefone</dt><dd><Sensivel acesso={contato} mascara="(31) ••••-••••">{aberto.telefone}</Sensivel></dd>
            <dt>E-mail</dt><dd><Sensivel acesso={contato} mascara="••••@••••">{aberto.email}</Sensivel></dd>
            <dt>Campanha</dt><dd><a className="link" href={`#/marketing/campanhas/${aberto.campanhaId}`}>{cpDe(aberto)?.nome}</a></dd>
            <dt>Anúncio</dt><dd>{banco.anuncios.find((a) => a.id === aberto.anuncioId)?.nome}</dd>
            <dt>Com quem está</dt><dd><Responsavel t="leadsmkt" r={aberto} trocar={(id) => mudar(aberto, { responsavelId: id, status: id && aberto.status === 'novo' ? 'conversa' : aberto.status }, 'Responsável do lead')} /></dd>
            {aberto.motivo && <><dt>Descartado porque</dt><dd>{aberto.motivo}</dd></>}
            {aberto.contaDestino && <><dt>Foi para</dt><dd>CRM da {banco.contas.find((c) => c.id === aberto.contaDestino)?.nome}</dd></>}
            {op && <><dt>Virou negócio</dt><dd>{op.empresa} · {ETAPAS_OPORTUNIDADE.find((e) => e.id === op.etapa)?.nome}{acesso.temApp('vendas') && <> · <a className="link" href={`#/vendas/oportunidades/${op.id}`}>Abrir em Vendas</a></>}</dd></>}
          </dl>
          {edita && ['novo', 'conversa'].includes(aberto.status) && (
            <>
              <div className="barra-acoes-chamado">
                <button onClick={() => mandar(aberto)}>{pjDe(aberto)?.contaId ? `Mandar para o CRM da ${pjDe(aberto)?.nome}` : 'Mandar para Vendas'}</button>
                {aberto.status === 'novo' && acesso.podeAssumir('leadsmkt', aberto) && <button className="secundario" onClick={() => mudar(aberto, { status: 'conversa', responsavelId: usuario?.id }, 'Assumiu a conversa com o lead')}>Assumir a conversa</button>}
              </div>
              <div className="form-linha">
                <select value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo">{MOTIVOS.map((m) => <option key={m}>{m}</option>)}</select>
                <button className="secundario" onClick={() => mudar(aberto, { status: 'descartado', motivo, responsavelId: aberto.responsavelId ?? usuario?.id }, 'Lead descartado')}>Descartar</button>
              </div>
            </>
          )}
          {edita && aberto.status === 'descartado' && <button className="secundario" onClick={() => mudar(aberto, { status: 'conversa', motivo: undefined }, 'Lead reaberto')}>Reabrir</button>}
        </Gaveta>
      )}
    </>
  )
}
