// Agenda: a mesma tela para a LN e para a empresa do cliente.
// Horário livre é calculado em lib/agenda.ts. O guarda confere de novo antes de gravar.
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar, type AcessoCampo } from '../lib/acessos'
import { reais } from '../lib/formato'
import { dia } from '../lib/datas'
import { Aviso, Cabecalho, Gaveta, Indicador, Painel, Sensivel, Tag, Vazio } from '../components/ui'
import {
  agoraEm, blocosEmTexto, dataFalada, diaCurto, diaDaSemana, horaCurta, horariosLivres, metricasAgenda, nomeProfissional, nomeServico, ocupa, quandoFalado, quemEspera, SEMANA, somarDias, somarMin, textoEmBlocos, vagasDoDia, type HorarioLivre,
} from '../lib/agenda'
import { nomeConta } from '../lib/operacao'
import { irPara } from './Clientes'
import type { Agenda, Agendamento, EsperaAgenda, StatusAgendamento } from '../types'

const STATUS: Record<StatusAgendamento, [string, 'cinza' | 'azul' | 'verde' | 'vermelho' | 'teal' | 'ambar']> = { reservado: ['Segurado', 'ambar'], marcado: ['Marcado', 'azul'], confirmado: ['Confirmado', 'teal'], atendido: ['Atendido', 'verde'], faltou: ['Faltou', 'vermelho'], cancelado: ['Cancelado', 'cinza'] }

