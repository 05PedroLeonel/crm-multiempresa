// Hub de Marketing: resumo das campanhas, o que divulgamos, visão do Meta,
// públicos, verba e conexão. Campanhas, criativos e leads ficam em MarketingCampanhas.tsx.
import { useState, type ReactNode } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { data, mesAno, numero, reais } from '../lib/formato'
import { dia } from '../lib/datas'
import {
  analisar, caminho, leadsNoPeriodo, medir, noIntervalo, noPeriodo, verbaDoMes,
  COR_STATUS_CAMPANHA, LINKS_META, NOME_STATUS_CAMPANHA, NOME_TIPO_PUBLICO, type Medidas,
} from '../lib/marketing'
import { porDia } from '../lib/resumos'
import { Aviso, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag } from '../components/ui'
import { GraficoColunas } from '../components/graficos'
import { PreviaAnuncio, TONS } from '../components/anuncio'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { irPara } from './Clientes'
import { AcaoConselho, BotaoNovaCampanha } from './MarketingCampanhas'
import type { Anuncio, Campanha, CorEquipe, DesempenhoAnuncio, LeadMkt, ProjetoMkt, PublicoMkt } from '../types'

type Dias = 7 | 14 | 30
const PERIODOS = [{ valor: 7 as Dias, nome: '7 dias' }, { valor: 14 as Dias, nome: '14 dias' }, { valor: 30 as Dias, nome: '30 dias' }]
const pct = (v: number, casas = 1) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`

// Aparece em toda tela com número do Meta, enquanto a ligação não existir
export function FaixaExemplo() {
  const { banco } = useDados()
  const acesso = useAcesso()
  if (banco.config.marketing.conectado) return null
  return (
    <div className="faixa-exemplo">
      <span className="desligado" aria-hidden="true" />
      <span><strong>Números de exemplo.</strong> O Meta ainda não está ligado ao CRM.</span>
      {acesso.pode('integracoes', 'ler') && <a className="link" href="#/marketing/conexao">Ver o que falta para ligar</a>}
    </div>
  )
}

// Mostra dinheiro de anúncio conforme o acesso ao campo
export function Gasto({ children }: { children: ReactNode }) {
  const acesso = useAcesso()
  return <Sensivel acesso={acesso.campo('campanhas.gasto')} mascara="R$ ••••">{children}</Sensivel>
}

export function LinkFora({ href, children, principal }: { href: string; children: ReactNode; principal?: boolean }) {
  return <a className={principal ? 'botao-link' : 'botao-link secundario'} href={href} target="_blank" rel="noopener noreferrer">{children}<span aria-hidden="true"> ↗</span><span className="so-leitor"> (abre em outra aba)</span></a>
}

// ---------------------------------------------------------------------
// Do anúncio até a venda
// ---------------------------------------------------------------------
export function CaminhoLead({ m, leads }: { m: Medidas; leads: LeadMkt[] }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const c = caminho(banco, leads)
  const deFora = leads.filter((l) => l.contaDestino).length
  const daLN = leads.length - deFora
  const etapas = [
    { nome: 'Exibições', valor: m.impressoes, taxa: '', dica: 'vezes que o anúncio apareceu' },
    { nome: 'Cliques', valor: m.cliques, taxa: m.impressoes ? pct(m.ctr) : '', dica: 'de quem viu, clicou' },
    { nome: 'Contatos', valor: m.leads, taxa: m.cliques ? pct(m.leads / m.cliques) : '', dica: 'de quem clicou, chamou' },
    { nome: 'Negócios', valor: c.oportunidades, taxa: daLN ? pct(c.oportunidades / daLN, 0) : '', dica: deFora ? `dos ${daLN} contatos da LN` : 'dos contatos, avançou' },
    { nome: 'Vendas', valor: c.vendas, taxa: c.oportunidades ? pct(c.vendas / c.oportunidades, 0) : '', dica: 'dos negócios, fechou' },
  ]
  return (
    <div className="caminho-lead">
      {etapas.map((e, i) => (
        <div key={e.nome} className={`passo-lead ${i >= 3 ? 'crm' : ''}`}>
          <span className="passo-nome">{e.nome}</span>
          <strong>{numero(e.valor)}</strong>
          <span className="mini">{e.taxa && <b>{e.taxa}</b>} {e.dica}</span>
        </div>
      ))}
      <div className="caminho-origem">
        <span>Até aqui o Meta sabe</span>
        <span>Daqui em diante só o CRM sabe{c.receita > 0 && acesso.campo('oportunidades.valor') >= 2 ? `: ${reais(c.receita)} por mês fechados` : ''}</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Resumo das campanhas
// ---------------------------------------------------------------------
export function ResumoCampanhas() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [dias, setDias] = useState<Dias>(30)
  const cfg = banco.config.marketing
  const linhas = noPeriodo(banco, dias)
  const m = medir(linhas, cfg.impostoMeta)
  const leads = leadsNoPeriodo(banco, dias)
  const c = caminho(banco, leads)
  const verba = verbaDoMes(banco)
  const antes = dias <= 14 ? medir(noIntervalo(banco, dia(dias * 2 - 1), dia(dias)), cfg.impostoMeta) : null
  const ve = acesso.campo('campanhas.gasto') >= 2
  const ordem = { ativa: 0, aprovacao: 1, pausada: 2, pronta: 3, rascunho: 4, encerrada: 5 }
  const campanhas = [...banco.campanhas].filter((x) => x.status !== 'rascunho').sort((a, b) => ordem[a.status] - ordem[b.status])
  const comparar = (agora: number, passado?: number) => (passado ? `${agora >= passado ? '+' : '−'}${pct(Math.abs(agora - passado) / passado, 0)} contra os ${dias} dias anteriores` : undefined)

  const porAnuncio = banco.anuncios
    .map((a) => ({ a, m: medir(linhas.filter((l) => l.anuncioId === a.id), cfg.impostoMeta), cp: banco.campanhas.find((x) => x.id === a.campanhaId)! }))
    .filter((x) => x.m.gasto > 0 && x.cp.objetivo !== 'reconhecimento')
  const ordenados = [...porAnuncio].sort((x, y) => (x.m.cpl ?? Infinity) - (y.m.cpl ?? Infinity))
  const melhor = ordenados[0]
  const pior = ordenados.length > 1 ? ordenados[ordenados.length - 1] : undefined

  return (
    <>
      <Cabecalho titulo="Resumo das campanhas" sub="O que os anúncios trouxeram e o que vale fazer agora" acoes={<><Segmentado rotulo="Período" opcoes={PERIODOS} valor={dias} onChange={setDias} /><BotaoNovaCampanha /></>} />
      <FaixaExemplo />
      <p className="frase-resumo">
        {m.gasto === 0 ? 'Nenhum anúncio rodou neste período.' : <>
          Em {dias} dias, {ve ? <><strong>{reais(m.gasto)}</strong> em anúncios trouxeram</> : 'os anúncios trouxeram'} <strong>{numero(m.leads)} contatos</strong>{ve && m.cpl ? <>, a {reais(m.cpl)} cada</> : ''}. {c.oportunidades} {c.oportunidades === 1 ? 'virou' : 'viraram'} negócio e {c.vendas} já {c.vendas === 1 ? 'fechou' : 'fecharam'}. {c.novos > 0 && <>Tem <a className="link-frase" href="#/marketing/leads">{c.novos} {c.novos === 1 ? 'contato esperando' : 'contatos esperando'} resposta</a>.</>}
        </>}
      </p>

      <div className="grade-indicadores">
        <Indicador rotulo="Saiu do caixa" valor={<Gasto>{reais(m.total)}</Gasto>} detalhe={ve ? `${reais(m.gasto)} em anúncio + ${reais(m.imposto)} de imposto` : undefined} />
        <Indicador rotulo="Contatos" valor={numero(m.leads)} detalhe={comparar(m.leads, antes?.leads)} />
        <Indicador rotulo="Custo por contato" valor={<Gasto>{m.cpl ? reais(m.cpl) : '—'}</Gasto>} detalhe={ve ? `limite de ${reais(cfg.custoLeadMax)}` : undefined} tom={ve && m.cpl ? (m.cpl <= cfg.custoLeadMax ? 'bom' : 'ruim') : undefined} />
        <Indicador rotulo="Viraram negócio" valor={numero(c.oportunidades)} detalhe="no Hub de Vendas" />
        <Indicador rotulo="Verba do mês" valor={<Gasto>{pct(verba.pct, 0)}</Gasto>} detalhe={ve ? `${reais(verba.m.gasto)} de ${reais(verba.teto)}` : undefined} tom={ve && verba.estoura ? 'ruim' : undefined} />
      </div>

      <Painel titulo="Do anúncio até a venda"><CaminhoLead m={m} leads={leads} /></Painel>

      <div className="duas-colunas">
        {ve && <Painel titulo="Gasto por dia"><GraficoColunas dados={porDia(linhas, (l) => l.data, (l) => l.gasto, dias)} fmt={(v) => reais(v ?? 0)} altura={150} /></Painel>}
        <Painel titulo="Contatos por dia"><GraficoColunas dados={porDia(linhas, (l) => l.data, (l) => l.leads, dias)} fmt={(v) => numero(v ?? 0)} altura={150} /></Painel>
      </div>

      <h2 className="titulo-secao">Campanha por campanha</h2>
      <div className="lista-campanhas">
        {campanhas.map((cp) => <LinhaResumo key={cp.id} cp={cp} dias={dias} />)}
      </div>

      {melhor && pior && (
        <>
          <h2 className="titulo-secao">Anúncio que mais rende e o que menos rende</h2>
          <div className="duas-colunas alinhar-topo">
            {[{ x: melhor, nome: 'Mais rende', cor: 'verde' as const }, { x: pior, nome: 'Menos rende', cor: 'vermelho' as const }].map(({ x, nome, cor }) => {
              const cr = banco.criativos.find((k) => k.id === x.a.criativoId)!
              return (
                <Painel key={nome} titulo={<>{x.a.nome} <Tag cor={cor}>{nome}</Tag></>}>
                  <div className="anuncio-comparado">
                    <PreviaAnuncio criativo={cr} projeto={banco.projetos.find((p) => p.id === cr.projetoId)} />
                    <dl className="ficha-dados compacta">
                      <dt>Campanha</dt><dd>{x.cp.nome}</dd>
                      <dt>Contatos</dt><dd>{x.m.leads}</dd>
                      <dt>Custo por contato</dt><dd><Gasto>{x.m.cpl ? reais(x.m.cpl) : 'ninguém chamou'}</Gasto></dd>
                      <dt>Quem vê e clica</dt><dd>{pct(x.m.ctr)}</dd>
                      <dt>Gasto</dt><dd><Gasto>{reais(x.m.gasto)}</Gasto></dd>
                    </dl>
                  </div>
                </Painel>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

function LinhaResumo({ cp, dias }: { cp: Campanha; dias: Dias }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const an = analisar(banco, cp, dias)
  const projeto = banco.projetos.find((p) => p.id === cp.projetoId)
  const ve = acesso.campo('campanhas.gasto') >= 2
  return (
    <article className="resumo-campanha">
      <div className="resumo-campanha-texto">
        <div className="linha-tags"><Tag cor={COR_STATUS_CAMPANHA[cp.status]}>{NOME_STATUS_CAMPANHA[cp.status]}</Tag>{projeto && <Tag cor={projeto.cor}>{projeto.nome}</Tag>}</div>
        <a className="titulo-link" href={`#/marketing/campanhas/${cp.id}`}>{cp.nome}</a>
        <p>{ve ? an.frase : `${an.m.leads} contatos no período.`}</p>
      </div>
      <div className={`conselho ${an.conselho.tom}`}>
        <strong>{an.conselho.titulo}</strong>
        <p>{ve ? an.conselho.porque : ''}</p>
        <AcaoConselho cp={cp} conselho={an.conselho} />
      </div>
    </article>
  )
}

