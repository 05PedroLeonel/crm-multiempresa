// Gestão e Liderança: o meu dia, as reuniões e os combinados.
import { useMemo, useState } from 'react'
import { novoId, useAcesso, useDados } from '../lib/store'
import { dia, diasAte } from '../lib/datas'
import { data, plural } from '../lib/formato'
import { agoraLocal, ativos, atrasado, daPauta, participa, pautaPronta, primeiroNome, PRIVADAS, quandoFala, saudeDaSemana, semAta, TIPO_REUNIAO, veCombinado, veReuniao } from '../lib/gestao'
import { AREAS, resumirArea, type Leitor } from '../lib/resumos'
import { sentinelaPorId, ultimaRonda, SENTINELAS } from '../lib/sentinelas'
import { Avatar, Cabecalho, Gaveta, Painel, Segmentado, Tag, Vazio } from '../components/ui'
import { JanelaReuniao } from './GestaoReuniao'
import type { AppId } from '../lib/acessos'
import type { Combinado, Reuniao, TipoReuniao } from '../types'

const EMPRESA = 'ln' // código interno da empresa dona do CRM, igual nas duas edições

/** O que esta pessoa vê da Gestão. No servidor já chega recortado; na demonstração, o corte é aqui. */
export function useGestao() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  return useMemo(() => {
    const q = acesso.quem!, eu = usuario!.id
    const reunioes = banco.reunioes.filter((r) => veReuniao(q, r)).sort((a, b) => a.quando.localeCompare(b.quando)), combinados = banco.combinados.filter((c) => veCombinado(q, c))
    return { eu, reunioes, combinados, minhas: reunioes.filter((r) => participa(r, eu)), saude: saudeDaSemana(banco, eu) }
  }, [banco, usuario, acesso])
}
/** O leitor de resumos com o acesso da pessoa: a pauta nunca mostra número que ela não veria na área. */
export function useLeitor(): Leitor {
  const acesso = useAcesso()
  return useMemo(() => ({ ve: (t) => acesso.pode(t, 'ler'), lista: (t, l) => acesso.filtrar(t, l), campo: acesso.campo, nomes: () => true }), [acesso])
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const Tipo = ({ t }: { t: TipoReuniao }) => <Tag cor={TIPO_REUNIAO[t].cor}>{TIPO_REUNIAO[t].nome}</Tag>
/** Quem fez ou avisou: uma pessoa, um agente de IA, uma ronda automática ou uma trava do sistema. */
export function Origem({ de }: { de: 'pessoa' | 'agente' | 'sentinela' | 'trava' }) {
  const nome = { pessoa: 'Pessoa', agente: 'Agente', sentinela: 'Sentinela', trava: 'Trava' }[de]
  return <span className={`origem ${de}`} title={{ pessoa: 'Feito por alguém da equipe', agente: 'Feito por um agente de IA', sentinela: 'Encontrado por uma ronda automática', trava: 'Barrado por uma regra do sistema' }[de]}>{nome}</span>
}

// ---------------------------------------------------------------------
// Meu dia
// ---------------------------------------------------------------------
export function MeuDia() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso(), leitor = useLeitor(), g = useGestao()
  const [marcando, setMarcando] = useState(false)
  const [aberta, setAberta] = useState<string | null>(null)
  const agora = agoraLocal(), hoje = dia(0)
  const proximas = g.minhas.filter((r) => r.situacao === 'marcada' && r.quando >= agora.slice(0, 11) + '00:00' && !semAta(r)).slice(0, 7), deHoje = proximas.filter((r) => r.quando.slice(0, 10) === hoje)
  const semata = g.minhas.filter((r) => r.donoId === g.eu && semAta(r))
  const meus = g.combinados.filter((c) => c.donoId === g.eu && c.situacao === 'aberto' && (!c.prazo || c.prazo <= dia(-7))).sort((a, b) => (a.prazo ?? '9').localeCompare(b.prazo ?? '9')), urgentes = meus.filter((c) => c.prazo && c.prazo <= hoje)
  const areas = AREAS.filter((a) => acesso.temApp(a as AppId)).map((a) => resumirArea(banco, leitor, a)), atencao = areas.flatMap((a) => a.atencao)
  const decidir = atencao.filter((a) => a.decisao && acesso.pode(a.decisao[0], a.decisao[1])), agir = atencao.filter((a) => a.tom === 'vermelho' && !a.decisao).slice(0, 4)
  const rondas = SENTINELAS.map((s) => ultimaRonda(banco, s.id)).filter((r) => !!r && r.novos.length > 0).map((r) => r!), novidades = banco.achados.filter((x) => x.contaId === EMPRESA).slice(0, 2)
  const partes = [deHoje.length && plural(deHoje.length, 'reunião', 'reuniões'), urgentes.length && plural(urgentes.length, 'combinado para resolver', 'combinados para resolver'), decidir.length && plural(decidir.length, 'decisão esperando você', 'decisões esperando você')].filter(Boolean) as string[]
  return (
    <div className="meudia">
      <header className="dia-topo">
        <div>
          <p className="dia-data">{capital(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
          <h1>{partes.length ? `Hoje tem ${partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0]}.` : `Dia livre, ${usuario!.nome.split(' ')[0]}. Nada marcado e nada atrasado.`}</h1>
        </div>
        {acesso.pode('reunioes', 'criar') && <button onClick={() => setMarcando(true)}>Marcar reunião</button>}
      </header>
      <div className="dia-colunas">
        <div>
          <Painel titulo="Próximas reuniões" acoes={<a className="link" href="#/gestao/reunioes">Ver todas</a>}>
            {semata.length > 0 && <ul className="lista-dia">{semata.map((r) => <li key={r.id} className="linha-dia alerta"><span className="dia-hora">{quandoFala(r)}</span><span className="linha-principal"><strong>{r.titulo}</strong><span className="mini">Já aconteceu e ainda não tem ata</span></span><button className="pequeno" onClick={() => setAberta(r.id)}>Fechar a ata</button></li>)}</ul>}
            {proximas.length === 0 ? <Vazio>Nenhuma reunião marcada.</Vazio> : <ul className="lista-dia">{proximas.map((r) => <LinhaReuniao key={r.id} r={r} abrir={() => setAberta(r.id)} />)}</ul>}
          </Painel>
          {decidir.length + agir.length > 0 && (
            <Painel titulo="Espera você">
              <ul className="lista-dia">{[...decidir, ...agir].map((a) => <li key={a.id} className={`linha-dia ${a.tom === 'vermelho' ? 'grave' : 'alerta'}`}><span className="linha-principal"><strong>{a.texto}</strong><span className="mini">{a.detalhe}</span></span>{a.decisao && <Tag cor="ambar">Decidir</Tag>}<a className="botao-link secundario" href={`#/${a.ir}`}>Abrir</a></li>)}</ul>
            </Painel>
          )}
        </div>
        <div>
          <Painel titulo="O que eu combinei" acoes={<a className="link" href="#/gestao/combinados">Ver todos</a>}>
            {meus.length === 0 ? <Vazio>Nada para os próximos sete dias.</Vazio> : <ul className="lista-combinados">{meus.map((c) => <LinhaCombinado key={c.id} c={c} curta />)}</ul>}
          </Painel>
          {rondas.length > 0 && (
            <Painel titulo="As sentinelas viram" acoes={acesso.areasDe('ia').some((a) => a.id === 'sentinelas') && acesso.temApp('ia') ? <a className="link" href="#/ia/sentinelas">Ver rondas</a> : undefined}>
              <ul className="lista-dia">{rondas.slice(0, 4).map((r) => { const novos = r.pontos.filter((p) => r.novos.includes(p.chave)); return <li key={r.id} className="linha-dia"><Origem de="sentinela" /><span className="linha-principal"><strong>{sentinelaPorId(r.sentinela)?.nome}</strong><span className="mini">{r.resumo ?? novos.map((p) => p.texto).slice(0, 2).join('. ')}</span></span><a className="link" href={`#/${novos[0].ir}`}>Ver</a></li> })}</ul>
            </Painel>
          )}
          {novidades.length > 0 && acesso.pode('iniciativas', 'ler') && <Painel titulo="Novidades" acoes={<a className="link" href="#/gestao/novidades">Ver todas</a>}><ul className="lista-dia">{novidades.map((x) => <li key={x.id} className="linha-dia"><Origem de="agente" /><span className="linha-principal"><strong>{x.titulo}</strong><span className="mini">{x.leitura}</span></span></li>)}</ul></Painel>}
        </div>
      </div>
      {marcando && <MarcarReuniao fechar={(id) => { setMarcando(false); if (id) setAberta(id) }} />}
      {aberta && <JanelaReuniao id={aberta} fechar={() => setAberta(null)} />}
    </div>
  )
}

export function Pessoas({ ids }: { ids: string[] }) {
  const { banco } = useDados()
  return <span className="avatares" title={ids.map((i) => banco.membros.find((m) => m.id === i)?.nome).join(', ')}>{ids.slice(0, 4).map((i) => <Avatar key={i} nome={banco.membros.find((m) => m.id === i)?.nome ?? '?'} />)}{ids.length > 4 && <span className="mais">+{ids.length - 4}</span>}</span>
}

function LinhaReuniao({ r, abrir }: { r: Reuniao; abrir: () => void }) {
  const { banco, usuario } = useDados()
  const eu = usuario!.id, outros = [r.donoId, ...r.pessoas].filter((p) => p !== eu), leitor = useLeitor()
  // "Pauta pronta" conta o que as pessoas puseram e o que o CRM já juntou
  const n = useMemo(() => r.pauta.length + (r.donoId === eu ? pautaPronta(banco, r, r.tipo === 'diretoria' ? AREAS.filter((a) => leitor.ve('iniciogeral') || leitor.ve(({ vendas: 'oportunidades', marketing: 'campanhas', atendimento: 'chamados', contratos: 'contratos', financeiro: 'faturas', ia: 'agentes', acessos: 'usuarios' } as const)[a])).map((a) => ({ nome: a, ...resumirArea(banco, leitor, a) })) : []).reduce((s, b) => s + b.fatos.length, 0) : 0), [banco, r, eu, leitor])
  return (
    <li className="linha-dia">
      <span className="dia-hora">{quandoFala(r)}</span>
      <span className="linha-principal"><strong>{r.titulo}</strong><span className="mini">{r.duracaoMin} min{PRIVADAS.includes(r.tipo) ? ', só vocês dois veem' : `, com ${outros.map((p) => primeiroNome(banco, p)).join(', ')}`}</span></span>
      <Tipo t={r.tipo} />
      <button className="secundario pequeno" onClick={abrir}>Pauta{n > 0 && <span className="contagem">{n}</span>}</button>
    </li>
  )
}

// ---------------------------------------------------------------------
// Reuniões
// ---------------------------------------------------------------------
export function Reunioes({ abrirId }: { abrirId?: string }) {
  const { banco } = useDados()
  const acesso = useAcesso(), g = useGestao()
  const [qual, setQual] = useState<'proximas' | 'semata' | 'feitas'>('proximas')
  const [tipo, setTipo] = useState<'' | TipoReuniao>('')
  const [marcando, setMarcando] = useState<Partial<NovaReuniao> | null>(null)
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const agora = agoraLocal()
  const grupos = { proximas: g.reunioes.filter((r) => r.situacao === 'marcada' && !semAta(r, agora)), semata: g.reunioes.filter((r) => semAta(r, agora)), feitas: g.reunioes.filter((r) => r.situacao === 'feita').reverse() }
  const lista = grupos[qual].filter((r) => !tipo || r.tipo === tipo), sugeridas = g.saude.pessoas.filter((p) => g.saude.alertas.some((a) => a.texto.includes(`1 a 1 com ${p.m.nome.split(' ')[0]}`)))
  const dias = [...new Set(lista.map((r) => r.quando.slice(0, 10)))]
  return (
    <>
      <Cabecalho titulo="Reuniões" sub="A pauta chega pronta com o que o CRM já sabe. A ata vira combinado com dono e prazo." acoes={acesso.pode('reunioes', 'criar') && <button onClick={() => setMarcando({})}>Marcar reunião</button>} />
      <div className="barra-filtros">
        <Segmentado rotulo="Quais" opcoes={[{ valor: 'proximas', nome: `Próximas (${grupos.proximas.length})` }, { valor: 'semata', nome: `Sem ata (${grupos.semata.length})` }, { valor: 'feitas', nome: 'Já aconteceram' }]} valor={qual} onChange={setQual} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoReuniao)} aria-label="Tipo"><option value="">Todos os tipos</option>{(Object.keys(TIPO_REUNIAO) as TipoReuniao[]).map((t) => <option key={t} value={t}>{TIPO_REUNIAO[t].nome}</option>)}</select>
      </div>
      {qual === 'proximas' && sugeridas.length > 0 && <div className="sugestoes-reuniao"><strong>Faz tempo que você não conversa a dois com</strong>{sugeridas.map((p) => <button key={p.m.id} className="chip" onClick={() => setMarcando({ tipo: 'um_a_um', pessoas: [p.m.id] })}>{p.m.nome.split(' ')[0]}{p.dias1a1 !== null ? `, há ${p.dias1a1} dias` : ', nunca'}</button>)}</div>}
      {lista.length === 0 ? <Vazio>{qual === 'semata' ? 'Toda reunião que aconteceu tem ata.' : 'Nenhuma reunião aqui.'}</Vazio> : dias.map((d) => (
        <section key={d} className="dia-reunioes">
          <h2>{capital(new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
          <div className="lista-linhas">{lista.filter((r) => r.quando.startsWith(d)).map((r) => (
            <button key={r.id} className="linha-item" onClick={() => setAberta(r.id)}>
              <span className="dia-hora">{r.quando.slice(11)}</span>
              <span className="linha-principal"><strong>{r.titulo} <Tipo t={r.tipo} /></strong><span className="mini">{r.situacao === 'feita' ? `${plural(r.decisoes.length, 'decisão', 'decisões')}, ${plural(g.combinados.filter((c) => c.reuniaoId === r.id).length, 'combinado', 'combinados')}` : `${r.duracaoMin} min, ${plural(r.pauta.length, 'assunto na pauta', 'assuntos na pauta')}${r.repete ? `, ${r.repete}` : ''}`}{r.clienteId && `, ${banco.contas.find((c) => c.id === r.clienteId)?.nome}`}</span></span>
              <Pessoas ids={[r.donoId, ...r.pessoas]} /><span className="seta">›</span>
            </button>
          ))}</div>
        </section>
      ))}
      {marcando && <MarcarReuniao inicial={marcando} fechar={(id) => { setMarcando(null); if (id) setAberta(id) }} />}
      {aberta && <JanelaReuniao id={aberta} fechar={() => setAberta(null)} />}
    </>
  )
}

interface NovaReuniao { tipo: TipoReuniao; pessoas: string[]; titulo: string; dia: string; hora: string; duracaoMin: number; repete: '' | NonNullable<Reuniao['repete']>; clienteId: string; pauta: string }
export function MarcarReuniao({ inicial = {}, fechar }: { inicial?: Partial<NovaReuniao>; fechar: (id?: string) => void }) {
  const { banco, usuario, alterar } = useDados()
  const eu = usuario!.id, gente = ativos(banco).filter((m) => m.id !== eu)
  const [f, setF] = useState<NovaReuniao>({ tipo: 'um_a_um', pessoas: [], titulo: '', dia: dia(-1), hora: '10:00', duracaoMin: 30, repete: 'quinzenal', clienteId: '', pauta: '', ...inicial })
  const dois = PRIVADAS.includes(f.tipo), cliente = banco.contas.find((c) => c.id === f.clienteId)
  const automatico = dois ? (f.pessoas[0] ? `${f.tipo === 'carreira' ? 'Carreira de' : '1 a 1 com'} ${primeiroNome(banco, f.pessoas[0])}` : '') : f.tipo === 'cliente' ? (cliente ? `Conversa com ${cliente.nome.replace(/ \(exemplo\)$/, '')}` : '') : f.tipo === 'diretoria' ? 'Reunião da diretoria' : ''
  const titulo = f.titulo.trim() || automatico, pronto = !!titulo && !!f.dia && !!f.hora && (!dois || f.pessoas.length === 1) && (f.tipo !== 'cliente' || !!f.clienteId)
  const trocarTipo = (tipo: TipoReuniao) => setF({ ...f, tipo, pessoas: PRIVADAS.includes(tipo) ? f.pessoas.slice(0, 1) : f.pessoas, repete: ({ um_a_um: 'quinzenal', carreira: 'mensal', equipe: 'semanal', diretoria: 'semanal', cliente: '', geral: '' } as const)[tipo], duracaoMin: tipo === 'carreira' ? 45 : tipo === 'diretoria' ? 60 : 30 })
  function salvar() {
    const id = novoId('re'), itens = f.pauta.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, dois ? 3 : 12)
    const r: Reuniao = { id, contaId: EMPRESA, tipo: f.tipo, titulo, quando: `${f.dia}T${f.hora}`, duracaoMin: f.duracaoMin, donoId: eu, pessoas: f.pessoas, situacao: 'marcada', fatos: [], decisoes: [], ...(f.repete ? { repete: f.repete } : {}), ...(f.tipo === 'cliente' ? { clienteId: f.clienteId } : {}), pauta: itens.map((texto) => ({ id: novoId('pt'), texto: texto.slice(0, 200), quem: eu })) }
    if (alterar((b) => ({ ...b, reunioes: [...b.reunioes, r] }), 'Reunião marcada', dois ? 'Conversa a dois' : titulo)) fechar(id)
  }
  return (
    <Gaveta aberta titulo="Marcar reunião" onFechar={() => fechar()} largura={560}>
      <div className="form-coluna">
        <div className="campo">Tipo<div className="chips-escolha">{(Object.keys(TIPO_REUNIAO) as TipoReuniao[]).map((t) => <button key={t} type="button" aria-pressed={f.tipo === t} className={`chip ${f.tipo === t ? 'ligado' : ''}`} onClick={() => trocarTipo(t)}>{TIPO_REUNIAO[t].nome}</button>)}</div><span className="mini">{TIPO_REUNIAO[f.tipo].para}</span></div>
        {f.tipo === 'cliente' && <label className="campo">Cliente<select value={f.clienteId} onChange={(e) => setF({ ...f, clienteId: e.target.value })}><option value="">Escolha…</option>{banco.contas.filter((c) => c.tipo !== 'principal').map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>}
        <div className="campo">{dois ? 'Com quem' : 'Quem participa da equipe'}<div className="chips-escolha">{gente.map((m) => { const on = f.pessoas.includes(m.id); return <button key={m.id} type="button" aria-pressed={on} className={`chip ${on ? 'ligado' : ''}`} onClick={() => setF({ ...f, pessoas: dois ? [m.id] : on ? f.pessoas.filter((x) => x !== m.id) : [...f.pessoas, m.id] })}>{m.nome}</button> })}</div></div>
        <label className="campo">Título<input value={f.titulo} placeholder={automatico || 'Ex.: Planejamento de janeiro'} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
        <div className="form-linha">
          <label className="campo">Dia<input type="date" value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} /></label>
          <label className="campo curto">Hora<input type="time" step={300} value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></label>
          <label className="campo curto">Duração<select value={f.duracaoMin} onChange={(e) => setF({ ...f, duracaoMin: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>
          <label className="campo">Repete<select value={f.repete} onChange={(e) => setF({ ...f, repete: e.target.value as NovaReuniao['repete'] })}><option value="">Não repete</option><option value="semanal">Toda semana</option><option value="quinzenal">A cada 15 dias</option><option value="mensal">Todo mês</option></select></label>
        </div>
        <label className="campo">O que você leva para a pauta, um por linha<textarea rows={3} value={f.pauta} onChange={(e) => setF({ ...f, pauta: e.target.value })} />{dois && <span className="mini">No máximo três assuntos seus. O resto do tempo é da pessoa.</span>}</label>
        <button disabled={!pronto} onClick={salvar}>Marcar</button>
        <p className="mini">O CRM ainda não manda convite para a agenda do Google. Avise quem participa.</p>
      </div>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Combinados
// ---------------------------------------------------------------------
export function LinhaCombinado({ c, curta }: { c: Combinado; curta?: boolean }) {
  const { banco, usuario, alterar } = useDados()
  const [mudando, setMudando] = useState(false)
  const r = banco.reunioes.find((x) => x.id === c.reuniaoId), eu = usuario!.id, posso = c.donoId === eu || c.criadoPorId === eu, tarde = atrasado(c)
  // O texto de um combinado pode ter vindo de uma conversa a dois: na auditoria vai só o tipo de mudança
  const mudar = (m: Partial<Combinado>, acao: string) => alterar((b) => ({ ...b, combinados: b.combinados.map((x) => (x.id === c.id ? { ...x, ...m } : x)) }), acao, r && PRIVADAS.includes(r.tipo) ? 'Combinado de uma conversa a dois' : c.texto)
  const n = c.prazo ? diasAte(c.prazo) ?? 0 : null
  return (
    <li className={`combinado ${c.situacao} ${tarde ? 'tarde' : ''}`}>
      <input type="checkbox" className="check-redondo" checked={c.situacao === 'feito'} disabled={!posso} aria-label={`Feito: ${c.texto}`} onChange={(e) => mudar(e.target.checked ? { situacao: 'feito', feitoEm: new Date().toISOString() } : { situacao: 'aberto', feitoEm: undefined }, e.target.checked ? 'Combinado feito' : 'Combinado reaberto')} />
      <span className="linha-principal">
        <strong>{c.texto}</strong>
        <span className="mini">{!curta && `${primeiroNome(banco, c.donoId)}, `}{c.situacao === 'feito' ? `feito em ${data(c.feitoEm ?? '').slice(0, 5)}` : n === null ? 'sem prazo' : tarde ? `atrasado há ${plural(-n, 'dia', 'dias')}` : n === 0 ? 'para hoje' : n === 1 ? 'para amanhã' : `até ${data(c.prazo!).slice(0, 5)}`}{c.adiado ? `, adiado ${c.adiado === 1 ? 'uma vez' : `${c.adiado} vezes`}` : ''}{r && <>, de <a className="link" href={`#/gestao/reunioes/${r.id}`}>{r.titulo}</a></>}</span>
      </span>
      {c.situacao === 'aberto' && posso && (mudando
        ? <span className="form-linha"><input type="date" aria-label="Novo prazo" defaultValue={c.prazo} min={dia(0)} onChange={(e) => { if (e.target.value && e.target.value !== c.prazo) { mudar({ prazo: e.target.value, adiado: c.prazo ? (c.adiado ?? 0) + 1 : c.adiado }, 'Prazo do combinado mudou'); setMudando(false) } }} />{c.criadoPorId === eu && <button className="texto" onClick={() => mudar({ situacao: 'cancelado' }, 'Combinado cancelado')}>Cancelar</button>}</span>
        : <button className="texto" onClick={() => setMudando(true)}>{c.prazo ? 'Mudar' : 'Dar prazo'}</button>)}
    </li>
  )
}

export function Combinados() {
  const { banco, usuario, alterar } = useDados()
  const acesso = useAcesso(), g = useGestao()
  const eu = usuario!.id, [qual, setQual] = useState<'meus' | 'pedi' | 'todos'>('meus')
  const lideres = ativos(banco).filter((m) => m.id === eu || acesso.nivel('reunioes', 'criar') === 3 || g.saude.pessoas.some((p) => p.m.id === m.id))
  const [f, setF] = useState({ texto: '', donoId: eu, prazo: '' })
  const lista = g.combinados.filter((c) => c.situacao !== 'cancelado' && (qual === 'meus' ? c.donoId === eu : qual === 'pedi' ? c.criadoPorId === eu && c.donoId !== eu : true)), abertos = lista.filter((c) => c.situacao === 'aberto').sort((a, b) => (a.prazo ?? '9').localeCompare(b.prazo ?? '9')), hoje = dia(0)
  const blocos: [string, Combinado[]][] = [['Atrasados', abertos.filter(atrasado)], ['Para hoje', abertos.filter((c) => c.prazo === hoje)], ['Próximos sete dias', abertos.filter((c) => c.prazo && c.prazo > hoje && c.prazo <= dia(-7))], ['Mais para a frente', abertos.filter((c) => !c.prazo || c.prazo > dia(-7))], ['Feitos nos últimos 30 dias', lista.filter((c) => c.situacao === 'feito' && (c.feitoEm ?? '').slice(0, 10) >= dia(30)).sort((a, b) => (b.feitoEm ?? '').localeCompare(a.feitoEm ?? ''))]]
  const criar = () => { const c: Combinado = { id: novoId('cb'), contaId: EMPRESA, texto: f.texto.trim(), donoId: f.donoId, prazo: f.prazo || undefined, situacao: 'aberto', origem: 'pessoa', criadoPorId: eu, criadoEm: new Date().toISOString() }; if (alterar((b) => ({ ...b, combinados: [c, ...b.combinados] }), 'Combinado criado', c.texto)) setF({ ...f, texto: '', prazo: '' }) }
  return (
    <>
      <Cabecalho titulo="Combinados" sub="Quem ficou de fazer o quê, e até quando. A maioria nasce sozinha da ata das reuniões." />
      {acesso.pode('reunioes', 'criar') && (
        <form className="form-linha novo-combinado" onSubmit={(e) => { e.preventDefault(); criar() }}>
          <input value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} placeholder="O que ficou combinado" aria-label="O que ficou combinado" />
          <select value={f.donoId} aria-label="Quem faz" onChange={(e) => setF({ ...f, donoId: e.target.value })}>{lideres.map((m) => <option key={m.id} value={m.id}>{m.id === eu ? 'Eu' : m.nome}</option>)}</select>
          <input type="date" className="curto" aria-label="Prazo" min={dia(0)} value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} />
          <button disabled={!f.texto.trim()}>Anotar</button>
        </form>
      )}
      <div className="barra-filtros"><Segmentado rotulo="Quais" opcoes={[{ valor: 'meus', nome: 'Meus' }, { valor: 'pedi', nome: 'Que eu acompanho' }, { valor: 'todos', nome: 'Todos que eu vejo' }]} valor={qual} onChange={setQual} /></div>
      {blocos.every(([, l]) => l.length === 0) && <Vazio>Nenhum combinado aqui.</Vazio>}
      {blocos.filter(([, l]) => l.length > 0).map(([nome, l]) => <Painel key={nome} titulo={<>{nome} <span className="contagem">{l.length}</span></>}><ul className="lista-combinados">{l.map((c) => <LinhaCombinado key={c.id} c={c} curta={qual === 'meus'} />)}</ul></Painel>)}
    </>
  )
}

export const temAssunto = (r: Reuniao) => daPauta(r).pessoa.length + daPauta(r).lider.length