export function AgendasLN({ abrirId, base }: { abrirId?: string; base: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const agendas = acesso.filtrar('agendas', banco.agendas)
  const ag = agendas.find((a) => a.contaId === abrirId) ?? (agendas.length === 1 ? agendas[0] : undefined)
  if (ag) return <AgendaDaConta key={ag.id} ag={ag} titulo={nomeConta(banco, ag.contaId)} voltar={agendas.length > 1 ? () => irPara(base) : undefined} podeMarcar={acesso.pode('agendas', 'editar', ag)} podeConfigurar={acesso.pode('agendas', 'editar', ag)} daLN telefone={acesso.campo('dadosclientes.telefone')} />
  return (
    <>
      <Cabecalho titulo="Agendas dos clientes" sub="Cada cliente tem a própria agenda. O agente só oferece horário que o sistema calculou." />
      <div className="lista-linhas">
        {agendas.map((a) => {
          const agora = agoraEm(a.fuso), hoje = banco.agendamentos.filter((x) => x.contaId === a.contaId && x.inicio.startsWith(agora.slice(0, 10)) && ocupa(x, agora)).length
          return (
            <button key={a.id} className="linha-item" onClick={() => irPara(`${base}/${a.contaId}`)}>
              <span className="linha-principal"><strong>{nomeConta(banco, a.contaId)} {a.foraDoAr && <Tag cor="vermelho">Fora do ar</Tag>}</strong><span className="mini">{a.servicos.map((s) => s.nome).join(', ')}</span></span>
              <span className="mini ultimo">{a.profissionais.length} profissionais<br />{hoje} horários hoje</span><span className="seta" aria-hidden="true">›</span>
            </button>
          )
        })}
        {agendas.length === 0 && <div className="vazio-grande">Nenhum cliente com agenda ainda.</div>}
      </div>
    </>
  )
}

export function AgendaDaConta({ ag, titulo, voltar, podeMarcar, podeConfigurar, telefone, daLN }: { ag: Agenda; titulo?: string; voltar?: () => void; podeMarcar: boolean; podeConfigurar: boolean; telefone: AcessoCampo; daLN?: boolean }) {
  const { banco } = useDados()
  const agora = agoraEm(ag.fuso), hoje = agora.slice(0, 10)
  const lista = banco.agendamentos.filter((a) => a.contaId === ag.contaId)
  // Domingo e feriado abrem no próximo dia em que alguém atende
  const abre = (x: string) => lista.some((a) => a.inicio.startsWith(x) && ocupa(a, agora)) || (!ag.feriados.some((f) => f.data === x) && ag.profissionais.some((p) => p.horarios.some((h) => h.dia === diaDaSemana(x))))
  const [d, setD] = useState(() => { for (let i = 0; i < 14; i++) if (abre(somarDias(hoje, i))) return somarDias(hoje, i); return hoje })
  const [aberto, setAberto] = useState<string | null>(null)
  const [novo, setNovo] = useState<{ profissionalId?: string; inicio?: string; espera?: EsperaAgenda } | null>(null)
  const [config, setConfig] = useState(false)
  const mes = metricasAgenda(lista.filter((a) => a.inicio.slice(0, 10) >= dia(30) && a.inicio.slice(0, 10) <= hoje))
  const esperas = banco.esperas.filter((e) => e.contaId === ag.contaId && e.situacao === 'esperando')
  const x = lista.find((a) => a.id === aberto)
  const feriado = ag.feriados.find((f) => f.data === d)
  const terminou = mes.atendidos + mes.faltas
  return (
    <>
      {voltar && <button className="voltar" onClick={voltar}>‹ Agendas</button>}
      <Cabecalho titulo={titulo ?? 'Agenda'} sub={`${ag.unidades.map((u) => u.nome).join(', ')} · ${ag.politica}`} acoes={<>{podeConfigurar && <button className="secundario" onClick={() => setConfig(true)}>Configurar</button>}{podeMarcar && <button onClick={() => setNovo({})}>Marcar horário</button>}</>} />
      {ag.foraDoAr && <Aviso tom="alerta">A agenda está fora do ar. O agente não promete horário: anota o pedido e chama uma pessoa.</Aviso>}
      <div className="grade-indicadores">
        <Indicador rotulo="Marcados (30 dias)" valor={String(mes.marcados)} detalhe={`${mes.peloAgente} pelo agente`} />
        <Indicador rotulo="Faltas" valor={terminou ? `${Math.round((mes.faltas / terminou) * 100)}%` : '—'} detalhe={`${mes.faltas} de ${terminou}`} />
        <Indicador rotulo="Remarcados" valor={String(mes.remarcados)} />
        <Indicador rotulo="Vagas recuperadas" valor={String(mes.recuperadas)} detalhe="cancelou e alguém entrou no lugar" tom={mes.recuperadas ? 'bom' : undefined} />
      </div>
      <div className="barra-filtros">
        <button className="secundario" aria-label="Dia anterior" onClick={() => setD(somarDias(d, -1))}>‹</button>
        <input type="date" value={d} aria-label="Dia" onChange={(e) => e.target.value && setD(e.target.value)} />
        <button className="secundario" aria-label="Próximo dia" onClick={() => setD(somarDias(d, 1))}>›</button>
        {d !== hoje && <button className="texto" onClick={() => setD(hoje)}>Hoje</button>}
        <strong className="dia-agenda">{dataFalada(d)}</strong>{feriado && <Tag cor="ambar">Feriado: {feriado.nome}</Tag>}
      </div>
      <div className="agenda-dia">
        {ag.profissionais.map((p) => {
          const marcados = lista.filter((a) => a.profissionalId === p.id && a.inicio.startsWith(d) && (ocupa(a, agora) || a.status === 'cancelado'))
          const itens = [...marcados.map((a) => ({ a, inicio: a.inicio })), ...vagasDoDia(ag, lista, p.id, d, agora).map((v) => ({ v, inicio: v.inicio }))].sort((m, n) => m.inicio.localeCompare(n.inicio))
          return (
            <section key={p.id} className="agenda-coluna">
              <h2>{p.nome}</h2>
              {itens.length === 0 && <span className="mini vazio-coluna">{feriado ? 'Feriado' : 'Não atende neste dia'}</span>}
              {itens.map((i) => 'a' in i ? (
                <button key={i.a.id} className={`horario ${i.a.status}`} onClick={() => setAberto(i.a.id)}>
                  <span className="hora">{horaCurta(i.a.inicio)}</span><span className="linha-principal"><strong>{i.a.pessoa}</strong><span className="mini">{nomeServico(ag, i.a.servicoId)}{i.a.origem === 'agente' && ', pelo agente'}</span></span><Tag cor={STATUS[i.a.status][1]}>{STATUS[i.a.status][0]}</Tag>
                </button>
              ) : podeMarcar
                ? <button key={i.v.inicio} className="horario livre" onClick={() => setNovo({ profissionalId: p.id, inicio: i.v.inicio })}><span className="hora">{horaCurta(i.v.inicio)}</span><span>livre até {horaCurta(i.v.fim)}</span></button>
                : <div key={i.v.inicio} className="horario livre"><span className="hora">{horaCurta(i.v.inicio)}</span><span>livre até {horaCurta(i.v.fim)}</span></div>)}
            </section>
          )
        })}
      </div>
      <ListaEspera ag={ag} esperas={esperas} pode={podeMarcar} telefone={telefone} marcar={(espera) => setNovo({ espera, profissionalId: espera.profissionalId })} />
      {x && <DetalheHorario key={x.id} ag={ag} a={x} pode={podeMarcar} telefone={telefone} fechar={() => setAberto(null)} />}
      {novo && <MarcarHorario ag={ag} inicial={novo} dia={d} fechar={(quando) => { setNovo(null); if (quando) setD(quando) }} />}
      {config && <ConfigurarAgenda ag={ag} daLN={!!daLN} fechar={() => setConfig(false)} />}
    </>
  )
}

function ListaEspera({ ag, esperas, pode, telefone, marcar }: { ag: Agenda; esperas: EsperaAgenda[]; pode: boolean; telefone: AcessoCampo; marcar: (e: EsperaAgenda) => void }) {
  const { alterar } = useDados()
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState({ pessoa: '', telefone: '', servicoId: ag.servicos[0]?.id ?? '', periodo: 'qualquer' as EsperaAgenda['periodo'] })
  const criar = () => alterar((b) => ({ ...b, esperas: [...b.esperas, { id: novoId('es'), contaId: ag.contaId, ...f, pessoa: f.pessoa.trim(), situacao: 'esperando', criadoEm: new Date().toISOString() }] }), 'Entrou na lista de espera', f.pessoa, ag.contaId) && (setNovo(false), setF({ ...f, pessoa: '', telefone: '' }))
  return (
    <Painel titulo={<>Lista de espera <span className="contagem">{esperas.length}</span></>} acoes={pode && !novo && <button className="secundario pequeno" onClick={() => setNovo(true)}>Adicionar</button>}>
      {novo && (
        <div className="form-linha espaco">
          <input autoFocus placeholder="Nome" aria-label="Nome" value={f.pessoa} onChange={(e) => setF({ ...f, pessoa: e.target.value })} /><input placeholder="Telefone" aria-label="Telefone" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} />
          <select aria-label="Serviço" value={f.servicoId} onChange={(e) => setF({ ...f, servicoId: e.target.value })}>{ag.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
          <select aria-label="Período" value={f.periodo} onChange={(e) => setF({ ...f, periodo: e.target.value as EsperaAgenda['periodo'] })}><option value="qualquer">Qualquer período</option><option value="manha">Manhã</option><option value="tarde">Tarde</option></select>
          <button disabled={!f.pessoa.trim()} onClick={criar}>Adicionar</button><button className="texto" onClick={() => setNovo(false)}>Cancelar</button>
        </div>
      )}
      {esperas.length === 0 ? <Vazio>Ninguém esperando vaga.</Vazio> : (
        <ul className="lista-pessoas">
          {esperas.map((e) => (
            <li key={e.id}>
              <span className="linha-principal"><strong>{e.pessoa}</strong><span className="mini">{nomeServico(ag, e.servicoId)}{e.profissionalId ? ` com ${nomeProfissional(ag, e.profissionalId)}` : ''}, {e.periodo === 'manha' ? 'de manhã' : e.periodo === 'tarde' ? 'à tarde' : 'qualquer período'} · <Sensivel acesso={telefone} mascara={mascarar(e.telefone.replace(/\D/g, ''))}>{e.telefone}</Sensivel></span></span>
              {pode && <span className="acoes-linha"><button className="secundario" onClick={() => marcar(e)}>Marcar</button><button className="texto" onClick={() => alterar((b) => ({ ...b, esperas: b.esperas.map((y) => (y.id === e.id ? { ...y, situacao: 'desistiu' } : y)) }), 'Saiu da lista de espera', e.pessoa, ag.contaId)}>Desistiu</button></span>}
            </li>
          ))}
        </ul>
      )}
    </Painel>
  )
}

function DetalheHorario({ ag, a, pode, telefone, fechar }: { ag: Agenda; a: Agendamento; pode: boolean; telefone: AcessoCampo; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const [remarcar, setRemarcar] = useState(false)
  const agora = agoraEm(ag.fuso)
  const passou = a.inicio < agora, ativo = ['marcado', 'confirmado'].includes(a.status)
  const mudar = (m: Partial<Agendamento>, acao: string) => alterar((b) => ({ ...b, agendamentos: b.agendamentos.map((x) => (x.id === a.id ? { ...x, ...m } : x)) }), acao, `${a.pessoa}: ${nomeServico(ag, a.servicoId)}, ${diaCurto(a.inicio)} ${horaCurta(a.inicio)}`, ag.contaId)
  const espera = a.status === 'cancelado' && !passou ? quemEspera(ag, banco.esperas, a) : undefined
  function encaixar(e: EsperaAgenda) {
    const sv = ag.servicos.find((s) => s.id === e.servicoId)!
    const novo: Agendamento = { id: novoId('hr'), contaId: ag.contaId, servicoId: sv.id, profissionalId: a.profissionalId, pessoa: e.pessoa, telefone: e.telefone, inicio: a.inicio, fim: somarMin(a.inicio, sv.duracaoMin), status: 'marcado', origem: 'pessoa', criadoEm: agora, remarcacoes: 0, daEspera: true }
    if (alterar((b) => ({ ...b, agendamentos: [...b.agendamentos, novo], esperas: b.esperas.map((y) => (y.id === e.id ? { ...y, situacao: 'encaixado' } : y)) }), 'Vaga recuperada com a lista de espera', `${e.pessoa}: ${quandoFalado(novo.inicio)}`, ag.contaId)) fechar()
  }
  return (
    <Gaveta aberta titulo={a.pessoa} sub={`${nomeServico(ag, a.servicoId)}, com ${nomeProfissional(ag, a.profissionalId)}`} onFechar={fechar}>
      <dl className="ficha-dados compacta">
        <dt>Quando</dt><dd>{quandoFalado(a.inicio)}</dd>
        <dt>Situação</dt><dd><Tag cor={STATUS[a.status][1]}>{STATUS[a.status][0]}</Tag></dd>
        <dt>Telefone</dt><dd><Sensivel acesso={telefone} mascara={mascarar(a.telefone.replace(/\D/g, ''))}>{a.telefone || '—'}</Sensivel></dd>
        <dt>Quem marcou</dt><dd>{a.origem === 'agente' ? 'O agente' : 'A equipe'}{a.daEspera && ', pela lista de espera'}</dd>
        {a.remarcacoes > 0 && <><dt>Remarcado</dt><dd>{a.remarcacoes} {a.remarcacoes === 1 ? 'vez' : 'vezes'}</dd></>}
        <dt>Lembrete</dt><dd>{a.lembreteEm ? `Enviado em ${diaCurto(a.lembreteEm)}` : ativo ? `Vai ${ag.lembreteHoras} horas antes, com confirmar, remarcar e cancelar` : '—'}</dd>
      </dl>
      {pode && ativo && !remarcar && (
        <div className="form-linha">
          {passou ? <><button onClick={() => mudar({ status: 'atendido' }, 'Marcou como atendido')}>Foi atendido</button><button className="secundario" onClick={() => mudar({ status: 'faltou' }, 'Marcou falta')}>Faltou</button></> : (
            <>{a.status === 'marcado' && <button onClick={() => mudar({ status: 'confirmado' }, 'Presença confirmada')}>Confirmar presença</button>}<button className="secundario" onClick={() => setRemarcar(true)}>Remarcar</button><button className="perigo" onClick={() => mudar({ status: 'cancelado' }, 'Horário cancelado')}>Cancelar horário</button></>
          )}
        </div>
      )}
      {remarcar && <EscolherHorario ag={ag} servicoId={a.servicoId} profissionalId={a.profissionalId} de={agora.slice(0, 10)} ignorar={a.id} escolher={(h) => mudar({ inicio: h.inicio, fim: h.fim, profissionalId: h.profissionalId, status: 'marcado', remarcacoes: a.remarcacoes + 1, lembreteEm: undefined }, 'Horário remarcado') && setRemarcar(false)} />}
      {espera && pode && <div className="conselho atencao largo"><strong>Esta vaga pode ser de {espera.pessoa}</strong><p>Espera {nomeServico(ag, espera.servicoId).toLowerCase()} e é quem está há mais tempo na lista.</p><button className="pequeno" onClick={() => encaixar(espera)}>Encaixar na vaga</button></div>}
    </Gaveta>
  )
}

// Só aparecem horários que o sistema calculou como livres
function EscolherHorario({ ag, servicoId, profissionalId, de, ignorar, escolher, sugerido }: { ag: Agenda; servicoId: string; profissionalId?: string; de: string; ignorar?: string; escolher: (h: HorarioLivre) => void; sugerido?: string }) {
  const { banco } = useDados()
  const [d, setD] = useState(de)
  const [quem, setQuem] = useState(profissionalId ?? '')
  const agora = agoraEm(ag.fuso)
  // A equipe pode marcar em cima da hora: a antecedência mínima vale só para o agente
  const livres = horariosLivres({ ...ag, antecedenciaHoras: 0, foraDoAr: false }, banco.agendamentos, { servicoId, profissionalId: quem || undefined, de: d, ate: d, ignorar }, agora)
  const proximo = livres.length ? undefined : horariosLivres({ ...ag, antecedenciaHoras: 0, foraDoAr: false }, banco.agendamentos, { servicoId, profissionalId: quem || undefined, de: d, ignorar }, agora, 1)[0]
  const podem = ag.profissionais.filter((p) => p.servicos.includes(servicoId))
  return (
    <div className="form-coluna espaco-topo">
      <div className="form-linha">
        <label className="campo">Dia<input type="date" value={d} min={agora.slice(0, 10)} onChange={(e) => e.target.value && setD(e.target.value)} /></label>
        <label className="campo">Com quem<select value={podem.some((p) => p.id === quem) ? quem : ''} onChange={(e) => setQuem(e.target.value)}><option value="">Qualquer um</option>{podem.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      </div>
      {livres.length > 0 ? <div className="chips-escolha">{livres.map((h) => <button key={h.inicio + h.profissionalId} type="button" className={`chip ${sugerido === h.inicio ? 'ativo' : ''}`} onClick={() => escolher(h)}>{horaCurta(h.inicio)}{!quem && podem.length > 1 && ` · ${nomeProfissional(ag, h.profissionalId)}`}</button>)}</div>
        : <p className="mini">Sem horário livre neste dia.{proximo && <> <button className="link" onClick={() => setD(proximo.inicio.slice(0, 10))}>O próximo é {diaCurto(proximo.inicio)}, {horaCurta(proximo.inicio)}</button></>}</p>}
    </div>
  )
}

function MarcarHorario({ ag, inicial, dia: d, fechar }: { ag: Agenda; inicial: { profissionalId?: string; inicio?: string; espera?: EsperaAgenda }; dia: string; fechar: (dia?: string) => void }) {
  const { alterar } = useDados()
  const agora = agoraEm(ag.fuso)
  const faz = (id: string) => !inicial.profissionalId || !!ag.profissionais.find((p) => p.id === inicial.profissionalId)?.servicos.includes(id)
  const [f, setF] = useState({ pessoa: inicial.espera?.pessoa ?? '', telefone: inicial.espera?.telefone ?? '', servicoId: inicial.espera?.servicoId ?? ag.servicos.find((s) => faz(s.id))?.id ?? '' })
  const [h, setH] = useState<HorarioLivre | null>(null)
  function marcar() {
    if (!h) return
    const novo: Agendamento = { id: novoId('hr'), contaId: ag.contaId, servicoId: f.servicoId, profissionalId: h.profissionalId, pessoa: f.pessoa.trim(), telefone: f.telefone.trim(), inicio: h.inicio, fim: h.fim, status: 'marcado', origem: 'pessoa', criadoEm: agora, remarcacoes: 0, daEspera: inicial.espera ? true : undefined }
    if (alterar((b) => ({ ...b, agendamentos: [...b.agendamentos, novo], esperas: inicial.espera ? b.esperas.map((e) => (e.id === inicial.espera!.id ? { ...e, situacao: 'encaixado' } : e)) : b.esperas }), 'Horário marcado', `${novo.pessoa}: ${nomeServico(ag, novo.servicoId)}, ${quandoFalado(novo.inicio)}`, ag.contaId)) fechar(h.inicio.slice(0, 10))
  }
  return (
    <Gaveta aberta titulo="Marcar horário" onFechar={() => fechar()}>
      <div className="form-coluna">
        <label className="campo">Nome<input autoFocus value={f.pessoa} onChange={(e) => setF({ ...f, pessoa: e.target.value })} /></label>
        <label className="campo">Telefone<input value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} /></label>
        <label className="campo">Serviço<select value={f.servicoId} onChange={(e) => { setF({ ...f, servicoId: e.target.value }); setH(null) }}>{ag.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome} ({s.duracaoMin} min{s.preco ? `, ${reais(s.preco)}` : ''})</option>)}</select></label>
        <EscolherHorario key={f.servicoId} ag={ag} servicoId={f.servicoId} profissionalId={inicial.profissionalId} de={d < agora.slice(0, 10) ? agora.slice(0, 10) : d} escolher={setH} sugerido={h?.inicio ?? inicial.inicio} />
        {h && <Aviso tom="ok">{nomeServico(ag, f.servicoId)}, {quandoFalado(h.inicio)}, com {nomeProfissional(ag, h.profissionalId)}.</Aviso>}
        <button disabled={!h || !f.pessoa.trim()} onClick={marcar}>Marcar</button>
      </div>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
const REGRAS: { campo: 'passoMin' | 'folgaMin' | 'antecedenciaHoras' | 'ateDias' | 'seguraMin' | 'cancelarHoras' | 'lembreteHoras'; nome: string }[] = [
  { campo: 'passoMin', nome: 'Oferece horário a cada (min)' }, { campo: 'folgaMin', nome: 'Folga entre atendimentos (min)' }, { campo: 'antecedenciaHoras', nome: 'Antecedência mínima (horas)' }, { campo: 'ateDias', nome: 'Marca até quantos dias à frente' },
  { campo: 'seguraMin', nome: 'Segura o horário por (min)' }, { campo: 'cancelarHoras', nome: 'Cancela sozinho até (horas antes)' }, { campo: 'lembreteHoras', nome: 'Lembrete (horas antes)' },
]

function ConfigurarAgenda({ ag, daLN, fechar }: { ag: Agenda; daLN: boolean; fechar: () => void }) {
  const { alterar } = useDados()
  const [f, setF] = useState<Agenda>(ag)
  const [horas, setHoras] = useState<Record<string, string>>(Object.fromEntries(ag.profissionais.flatMap((p) => SEMANA.map((_, d) => [`${p.id}-${d}`, blocosEmTexto(p.horarios.filter((h) => h.dia === d))]))))
  const [feriado, setFeriado] = useState({ data: '', nome: '' })
  const ruins = Object.entries(horas).filter(([, t]) => textoEmBlocos(t) === null).map(([k]) => k)
  const servico = (id: string, m: Partial<Agenda['servicos'][number]>) => setF({ ...f, servicos: f.servicos.map((s) => (s.id === id ? { ...s, ...m } : s)) })
  const prof = (id: string, m: Partial<Agenda['profissionais'][number]>) => setF({ ...f, profissionais: f.profissionais.map((p) => (p.id === id ? { ...p, ...m } : p)) })
  const salvar = () => {
    const pronto: Agenda = { ...f, profissionais: f.profissionais.map((p) => ({ ...p, horarios: SEMANA.flatMap((_, d) => (textoEmBlocos(horas[`${p.id}-${d}`] ?? '') ?? []).map((h) => ({ dia: d, ...h }))) })) }
    if (alterar((b) => ({ ...b, agendas: b.agendas.map((a) => (a.id === ag.id ? pronto : a)) }), 'Agenda configurada', ag.profissionais.map((p) => p.nome).join(', '), ag.contaId)) fechar()
  }
  return (
    <Gaveta aberta titulo="Configurar agenda" sub="O agente usa estas regras. Ele não tem como passar por cima delas." onFechar={fechar} largura={720}>
      <h3>Serviços</h3>
      {f.servicos.map((s) => <div key={s.id} className="form-linha espaco"><input value={s.nome} aria-label="Serviço" onChange={(e) => servico(s.id, { nome: e.target.value })} /><label className="campo curto">Minutos<input type="number" min={5} step={5} value={s.duracaoMin} onChange={(e) => servico(s.id, { duracaoMin: Math.max(5, Number(e.target.value)) })} /></label><label className="campo curto">Preço (R$)<input type="number" min={0} value={s.preco ?? 0} onChange={(e) => servico(s.id, { preco: Number(e.target.value) })} /></label></div>)}
      <button className="secundario pequeno" onClick={() => setF({ ...f, servicos: [...f.servicos, { id: novoId('sv'), nome: 'Serviço novo', duracaoMin: 30 }] })}>+ Serviço</button>
      <h3>Profissionais e horários</h3>
      <p className="mini">Escreva assim: 08:00-12:00, 14:00-18:00. Deixe vazio nos dias em que não atende.</p>
      {f.profissionais.map((p) => (
        <details key={p.id} className="profissional">
          <summary>{p.nome}</summary>
          <div className="form-coluna">
            <input value={p.nome} aria-label="Nome do profissional" onChange={(e) => prof(p.id, { nome: e.target.value })} />
            <div className="chips-escolha">{f.servicos.map((s) => <button key={s.id} type="button" className={`chip ${p.servicos.includes(s.id) ? 'ativo' : ''}`} onClick={() => prof(p.id, { servicos: p.servicos.includes(s.id) ? p.servicos.filter((x) => x !== s.id) : [...p.servicos, s.id] })}>{s.nome}</button>)}</div>
            <div className="semana">{[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d} className="campo">{SEMANA[d]}<input className={ruins.includes(`${p.id}-${d}`) ? 'invalido' : ''} value={horas[`${p.id}-${d}`] ?? ''} onChange={(e) => setHoras({ ...horas, [`${p.id}-${d}`]: e.target.value })} /></label>)}</div>
          </div>
        </details>
      ))}
      <button className="secundario pequeno" onClick={() => setF({ ...f, profissionais: [...f.profissionais, { id: novoId('pf'), nome: 'Profissional novo', unidadeId: f.unidades[0]?.id ?? '', servicos: [], horarios: [] }] })}>+ Profissional</button>
      <h3>Regras</h3>
      <div className="grade-regras">{REGRAS.map((r) => <label key={r.campo} className="campo">{r.nome}<input type="number" min={r.campo === 'passoMin' ? 5 : 0} value={f[r.campo]} onChange={(e) => setF({ ...f, [r.campo]: Math.max(r.campo === 'passoMin' ? 5 : 0, Number(e.target.value)) })} /></label>)}</div>
      <label className="campo">Política de cancelamento, que o agente repete ao marcar<input value={f.politica} onChange={(e) => setF({ ...f, politica: e.target.value })} /></label>
      {daLN && <label className="check espaco-topo"><input type="checkbox" checked={!!f.foraDoAr} onChange={(e) => setF({ ...f, foraDoAr: e.target.checked })} />Agenda fora do ar (o agente anota o pedido e chama uma pessoa)</label>}
      <h3>Feriados e folgas</h3>
      <ul className="lista-feriados">{f.feriados.filter((x) => x.data >= dia(0)).slice(0, 12).map((x) => <li key={x.data}>{diaCurto(x.data)}: {x.nome} <button className="texto" onClick={() => setF({ ...f, feriados: f.feriados.filter((y) => y !== x) })}>Tirar</button></li>)}</ul>
      <div className="form-linha espaco"><input type="date" aria-label="Data" value={feriado.data} onChange={(e) => setFeriado({ ...feriado, data: e.target.value })} /><input placeholder="Motivo" aria-label="Motivo" value={feriado.nome} onChange={(e) => setFeriado({ ...feriado, nome: e.target.value })} /><button className="secundario" disabled={!feriado.data || !feriado.nome.trim()} onClick={() => { setF({ ...f, feriados: [...f.feriados.filter((y) => y.data !== feriado.data), { data: feriado.data, nome: feriado.nome.trim() }].sort((a, b) => a.data.localeCompare(b.data)) }); setFeriado({ data: '', nome: '' }) }}>Adicionar</button></div>
      <div className="barra-salvar"><button onClick={salvar} disabled={ruins.length > 0 || f.servicos.some((s) => !s.nome.trim())}>Salvar agenda</button><span className={`mini ${ruins.length ? 'neg' : ''}`}>{ruins.length ? 'Há horário escrito errado.' : 'Horários já marcados não mudam.'}</span></div>
    </Gaveta>
  )
}