// ---------------------------------------------------------------------
// O que divulgamos (projetos)
// ---------------------------------------------------------------------
export function ProjetosMkt() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState({ nome: '', descricao: '', link: '', cor: 'azul' as CorEquipe })
  const cfg = banco.config.marketing
  const cores: CorEquipe[] = ['azul', 'teal', 'roxo', 'rosa', 'verde', 'ambar', 'coral']

  function criar() {
    if (!f.nome.trim()) return
    const p: ProjetoMkt = { id: novoId('pj'), nome: f.nome.trim(), descricao: f.descricao.trim(), link: f.link.trim() || undefined, cor: f.cor, ativo: true }
    alterar((b) => ({ ...b, projetos: [...b.projetos, p] }), 'Projeto para divulgar criado', p.nome, EMPRESA_PRINCIPAL)
    setNovo(false); setF({ nome: '', descricao: '', link: '', cor: 'azul' })
  }

  return (
    <>
      <Cabecalho titulo="O que divulgamos" sub="Cada produto ou projeto da empresa tem as próprias campanhas, criativos e resultados" acoes={acesso.pode('campanhas', 'criar') && <button onClick={() => setNovo(true)}>Novo projeto</button>} />
      <FaixaExemplo />
      <div className="grade-projetos">
        {banco.projetos.map((p) => {
          const cps = banco.campanhas.filter((c) => c.projetoId === p.id)
          const ids = cps.map((c) => c.id)
          const m = medir(noPeriodo(banco, 30).filter((l) => ids.includes(l.campanhaId)), cfg.impostoMeta)
          const leads = leadsNoPeriodo(banco, 30).filter((l) => ids.includes(l.campanhaId))
          const c = caminho(banco, leads)
          return (
            <section key={p.id} className="cartao-projeto" style={{ borderTopColor: TONS[p.cor].medio }}>
              <div>
                <h2>{p.nome}</h2>
                <p>{p.descricao}</p>
              </div>
              <dl className="numeros-projeto">
                <div><dt>Campanhas</dt><dd>{cps.length}<span className="mini"> {cps.filter((x) => x.status === 'ativa').length} no ar</span></dd></div>
                <div><dt>Gasto em 30 dias</dt><dd><Gasto>{reais(m.gasto)}</Gasto></dd></div>
                <div><dt>Contatos</dt><dd>{m.leads}</dd></div>
                <div><dt>{p.contaId ? 'Contatos vão para' : 'Vendas'}</dt><dd className={p.contaId ? 'texto' : ''}>{p.contaId ? 'CRM próprio' : c.vendas}</dd></div>
              </dl>
              {p.atencao && <Aviso tom="alerta">{p.atencao}</Aviso>}
              <div className="acoes-linha">
                <BotaoNovaCampanha projetoId={p.id} secundario />
                {p.link && <span className="mini">{p.link.replace('https://', '')}</span>}
              </div>
            </section>
          )
        })}
      </div>

      <Gaveta aberta={novo} titulo="Novo projeto para divulgar" onFechar={() => setNovo(false)}>
        <div className="form-coluna">
          <label className="campo">Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Site com agente para academias" /></label>
          <label className="campo">O que é, em uma frase<textarea rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
          <label className="campo">Página para onde o anúncio leva<input type="url" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder="https://" /></label>
          <div className="campo">Cor nos anúncios<div className="cores">{cores.map((c) => <button key={c} type="button" className={`cor ${f.cor === c ? 'ativa' : ''}`} style={{ background: TONS[c].medio }} aria-label={c} aria-pressed={f.cor === c} onClick={() => setF({ ...f, cor: c })} />)}</div></div>
          <button onClick={criar} disabled={!f.nome.trim()}>Criar projeto</button>
        </div>
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Visão do Meta: campanha → conjunto → anúncio, e o que só o CRM sabe
// ---------------------------------------------------------------------
interface LinhaMeta { id: string; nome: string; status?: ReactNode; linhas: DesempenhoAnuncio[]; leads: LeadMkt[]; abrir?: () => void; anuncio?: Anuncio }

export function VisaoMeta() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [dias, setDias] = useState<Dias>(30)
  const [cpId, setCpId] = useState<string | null>(null)
  const [cjId, setCjId] = useState<string | null>(null)
  const [verAnuncio, setVerAnuncio] = useState<Anuncio | null>(null)
  const [busca, setBusca] = useState('')
  const imposto = banco.config.marketing.impostoMeta
  const linhas = noPeriodo(banco, dias)
  const leads = leadsNoPeriodo(banco, dias)
  const cp = banco.campanhas.find((c) => c.id === cpId)
  const cj = banco.conjuntos.find((c) => c.id === cjId)
  const receita = acesso.campo('oportunidades.valor') >= 2
  const nomeAn: Record<Anuncio['status'], ReactNode> = { ativo: <Tag cor="verde">Ativo</Tag>, pausado: <Tag cor="coral">Pausado</Tag>, em_analise: <Tag cor="ambar">Em análise</Tag>, reprovado: <Tag cor="vermelho">Reprovado</Tag> }

  const nivel = cj ? 'Anúncio' : cp ? 'Conjunto de anúncios' : 'Campanha'
  const itens: LinhaMeta[] = cj
    ? banco.anuncios.filter((a) => a.conjuntoId === cj.id).map((a) => ({ id: a.id, nome: a.nome, status: nomeAn[a.status], linhas: linhas.filter((l) => l.anuncioId === a.id), leads: leads.filter((l) => l.anuncioId === a.id), abrir: () => setVerAnuncio(a), anuncio: a }))
    : cp
      ? banco.conjuntos.filter((c) => c.campanhaId === cp.id).map((c) => { const ans = banco.anuncios.filter((a) => a.conjuntoId === c.id).map((a) => a.id); return { id: c.id, nome: c.nome, status: <span className="mini">{banco.publicos.find((p) => p.id === c.publicoId)?.nome}</span>, linhas: linhas.filter((l) => l.conjuntoId === c.id), leads: leads.filter((l) => ans.includes(l.anuncioId)), abrir: () => setCjId(c.id) } })
      : banco.campanhas.filter((c) => !['rascunho', 'aprovacao', 'pronta'].includes(c.status)).map((c) => ({ id: c.id, nome: c.nome, status: <Tag cor={COR_STATUS_CAMPANHA[c.status]}>{NOME_STATUS_CAMPANHA[c.status]}</Tag>, linhas: linhas.filter((l) => l.campanhaId === c.id), leads: leads.filter((l) => l.campanhaId === c.id), abrir: () => setCpId(c.id) }))

  const colunas = (ls: DesempenhoAnuncio[], lds: LeadMkt[]) => {
    const m = medir(ls, imposto)
    const c = caminho(banco, lds)
    const deFora = lds.length > 0 && lds.every((l) => l.contaDestino)
    return (
      <>
        <td className="num"><Gasto>{reais(m.gasto)}</Gasto></td>
        <td className="num">{numero(m.impressoes)}</td>
        <td className="num">{numero(m.cliques)}</td>
        <td className="num">{pct(m.ctr)}</td>
        <td className="num"><Gasto>{m.cliques ? reais(m.cpc) : '—'}</Gasto></td>
        <td className="num">{m.leads}</td>
        <td className="num"><Gasto>{m.cpl ? reais(m.cpl) : '—'}</Gasto></td>
        {deFora ? <td className="num crm" colSpan={receita ? 3 : 2}><span className="mini">vão para o CRM da uAIInvest</span></td> : <>
          <td className="num crm">{c.oportunidades}</td>
          <td className="num crm">{c.vendas}</td>
          {receita && <td className="num crm">{c.receita ? reais(c.receita) : '—'}</td>}
        </>}
      </>
    )
  }
  const cr = verAnuncio && banco.criativos.find((c) => c.id === verAnuncio.criativoId)

  return (
    <>
      <Cabecalho titulo="Visão do Meta" sub="A mesma divisão do Gerenciador de Anúncios, com o que só o CRM sabe do lado" acoes={<><LinkFora href={LINKS_META.gerenciador} principal>Abrir o Gerenciador de Anúncios</LinkFora><LinkFora href={LINKS_META.suite}>Abrir o Business Suite</LinkFora></>} />
      <FaixaExemplo />
      <div className="barra-meta">
        <nav className="migalha" aria-label="Nível">
          <button className={!cp ? 'atual' : ''} onClick={() => { setCpId(null); setCjId(null) }}>Todas as campanhas</button>
          {cp && <><span aria-hidden="true">›</span><button className={!cj ? 'atual' : ''} onClick={() => setCjId(null)}>{cp.nome}</button></>}
          {cj && <><span aria-hidden="true">›</span><button className="atual">{cj.nome}</button></>}
        </nav>
        <Segmentado rotulo="Período" opcoes={PERIODOS} valor={dias} onChange={setDias} />
      </div>
      <section className="painel sem-padding">
        <div className="sem-padding-tabela">
          <table className="tabela-meta">
            <thead>
              <tr className="grupos"><th colSpan={2} /><th colSpan={7}>No Meta</th><th colSpan={receita ? 3 : 2} className="crm">Só no CRM</th></tr>
              <tr>
                <th>{nivel}</th><th>{cp && !cj ? 'Público' : 'Situação'}</th>
                <th className="num">Gasto</th><th className="num">Exibições</th><th className="num">Cliques</th><th className="num">Taxa de clique</th><th className="num">Por clique</th><th className="num">Contatos</th><th className="num">Por contato</th>
                <th className="num crm">Negócios</th><th className="num crm">Vendas</th>{receita && <th className="num crm">Por mês</th>}
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id} className="clicavel" onClick={i.abrir}>
                  <td><button className="titulo-link" onClick={(e) => { e.stopPropagation(); i.abrir?.() }}>{i.nome}</button></td>
                  <td>{i.status}</td>
                  {colunas(i.linhas, i.leads)}
                </tr>
              ))}
              {itens.length > 1 && <tr className="total"><td colSpan={2}>Total</td>{colunas(itens.flatMap((i) => i.linhas), itens.flatMap((i) => i.leads))}</tr>}
            </tbody>
          </table>
        </div>
      </section>
      <p className="mini">Clique numa linha para descer um nível. Os valores do Meta são sem imposto; na fatura entram mais {pct(imposto, 2)}.</p>

      <div className="duas-colunas alinhar-topo espaco-topo">
        <Painel titulo="Ver os anúncios dos concorrentes">
          <p>A Biblioteca de Anúncios é pública: mostra tudo que qualquer empresa está anunciando agora. Funciona hoje, mesmo sem a ligação.</p>
          <form className="form-linha" onSubmit={(e) => e.preventDefault()}>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome da empresa ou assunto" aria-label="Empresa ou assunto" />
            <LinkFora href={LINKS_META.biblioteca(busca.trim() || 'atendimento whatsapp')} principal>Procurar</LinkFora>
          </form>
        </Painel>
        <Painel titulo="Por que o Meta abre em outra aba">
          <p>O Facebook bloqueia a própria tela dentro de outros sites, para ninguém roubar senha. Então os botões abrem o Meta com o login de quem clicou, e os números aparecem aqui, na nossa tela, junto com as vendas.</p>
        </Painel>
      </div>

      <Gaveta aberta={!!verAnuncio} titulo={verAnuncio?.nome ?? ''} sub={cp?.nome} onFechar={() => setVerAnuncio(null)}>
        {verAnuncio && cr && (
          <>
            <PreviaAnuncio criativo={cr} projeto={banco.projetos.find((p) => p.id === cr.projetoId)} />
            <button className="secundario" onClick={() => irPara(`marketing/criativos/${cr.id}`)}>Abrir o criativo</button>
          </>
        )}
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Públicos
// ---------------------------------------------------------------------
export function PublicosMkt() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [novo, setNovo] = useState(false)
  const vazio = { nome: '', tipo: 'interesse' as PublicoMkt['tipo'], local: 'Belo Horizonte + 40 km', idadeMin: 25, idadeMax: 60, interesses: '' }
  const [f, setF] = useState(vazio)

  function criar() {
    if (!f.nome.trim()) return
    const p: PublicoMkt = { id: novoId('pb'), nome: f.nome.trim(), tipo: f.tipo, local: f.local.trim(), idadeMin: f.idadeMin, idadeMax: Math.max(f.idadeMin, f.idadeMax), interesses: f.interesses.split(',').map((x) => x.trim()).filter(Boolean), tamanho: 0 }
    alterar((b) => ({ ...b, publicos: [...b.publicos, p] }), 'Público criado', p.nome, EMPRESA_PRINCIPAL)
    setNovo(false); setF(vazio)
  }

  return (
    <>
      <Cabecalho titulo="Públicos" sub="Para quem o anúncio aparece. Guardados aqui, servem para várias campanhas" acoes={acesso.pode('campanhas', 'criar') && <button onClick={() => setNovo(true)}>Novo público</button>} />
      <FaixaExemplo />
      <div className="grade-publicos">
        {banco.publicos.map((p) => {
          const cjs = banco.conjuntos.filter((c) => c.publicoId === p.id)
          // Campanha só para aparecer não traz contato, então não entra na conta do custo por contato
          const m = medir(banco.desempenho.filter((l) => cjs.some((c) => c.id === l.conjuntoId) && banco.campanhas.find((x) => x.id === l.campanhaId)?.objetivo !== 'reconhecimento'), 0)
          const cps = [...new Set(cjs.map((c) => banco.campanhas.find((x) => x.id === c.campanhaId)?.nome))].filter(Boolean)
          return (
            <section key={p.id} className="painel publico">
              <div className="linha-tags"><Tag cor={p.tipo === 'quente' ? 'coral' : p.tipo === 'parecido' ? 'roxo' : 'azul'} title={NOME_TIPO_PUBLICO[p.tipo].explica}>{NOME_TIPO_PUBLICO[p.tipo].nome}</Tag><span className="mini">{p.tamanho ? `cerca de ${numero(p.tamanho)} pessoas` : 'tamanho: o Meta calcula depois'}</span></div>
              <h2>{p.nome}</h2>
              <p className="mini">{p.local} · {p.idadeMin} a {p.idadeMax} anos</p>
              {p.interesses.length > 0 && <div className="linha-tags">{p.interesses.map((i) => <Tag key={i}>{i}</Tag>)}</div>}
              <dl className="numeros-projeto">
                <div><dt>Contatos</dt><dd>{m.leads}</dd></div>
                <div><dt>Por contato</dt><dd><Gasto>{m.cpl ? reais(m.cpl) : '—'}</Gasto></dd></div>
              </dl>
              <span className="mini">{cps.length ? `Usado em: ${cps.join(', ')}` : 'Ainda não foi usado'}</span>
            </section>
          )
        })}
      </div>
      <Gaveta aberta={novo} titulo="Novo público" onFechar={() => setNovo(false)}>
        <div className="form-coluna">
          <label className="campo">Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Donos de academia em BH" /></label>
          <div className="campo">Como o Meta encontra essas pessoas
            <div className="escolha-area">
              {(Object.keys(NOME_TIPO_PUBLICO) as PublicoMkt['tipo'][]).map((t) => <button key={t} type="button" className={f.tipo === t ? 'ativo' : ''} aria-pressed={f.tipo === t} onClick={() => setF({ ...f, tipo: t })}><strong>{NOME_TIPO_PUBLICO[t].nome}</strong><span>{NOME_TIPO_PUBLICO[t].explica}</span></button>)}
            </div>
          </div>
          <label className="campo">Onde<input value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} /></label>
          <div className="form-linha">
            <label className="campo curto">Idade de<input type="number" min={18} max={65} value={f.idadeMin} onChange={(e) => setF({ ...f, idadeMin: Number(e.target.value) })} /></label>
            <label className="campo curto">até<input type="number" min={18} max={65} value={f.idadeMax} onChange={(e) => setF({ ...f, idadeMax: Number(e.target.value) })} /></label>
          </div>
          {f.tipo === 'interesse' && <label className="campo">Interesses, separados por vírgula<input value={f.interesses} onChange={(e) => setF({ ...f, interesses: e.target.value })} placeholder="Academia, Musculação" /></label>}
          <button onClick={criar} disabled={!f.nome.trim()}>Salvar público</button>
        </div>
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Verba
// ---------------------------------------------------------------------
export function VerbaMkt() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const cfg = banco.config.marketing
  const v = verbaDoMes(banco)
  const edita = acesso.pode('verbamkt', 'editar')
  const [f, setF] = useState({ teto: String(cfg.tetoMensal), alerta: String(Math.round(cfg.alertaPct * 100)), custo: String(cfg.custoLeadMax) })
  const mudou = Number(f.teto) !== cfg.tetoMensal || Number(f.alerta) !== Math.round(cfg.alertaPct * 100) || Number(f.custo) !== cfg.custoLeadMax
  const linhasMes = banco.desempenho.filter((l) => l.data.slice(0, 7) === v.mes)
  const aprovar = banco.campanhas.filter((c) => c.status === 'aprovacao')
  const quem = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo' && (m.admin || banco.equipes.some((e) => m.equipes.includes(e.id) && (e.acessos.tabelas.verbamkt?.editar ?? 0) > 0)))
  const largura = (x: number) => `${Math.min(100, (x / Math.max(v.teto, v.previsto)) * 100)}%`

  function salvar() {
    const teto = Number(f.teto), alerta = Number(f.alerta) / 100, custo = Number(f.custo)
    if (!(teto > 0) || !(alerta > 0 && alerta <= 1) || !(custo > 0)) return
    alterar((b) => ({ ...b, config: { ...b.config, marketing: { ...b.config.marketing, tetoMensal: teto, alertaPct: alerta, custoLeadMax: custo } } }), 'Limites da verba de marketing alterados', `teto ${reais(teto)}, contato até ${reais(custo)}`, EMPRESA_PRINCIPAL)
  }

  return (
    <>
      <Cabecalho titulo="Verba" sub={`Quanto dá para gastar em anúncios em ${mesAno(v.mes)}`} />
      <FaixaExemplo />
      <Painel>
        <p className="frase-resumo sem-margem">
          Já foram <strong><Gasto>{reais(v.m.gasto)}</Gasto></strong> de {reais(v.teto)}. {v.ritmo > 0 ? <>No ritmo de {reais(v.ritmo)} por dia, o mês fecha em <strong>{reais(v.previsto)}</strong>{v.estoura ? <>, <span className="neg">{reais(v.previsto - v.teto)} acima do teto</span></> : ', dentro do teto'}.</> : 'Nenhuma campanha no ar.'}
        </p>
        <div className="trilho-verba" role="img" aria-label={`Gasto ${reais(v.m.gasto)}, previsto ${reais(v.previsto)}, teto ${reais(v.teto)}`}>
          <span className="previsto" style={{ width: largura(v.previsto) }} />
          <span className="gasto" style={{ width: largura(v.m.gasto) }} />
          <i style={{ left: largura(v.teto * cfg.alertaPct) }} title={`Aviso em ${pct(cfg.alertaPct, 0)}`} />
        </div>
        <div className="legenda-niveis">
          <span><i className="amostra gasto" />Gasto</span><span><i className="amostra previsto" />Previsto até o fim do mês</span><span><i className="amostra aviso-teto" />Aviso em {pct(cfg.alertaPct, 0)}</span>
        </div>
      </Painel>

      {aprovar.length > 0 && (
        <Painel titulo="Esperando aprovação da verba">
          <div className="lista-acoes">
            {aprovar.map((c) => (
              <button key={c.id} className="linha-acao" onClick={() => irPara(`marketing/campanhas/${c.id}`)}>
                <span className="marca-tom ambar" aria-hidden="true" />
                <span className="linha-principal"><strong>{c.nome}</strong><span className="mini">{reais(c.orcamentoDiario)} por dia{c.fim ? ` até ${data(c.fim)}` : ''} · começa em {data(c.inicio)}</span></span>
                <span className="seta">›</span>
              </button>
            ))}
          </div>
        </Painel>
      )}

      <div className="duas-colunas larga-esquerda alinhar-topo">
        <section className="painel sem-padding">
          <div className="sem-padding-tabela">
            <table>
              <thead><tr><th>Campanha</th><th className="num">Por dia</th><th className="num">Gasto no mês</th><th className="num">Com imposto</th></tr></thead>
              <tbody>
                {banco.campanhas.map((c) => ({ c, m: medir(linhasMes.filter((l) => l.campanhaId === c.id), cfg.impostoMeta) })).filter((x) => x.m.gasto > 0 || x.c.status === 'ativa').map(({ c, m }) => (
                  <tr key={c.id}>
                    <td><a className="titulo-link" href={`#/marketing/campanhas/${c.id}`}>{c.nome}</a><div className="mini">{NOME_STATUS_CAMPANHA[c.status]}</div></td>
                    <td className="num">{c.status === 'ativa' ? reais(c.orcamentoDiario) : '—'}</td>
                    <td className="num"><Gasto>{reais(m.gasto)}</Gasto></td>
                    <td className="num"><Gasto>{reais(m.total)}</Gasto></td>
                  </tr>
                ))}
                <tr className="total"><td>Total</td><td className="num">{reais(v.ritmo)}</td><td className="num"><Gasto>{reais(v.m.gasto)}</Gasto></td><td className="num"><Gasto>{reais(v.m.total)}</Gasto></td></tr>
              </tbody>
            </table>
          </div>
        </section>
        <div>
          <Painel titulo="Limites">
            <div className="form-coluna">
              <label className="campo">Teto por mês (R$, sem imposto)<input inputMode="decimal" disabled={!edita} value={f.teto} onChange={(e) => setF({ ...f, teto: e.target.value.replace(',', '.') })} /></label>
              <label className="campo">Avisar quando passar de (%)<input inputMode="numeric" disabled={!edita} value={f.alerta} onChange={(e) => setF({ ...f, alerta: e.target.value })} /></label>
              <label className="campo">Máximo por contato (R$)<input inputMode="decimal" disabled={!edita} value={f.custo} onChange={(e) => setF({ ...f, custo: e.target.value.replace(',', '.') })} /></label>
              {edita ? <button onClick={salvar} disabled={!mudou}>Salvar limites</button> : <p className="mini">Só quem aprova verba muda os limites.</p>}
            </div>
          </Painel>
          <Painel titulo="Quem aprova">
            <p className="mini">Nenhuma campanha vai para o ar sem a verba aprovada por uma destas pessoas.</p>
            <div className="linha-tags">{quem.map((m) => <Tag key={m.id} cor="roxo">{m.nome}</Tag>)}</div>
          </Painel>
          <Painel titulo="O imposto do Meta">
            <p>Desde janeiro de 2026 o Meta soma {pct(cfg.impostoMeta, 2)} de impostos na fatura (PIS, Cofins e ISS). Para cada R$ 100 em anúncio, saem {reais(100 * (1 + cfg.impostoMeta))} do caixa.</p>
          </Painel>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
// Conexão com o Meta
// ---------------------------------------------------------------------
const ETAPAS: { id: string; nome: string; explica: string; quem: string }[] = [
  { id: 'pagina', nome: 'Página da empresa no Facebook e perfil comercial no Instagram', explica: 'É em nome dela que o anúncio aparece.', quem: 'Marketing' },
  { id: 'portfolio', nome: 'Portfólio de negócios no Meta', explica: 'O “guarda-chuva” que junta a página, a conta de anúncios e as pessoas. De graça.', quem: 'Marketing' },
  { id: 'conta', nome: 'Conta de anúncios com forma de pagamento', explica: 'Colocar saldo antes (pré-pago) ajuda a não gastar além do combinado.', quem: 'Financeiro' },
  { id: 'servidor', nome: 'CRM no servidor, e não só no navegador', explica: 'A chave do Meta não pode ficar numa página aberta. Ela mora no servidor (Supabase), que já está desenhado.', quem: 'Desenvolvimento' },
  { id: 'aplicativo', nome: 'Aplicativo nosso cadastrado no Meta', explica: 'Só para a nossa própria conta de anúncios, então não precisa passar pela análise do Meta.', quem: 'Desenvolvimento' },
  { id: 'chave', nome: 'Chave de acesso guardada no servidor', explica: 'Com ela o CRM busca os números sozinho, algumas vezes por dia.', quem: 'Desenvolvimento' },
]
const FASES = [
  { nome: 'Agora', titulo: 'Planejar aqui, criar lá à mão', itens: ['Montar campanha, público e criativo no CRM', 'Aprovar a verba antes de gastar', 'Copiar a ficha pronta e colar no Gerenciador', 'Pesquisar anúncios de concorrentes'], estado: 'pronto' },
  { nome: 'Fase 1', titulo: 'Ler os números', itens: ['Gasto, cliques e contatos entram sozinhos', 'O resumo e os conselhos passam a usar números reais', 'Contato pelo WhatsApp ou pela nossa página já cai em Leads'], estado: 'servidor' },
  { nome: 'Fase 2', titulo: 'Criar e pausar daqui', itens: ['A campanha aprovada nasce pausada no Meta', 'Alguém confere e liga', 'Pausar e mudar a verba sem sair do CRM'], estado: 'servidor' },
  { nome: 'Fase 3', titulo: 'Fechar o ciclo', itens: ['Formulário do Meta caindo no CRM (precisa da análise deles)', 'Avisar o Meta quando um contato virou venda, para ele achar gente parecida'], estado: 'analise' },
]

export function ConexaoMeta() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const cfg = banco.config.marketing
  const edita = acesso.pode('integracoes', 'editar')
  const feitas = cfg.etapas.filter((e) => e.feita).length

  function marcar(id: string, feita: boolean) {
    alterar((b) => ({ ...b, config: { ...b.config, marketing: { ...b.config.marketing, etapas: b.config.marketing.etapas.map((e) => (e.id === id ? { ...e, feita } : e)) } } }), feita ? 'Passo da conexão com o Meta concluído' : 'Passo da conexão com o Meta reaberto', ETAPAS.find((e) => e.id === id)?.nome ?? id, EMPRESA_PRINCIPAL)
  }

  return (
    <>
      <Cabecalho titulo="Conexão com o Meta" sub="O que falta para os números de verdade entrarem aqui" />
      <div className="estado-conexao">
        <span className="desligado grande" aria-hidden="true" />
        <div><strong>Desligado</strong><span>Tudo no Hub de Marketing usa dados de exemplo. {feitas} de {ETAPAS.length} passos marcados.</span></div>
        <button disabled title="Só funciona quando o CRM estiver no servidor">Conectar conta do Meta</button>
      </div>

      <div className="duas-colunas larga-esquerda alinhar-topo">
        <Painel titulo="Passos, na ordem">
          <ol className="passos-conexao">
            {ETAPAS.map((e) => {
              const feita = !!cfg.etapas.find((x) => x.id === e.id)?.feita
              return (
                <li key={e.id} className={feita ? 'feita' : ''}>
                  <label>
                    <input type="checkbox" checked={feita} disabled={!edita} onChange={(ev) => marcar(e.id, ev.target.checked)} />
                    <span><strong>{e.nome}</strong><span className="mini">{e.explica}</span></span>
                  </label>
                  <Tag>{e.quem}</Tag>
                </li>
              )
            })}
          </ol>
        </Painel>
        <div>
          <Painel titulo="Quanto custa ligar">
            <dl className="ficha-dados compacta">
              <dt>Usar a ligação (API)</dt><dd>Grátis: a documentação do Meta não fala em cobrança</dd>
              <dt>Anúncios</dt><dd>A verba que vocês escolherem, mais {pct(cfg.impostoMeta, 2)} de imposto</dd>
              <dt>Servidor</dt><dd>O mesmo do CRM, sem outro plano</dd>
            </dl>
          </Painel>
          <Painel titulo="Atalho sem programar">
            <p>O Meta tem um conector oficial para assistentes de IA. Ligado ao Claude, dá para perguntar “como foram os anúncios esta semana?” e receber a resposta na conversa, com os números reais, antes mesmo de a ligação com o CRM ficar pronta.</p>
            <p className="mini">Ele roda na conversa com o Claude, e não dentro deste CRM.</p>
          </Painel>
        </div>
      </div>

      <h2 className="titulo-secao">O que muda em cada fase</h2>
      <div className="fases">
        {FASES.map((f) => (
          <section key={f.nome} className={`fase ${f.estado}`}>
            <span className="fase-nome">{f.nome}</span>
            <h2>{f.titulo}</h2>
            <ul>{f.itens.map((i) => <li key={i}>{i}</li>)}</ul>
            <Tag cor={f.estado === 'pronto' ? 'verde' : f.estado === 'servidor' ? 'azul' : 'ambar'}>{f.estado === 'pronto' ? 'Já funciona' : f.estado === 'servidor' ? 'Depende do servidor' : 'Depende do Meta'}</Tag>
          </section>
        ))}
      </div>
    </>
  )
}
