import { useEffect, useMemo, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar } from '../lib/acessos'
import { data, dataHora, mesAno, numero, somaConsumo, NOME_STATUS_CHAMADO, FLUXO_CHAMADO, aoAssumir, fluxoDe, NOME_PRIORIDADE, COR_EQUIPE_HEX } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, planoPorId, dia } from '../data/seed'
import { AREAS_OCORRENCIA, categoriasInternas, EVENTO_CHAMADO } from '../lib/areas'
import { irPara } from './Clientes'
import type { Artigo, Banco, Chamado, Configuracoes, StatusChamado } from '../types'

// ---------------------------------------------------------------------
// Prazos (SLA)
// ---------------------------------------------------------------------
const HORA = 3600 * 1000
const inicio = (c: Chamado) => new Date(c.criadoEm.length === 10 ? c.criadoEm + 'T09:00:00' : c.criadoEm).getTime()
const aberto = (c: Chamado) => !['entregue', 'recusado'].includes(c.status)

export type SituacaoSla = 'ok' | 'risco' | 'estourado' | 'cumprido' | 'perdido'

export function sla(c: Chamado, cfg: Configuracoes, agora = Date.now()) {
  const regra = cfg.sla[c.prioridade]
  const limResp = inicio(c) + regra.resposta * HORA
  // Projeto sob medida segue o prazo combinado na proposta, não o prazo de suporte
  const limSol = c.tipo === 'sob_medida' && c.prazo ? new Date(c.prazo + 'T18:00:00').getTime() : inicio(c) + regra.solucao * HORA
  const resp = c.primeiraRespostaEm ? new Date(c.primeiraRespostaEm.length === 10 ? c.primeiraRespostaEm + 'T10:00:00' : c.primeiraRespostaEm).getTime() : null
  const sol = c.resolvidoEm ? new Date(c.resolvidoEm.length === 10 ? c.resolvidoEm + 'T17:00:00' : c.resolvidoEm).getTime() : null
  const situacao = (limite: number, feito: number | null, total: number): SituacaoSla => {
    if (feito !== null) return feito <= limite ? 'cumprido' : 'perdido'
    if (agora > limite) return 'estourado'
    return limite - agora < total * HORA * 0.25 ? 'risco' : 'ok'
  }
  return {
    resposta: situacao(limResp, resp, regra.resposta),
    solucao: c.status === 'recusado' ? ('cumprido' as SituacaoSla) : situacao(limSol, sol, Math.max(1, (limSol - inicio(c)) / HORA)),
    limResp,
    limSol,
  }
}

const NOME_SLA: Record<SituacaoSla, string> = { ok: 'No prazo', risco: 'Em risco', estourado: 'Estourado', cumprido: 'Cumprido', perdido: 'Fora do prazo' }
const COR_SLA: Record<SituacaoSla, 'verde' | 'ambar' | 'vermelho' | 'cinza'> = { ok: 'verde', risco: 'ambar', estourado: 'vermelho', cumprido: 'verde', perdido: 'vermelho' }

export function TagSla({ s, rotulo }: { s: SituacaoSla; rotulo?: string }) {
  return <Tag cor={COR_SLA[s]}>{rotulo ? `${rotulo}: ` : ''}{NOME_SLA[s]}</Tag>
}

function restante(limite: number) {
  const ms = limite - Date.now()
  const h = Math.round(Math.abs(ms) / HORA)
  const txt = h >= 48 ? `${Math.round(h / 24)} dias` : `${h} h`
  return ms >= 0 ? `faltam ${txt}` : `passou ${txt}`
}

const CATEGORIAS_EXTERNAS = ['Acesso ao portal', 'Agente com erro', 'Cobrança', 'Dúvida', 'Novo agente', 'Integração', 'Outro']
const NOME_CANAL = { portal: 'Portal', whatsapp: 'WhatsApp', email: 'E-mail', telefone: 'Telefone', interno: 'Interno' } as const

function nomeSolicitante(b: Banco, c: Chamado) {
  return b.membros.find((m) => m.id === c.solicitanteId)?.nome ?? '—'
}

function filas(b: Banco) {
  return b.equipes.filter((e) => b.chamados.some((c) => c.equipeId === e.id) || ['eq-atendimento', 'eq-n2', 'eq-central'].includes(e.id))
}

// ---------------------------------------------------------------------
// Painel do atendimento
// ---------------------------------------------------------------------
export function PainelAtendimento() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const [origem, setOrigem] = useState<'todos' | 'externo' | 'interno'>('todos')
  const todos = acesso.filtrar('chamados', banco.chamados).filter((c) => origem === 'todos' || c.origem === origem)
  const abertos = todos.filter(aberto)
  const estourados = abertos.filter((c) => { const s = sla(c, banco.config); return s.resposta === 'estourado' || s.solucao === 'estourado' })
  const risco = abertos.filter((c) => { const s = sla(c, banco.config); return s.resposta === 'risco' || s.solucao === 'risco' })
  const semDono = abertos.filter((c) => !c.responsavelId)
  const meus = abertos.filter((c) => c.responsavelId === usuario?.id)
  const avaliados = todos.filter((c) => c.avaliacao)
  const csat = avaliados.length ? avaliados.reduce((s, c) => s + (c.avaliacao ?? 0), 0) / avaliados.length : null
  const resolvidos = todos.filter((c) => c.status === 'entregue')
  const noPrazo = resolvidos.filter((c) => sla(c, banco.config).solucao === 'cumprido').length
  const esperando = origem !== 'interno' && acesso.pode('membrosclientes', 'ler') ? banco.membros.filter((m) => m.tipo === 'cliente' && m.status === 'pendente') : []
  const noLimite = origem !== 'interno' && acesso.pode('agentes', 'ler') ? banco.agentes.filter((a) => { const f = planoPorId(a.planoId)?.respostas_incluidas ?? 0; return f > 0 && somaConsumo(banco.consumo.filter((c) => c.agenteId === a.id)).respostas / f > 0.85 }) : []
  const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno' : banco.contas.find((c) => c.id === id)?.nome ?? id)

  const itens = [
    ...estourados.map((c) => ({ k: c.id, t: `Prazo estourado: ${c.titulo}`, d: `${nomeConta(c.contaId)} · ${NOME_PRIORIDADE[c.prioridade]}`, tom: 'vermelho', ir: 'atendimento/fila' })),
    ...risco.map((c) => ({ k: c.id, t: `Prazo em risco: ${c.titulo}`, d: nomeConta(c.contaId), tom: 'ambar', ir: 'atendimento/fila' })),
    ...semDono.filter((c) => !estourados.includes(c) && !risco.includes(c)).map((c) => ({ k: c.id, t: `Sem responsável: ${c.titulo}`, d: nomeConta(c.contaId), tom: 'ambar', ir: 'atendimento/fila' })),
    ...esperando.map((m) => ({ k: m.id, t: `${m.nome} quer entrar no portal`, d: nomeConta(m.contaId), tom: 'azul', ir: 'atendimento/usuarios' })),
    ...noLimite.map((a) => ({ k: a.id, t: `Agente perto do limite da franquia: ${a.nome}`, d: `${nomeConta(a.contaId)} · avisar sobre excedente`, tom: 'ambar', ir: `atendimento/clientes/${a.contaId}` })),
  ]

  return (
    <>
      <Cabecalho titulo="Atendimento de hoje" sub="O que precisa de atenção agora" acoes={<Segmentado rotulo="Origem" opcoes={[{ valor: 'todos', nome: 'Tudo' }, { valor: 'externo', nome: 'Clientes' }, { valor: 'interno', nome: 'Ocorrências internas' }]} valor={origem} onChange={setOrigem} />} />
      <div className="grade-indicadores">
        <Indicador rotulo="Abertos" valor={String(abertos.length)} detalhe={`${meus.length} com você`} />
        <Indicador rotulo="Prazo estourado" valor={String(estourados.length)} tom={estourados.length ? 'ruim' : 'bom'} detalhe={`${risco.length} em risco`} />
        <Indicador rotulo="Sem responsável" valor={String(semDono.length)} tom={semDono.length ? 'ruim' : undefined} />
        <Indicador rotulo="Resolvidos no prazo" valor={resolvidos.length ? `${Math.round((noPrazo / resolvidos.length) * 100)}%` : '—'} detalhe={`${resolvidos.length} resolvidos`} />
        <Indicador rotulo="Satisfação" valor={csat ? `${csat.toFixed(1)} / 5` : '—'} detalhe={`${avaliados.length} avaliações`} tom={csat && csat >= 4 ? 'bom' : undefined} />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel titulo="Para resolver">
          {itens.length === 0 ? <Vazio>Tudo em dia.</Vazio> : (
            <div className="lista-acoes">
              {itens.map((i) => (
                <button key={i.k + i.t} className="linha-acao" onClick={() => irPara(i.ir)}>
                  <span className={`marca-tom ${i.tom}`} aria-hidden="true" />
                  <span className="linha-principal"><strong>{i.t}</strong><span className="mini">{i.d}</span></span>
                  <span className="seta" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          )}
        </Painel>
        <Painel titulo="Filas">
          <ul className="lista-filas">
            {filas(banco).filter((e) => todos.some((c) => c.equipeId === e.id) || acesso.admin).map((e) => {
              const daFila = abertos.filter((c) => c.equipeId === e.id)
              return (
                <li key={e.id}>
                  <span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[e.cor] }} />
                  <span className="linha-principal"><strong>{e.nome}</strong><span className="mini">{daFila.filter((c) => !c.responsavelId).length} sem responsável</span></span>
                  <strong className="numero-fila">{daFila.length}</strong>
                </li>
              )
            })}
          </ul>
          <p className="mini">Você vê as filas das suas equipes. N1 atende clientes, N2 recebe o que o N1 escala, e a Central interna atende a equipe da LN.</p>
        </Painel>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
// Fila de chamados
// ---------------------------------------------------------------------
export function FilaChamados({ abrirId }: { abrirId?: string } = {}) {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const visiveis = acesso.filtrar('chamados', banco.chamados)
  const [origem, setOrigem] = useState<'todos' | 'externo' | 'interno'>('todos')
  const [fila, setFila] = useState('')
  const [quem, setQuem] = useState<'todos' | 'meus' | 'sem'>('todos')
  const [modo, setModo] = useState<'quadro' | 'lista'>('lista')
  const [busca, setBusca] = useState('')
  const [abertoId, setAbertoId] = useState<string | null>(abrirId ?? null)
  const [novo, setNovo] = useState(false)
  const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno · LN' : banco.contas.find((c) => c.id === id)?.nome ?? id)

  const lista = visiveis
    .filter((c) => origem === 'todos' || c.origem === origem)
    .filter((c) => !fila || c.equipeId === fila)
    .filter((c) => quem === 'todos' || (quem === 'meus' ? c.responsavelId === usuario?.id : !c.responsavelId))
    .filter((c) => (c.titulo + c.descricao + nomeConta(c.contaId) + c.categoria).toLowerCase().includes(busca.toLowerCase()))
  const filasVisiveis = filas(banco).filter((e) => visiveis.some((c) => c.equipeId === e.id))
  const ordenada = [...lista].sort((a, b) => Number(aberto(b)) - Number(aberto(a)) || ({ alta: 0, media: 1, baixa: 2 }[a.prioridade] - { alta: 0, media: 1, baixa: 2 }[b.prioridade]))
  const chamado = banco.chamados.find((c) => c.id === abertoId)

  return (
    <>
      <Cabecalho titulo="Fila de chamados" sub={`Você vê ${['nada', 'só os seus', 'as filas das suas equipes', 'todas as filas'][acesso.nivel('chamados', 'ler')]}`} acoes={acesso.pode('chamados', 'criar') && <button onClick={() => setNovo(true)}>Novo chamado</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar chamado, cliente ou categoria" />
        <Segmentado rotulo="Origem" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'externo', nome: 'Clientes' }, { valor: 'interno', nome: 'Ocorrências internas' }]} valor={origem} onChange={setOrigem} />
        <select value={fila} onChange={(e) => setFila(e.target.value)} aria-label="Fila">
          <option value="">Todas as filas</option>
          {filasVisiveis.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <Segmentado rotulo="Responsável" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'meus', nome: 'Comigo' }, { valor: 'sem', nome: 'Sem dono' }]} valor={quem} onChange={setQuem} />
        <Segmentado rotulo="Visualização" opcoes={[{ valor: 'lista', nome: 'Lista' }, { valor: 'quadro', nome: 'Quadro' }]} valor={modo} onChange={setModo} />
      </div>

      {modo === 'lista' ? (
        <Painel className="sem-padding">
          {ordenada.length === 0 ? <div className="vazio-grande">Nenhum chamado com esses filtros.</div> : (
            <table className="tabela-chamados">
              <thead><tr><th>Chamado</th><th>Cliente / solicitante</th><th>Fila</th><th>Prioridade</th><th>Prazo</th><th>Situação</th><th>Responsável</th></tr></thead>
              <tbody>
                {ordenada.map((c) => {
                  const s = sla(c, banco.config)
                  const eq = banco.equipes.find((e) => e.id === c.equipeId)
                  return (
                    <tr key={c.id} className="clicavel" onClick={() => setAbertoId(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setAbertoId(c.id)}>
                      <td><strong>{c.titulo}</strong><div className="mini">{c.categoria} · {NOME_CANAL[c.canal]} · N{c.nivel}</div></td>
                      <td>{nomeConta(c.contaId)}<div className="mini">{nomeSolicitante(banco, c)}</div></td>
                      <td>{eq ? <span className="fila-nome"><span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[eq.cor] }} />{eq.nome}</span> : '—'}</td>
                      <td><Tag cor={c.prioridade === 'alta' ? 'vermelho' : c.prioridade === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[c.prioridade]}</Tag></td>
                      <td>{aberto(c) ? <TagSla s={!c.primeiraRespostaEm ? s.resposta : s.solucao} rotulo={!c.primeiraRespostaEm ? 'Resposta' : 'Solução'} /> : <TagSla s={s.solucao} />}</td>
                      <td>{NOME_STATUS_CHAMADO[c.status]}</td>
                      <td>{banco.membros.find((m) => m.id === c.responsavelId)?.nome ?? <span className="mini">ninguém</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </Painel>
      ) : (
        <div className="quadro">
          {([...FLUXO_CHAMADO, 'recusado'] as StatusChamado[]).map((st) => {
            const col = lista.filter((c) => c.status === st)
            return (
              <div key={st} className="coluna">
                <h3>{NOME_STATUS_CHAMADO[st]} <span className="contagem">{col.length}</span></h3>
                {col.map((c) => {
                  const s = sla(c, banco.config)
                  return (
                    <button key={c.id} className={`ficha clicavel ${s.solucao === 'estourado' ? 'atrasado' : ''}`} onClick={() => setAbertoId(c.id)}>
                      <strong>{c.titulo}</strong>
                      <span className="mini">{nomeConta(c.contaId)}</span>
                      <span className="linha-tags"><Tag cor={c.origem === 'interno' ? 'rosa' : 'azul'}>{c.origem === 'interno' ? 'Interno' : 'Cliente'}</Tag><Tag cor={c.prioridade === 'alta' ? 'vermelho' : c.prioridade === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[c.prioridade]}</Tag></span>
                      {aberto(c) && <TagSla s={s.solucao} />}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      {chamado && <DetalheChamado chamado={chamado} fechar={() => setAbertoId(null)} />}
      <NovoChamadoInterno aberto={novo} fechar={() => setNovo(false)} />
    </>
  )
}

// Fica no fundo do sistema esperando alguém pedir para abrir um chamado (painel, busca, sino).
// Assim dá para conversar e resolver sem sair do aplicativo em que a pessoa está.
export function JanelaChamado() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    const abrir = (e: Event) => setId((e as CustomEvent<string>).detail)
    window.addEventListener(EVENTO_CHAMADO, abrir)
    return () => window.removeEventListener(EVENTO_CHAMADO, abrir)
  }, [])
  const chamado = banco.chamados.find((c) => c.id === id)
  if (!chamado || !acesso.pode('chamados', 'ler', chamado)) return null
  return <DetalheChamado key={chamado.id} chamado={chamado} fechar={() => setId(null)} />
}

function DetalheChamado({ chamado: c, fechar }: { chamado: Chamado; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [texto, setTexto] = useState('')
  const [tipoMsg, setTipoMsg] = useState<'resposta' | 'nota'>('resposta')
  const [aba, setAba] = useState<'conversa' | 'detalhes'>('conversa')
  const msgs = banco.mensagens.filter((m) => m.chamadoId === c.id).sort((a, b) => a.quando.localeCompare(b.quando))
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const podeEditar = acesso.pode('chamados', 'editar', c)
  const podeAtribuir = acesso.pode('chamados', 'atribuir', c)
  const s = sla(c, banco.config)
  const artigos = acesso.pode('artigos', 'ler') ? banco.artigos : []
  const nomeConta = c.contaId === EMPRESA_PRINCIPAL ? 'Interno · LN' : banco.contas.find((x) => x.id === c.contaId)?.nome ?? ''
  const fluxo = fluxoDe(c)
  const i = fluxo.indexOf(c.status)
  const prox = i >= 0 && i < fluxo.length - 2 ? fluxo[i + 1] : null

  function mudar(m: Partial<Chamado>, acao: string, detalhe = '') {
    alterar((b) => {
      let nb = { ...b, chamados: b.chamados.map((x) => (x.id === c.id ? { ...x, ...m } : x)) }
      if (m.status === 'entregue' && c.tipo === 'sob_medida') {
        const contratoId = novoId('ct')
        const conta = b.contas.find((x) => x.id === c.contaId)
        nb = {
          ...nb,
          contratos: [...nb.contratos, { id: contratoId, contaId: c.contaId, tipo: 'anexo', planoId: 'sob-medida', titulo: `Anexo: ${c.titulo}`, status: 'assinado', inicio: dia(0), valorMensal: c.valorMensal ?? 497, desconto: conta?.desconto ?? 0 }],
          agentes: [...nb.agentes, { id: novoId('ag'), contaId: c.contaId, contratoId, planoId: 'sob-medida', nome: c.titulo, canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_' + Math.random().toString(16).slice(2, 12), modelo: 'Claude Sonnet 5.5', promptVersao: 1 }],
        }
      }
      return nb
    }, acao, `${c.titulo} — ${nomeConta}${detalhe ? ' · ' + detalhe : ''}`, c.contaId)
  }

  function enviar() {
    if (!texto.trim() || !usuario) return
    alterar((b) => ({
      ...b,
      mensagens: [...b.mensagens, { id: novoId('ms'), chamadoId: c.id, autor: usuario.nome, tipo: tipoMsg, texto: texto.trim(), quando: new Date().toISOString() }],
      chamados: b.chamados.map((x) => (x.id === c.id ? { ...x, primeiraRespostaEm: x.primeiraRespostaEm ?? (tipoMsg === 'resposta' ? new Date().toISOString() : undefined), responsavelId: x.responsavelId ?? usuario.id } : x)),
    }), tipoMsg === 'resposta' ? 'Resposta enviada ao solicitante' : 'Nota interna', `${c.titulo}`, c.contaId)
    setTexto('')
  }

  function usarArtigo(id: string) {
    const a = banco.artigos.find((x) => x.id === id)
    if (!a) return
    setTexto((t) => (t ? t + '\n\n' : '') + a.conteudo.replace(/\\n/g, '\n'))
    alterar((b) => ({ ...b, artigos: b.artigos.map((x) => (x.id === id ? { ...x, usos: x.usos + 1 } : x)) }), 'Resposta pronta usada', a.titulo, c.contaId)
  }

  return (
    <Gaveta aberta titulo={c.titulo} sub={`${nomeConta} · ${nomeSolicitante(banco, c)}`} onFechar={fechar} largura={680}>
      <div className="linha-tags espaco">
        <Tag cor={c.origem === 'interno' ? 'rosa' : 'azul'}>{c.origem === 'interno' ? 'Ocorrência interna' : 'Chamado de cliente'}</Tag>
        <Tag>{c.categoria}</Tag>
        <Tag cor={c.status === 'entregue' ? 'verde' : c.status === 'recusado' ? 'cinza' : 'roxo'}>{NOME_STATUS_CHAMADO[c.status]}</Tag>
        {c.origem === 'externo' && <><Tag>{NOME_CANAL[c.canal]}</Tag><Tag>N{c.nivel}</Tag></>}
        <Tag cor={c.prioridade === 'alta' ? 'vermelho' : c.prioridade === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[c.prioridade]}</Tag>
        <TagSla s={s.resposta} rotulo="Resposta" />
        <TagSla s={s.solucao} rotulo="Solução" />
      </div>

      {podeEditar && aberto(c) && (
        <div className="barra-acoes-chamado">
          {!c.responsavelId && <button className="secundario" onClick={() => mudar({ responsavelId: usuario?.id, status: aoAssumir(c) }, 'Assumiu o chamado')}>Assumir</button>}
          {prox && <button className="secundario" onClick={() => mudar({ status: prox, ...(prox === 'proposta' && c.tipo === 'sob_medida' && c.valorProjeto === undefined ? { valorProjeto: 3000, valorMensal: 497 } : {}) }, `Chamado: ${NOME_STATUS_CHAMADO[prox]}`)}>{prox === 'desenvolvimento' ? 'Começar' : `Marcar: ${NOME_STATUS_CHAMADO[prox].toLowerCase()}`}</button>}
          {c.origem === 'externo' && c.nivel === 1 && <button className="secundario" onClick={() => mudar({ nivel: 2, equipeId: 'eq-n2', responsavelId: undefined }, 'Escalado para o N2')}>Escalar para N2</button>}
          {c.origem === 'externo' && c.nivel === 2 && c.equipeId === 'eq-n2' && <button className="secundario" onClick={() => mudar({ nivel: 1, equipeId: 'eq-atendimento' }, 'Devolvido ao N1')}>Devolver ao N1</button>}
          <button onClick={() => mudar({ status: 'entregue', resolvidoEm: new Date().toISOString() }, 'Chamado resolvido')}>Resolver</button>
          <button className="perigo" onClick={() => mudar({ status: 'recusado', resolvidoEm: new Date().toISOString() }, 'Chamado recusado')}>Recusar</button>
        </div>
      )}
      {!podeEditar && <Aviso tom="alerta">Você pode ver este chamado, mas não mexer nele.</Aviso>}

      <div className="abas" role="tablist">
        <button role="tab" aria-selected={aba === 'conversa'} className={aba === 'conversa' ? 'ativa' : ''} onClick={() => setAba('conversa')}>Conversa <span className="contagem">{msgs.length}</span></button>
        <button role="tab" aria-selected={aba === 'detalhes'} className={aba === 'detalhes' ? 'ativa' : ''} onClick={() => setAba('detalhes')}>Detalhes</button>
      </div>

      {aba === 'conversa' && (
        <>
          <div className="conversa">
            <div className="msg cliente"><div className="msg-topo"><strong>{nomeSolicitante(banco, c)}</strong><span className="mini">{data(c.criadoEm)} · {c.origem === 'interno' ? 'abriu a ocorrência' : 'abriu o chamado'}</span></div><p>{c.descricao || c.titulo}</p></div>
            {msgs.map((m) => (
              <div key={m.id} className={`msg ${m.tipo}`}>
                <div className="msg-topo"><strong>{m.autor}</strong><span className="mini">{m.tipo === 'nota' ? 'nota interna · ' : ''}{dataHora(m.quando)}</span></div>
                <p>{m.texto}</p>
              </div>
            ))}
          </div>
          {podeEditar && aberto(c) && (
            <div className="compositor">
              <Segmentado rotulo="Tipo de mensagem" opcoes={[{ valor: 'resposta', nome: c.origem === 'interno' ? 'Responder ao colega' : 'Responder ao cliente' }, { valor: 'nota', nome: 'Nota interna' }]} valor={tipoMsg} onChange={setTipoMsg} />
              <textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={tipoMsg === 'nota' ? 'Só a equipe da LN vê esta nota' : 'Escreva a resposta'} className={tipoMsg === 'nota' ? 'nota' : ''} />
              <div className="form-linha">
                {artigos.length > 0 && (
                  <select value="" onChange={(e) => usarArtigo(e.target.value)} aria-label="Usar resposta pronta">
                    <option value="">Usar resposta pronta…</option>
                    {artigos.map((a) => <option key={a.id} value={a.id}>{a.categoria}: {a.titulo}</option>)}
                  </select>
                )}
                <button onClick={enviar} disabled={!texto.trim()}>{tipoMsg === 'nota' ? 'Salvar nota' : 'Enviar'}</button>
              </div>
            </div>
          )}
          {c.avaliacao && <Aviso tom="ok">O solicitante avaliou o atendimento com {c.avaliacao} de 5.</Aviso>}
        </>
      )}

      {aba === 'detalhes' && (
        <dl className="ficha-dados">
          <dt>Aberto em</dt><dd>{data(c.criadoEm)}</dd>
          <dt>Prazo de resposta</dt><dd>{c.primeiraRespostaEm ? `respondido em ${dataHora(c.primeiraRespostaEm.length === 10 ? c.primeiraRespostaEm + 'T10:00:00' : c.primeiraRespostaEm)}` : restante(s.limResp)}</dd>
          <dt>Prazo de solução</dt><dd>{c.resolvidoEm ? `resolvido em ${dataHora(c.resolvidoEm.length === 10 ? c.resolvidoEm + 'T17:00:00' : c.resolvidoEm)}` : restante(s.limSol)}</dd>
          <dt>Fila</dt>
          <dd>{podeAtribuir ? (
            <select value={c.equipeId ?? ''} onChange={(e) => mudar({ equipeId: e.target.value }, 'Chamado mudou de fila', banco.equipes.find((x) => x.id === e.target.value)?.nome)} aria-label="Fila">
              {banco.equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          ) : banco.equipes.find((e) => e.id === c.equipeId)?.nome ?? '—'}</dd>
          <dt>Responsável</dt>
          <dd>{podeAtribuir ? (
            <select value={c.responsavelId ?? ''} onChange={(e) => mudar({ responsavelId: e.target.value || undefined }, 'Chamado atribuído', internos.find((x) => x.id === e.target.value)?.nome)} aria-label="Responsável">
              <option value="">Ninguém</option>
              {internos.filter((m) => !c.equipeId || m.equipes.includes(c.equipeId) || m.admin).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          ) : internos.find((m) => m.id === c.responsavelId)?.nome ?? '—'}</dd>
          <dt>Prioridade</dt>
          <dd>{podeEditar ? <Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={c.prioridade} onChange={(v) => mudar({ prioridade: v }, 'Prioridade alterada', NOME_PRIORIDADE[v])} /> : NOME_PRIORIDADE[c.prioridade]}</dd>
          <dt>Categoria</dt>
          <dd>{podeEditar ? (
            <select value={c.categoria} onChange={(e) => mudar({ categoria: e.target.value }, 'Categoria alterada', e.target.value)} aria-label="Categoria">
              {[...new Set([c.categoria, ...(c.origem === 'interno' ? categoriasInternas(c.equipeId) : CATEGORIAS_EXTERNAS)])].map((x) => <option key={x}>{x}</option>)}
            </select>
          ) : c.categoria}</dd>
          {c.valorProjeto !== undefined && <><dt>Proposta</dt><dd>R$ {numero(c.valorProjeto)} + R$ {numero(c.valorMensal ?? 0)}/mês</dd></>}
          {c.origem === 'externo' && <><dt>Cliente</dt><dd>{acesso.temApp('atendimento') ? <button className="link" onClick={() => { fechar(); irPara(`atendimento/clientes/${c.contaId}`) }}>Abrir {nomeConta}</button> : nomeConta}</dd></>}
        </dl>
      )}
    </Gaveta>
  )
}

function NovoChamadoInterno({ aberto: estaAberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const contas = acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL))
  const [f, setF] = useState({ contaId: '', titulo: '', descricao: '', canal: 'telefone' as Chamado['canal'], categoria: 'Dúvida', prioridade: 'media' as Chamado['prioridade'], equipeId: 'eq-atendimento' })
  const interno = f.contaId === EMPRESA_PRINCIPAL
  const areas = AREAS_OCORRENCIA.filter((a) => banco.equipes.some((e) => e.id === a.equipeId))
  function criar() {
    if (!f.contaId || !f.titulo.trim() || !usuario) return
    const regra = banco.config.sla[f.prioridade]
    alterar((b) => ({ ...b, chamados: [{ id: novoId('ch'), contaId: f.contaId, titulo: f.titulo.trim(), descricao: f.descricao.trim(), tipo: interno ? 'interno' : 'suporte', origem: interno ? 'interno' : 'externo', canal: interno ? 'interno' : f.canal, categoria: f.categoria, nivel: 1, solicitanteId: interno ? usuario.id : b.membros.find((m) => m.contaId === f.contaId && m.papel === 'admin_cliente')?.id, status: 'triagem', prioridade: f.prioridade, equipeId: f.equipeId, responsavelId: interno && !usuario.equipes.includes(f.equipeId) ? undefined : usuario.id, criadoEm: new Date().toISOString(), prazo: dia(-Math.ceil(regra.solucao / 24)) }, ...b.chamados] }), 'Chamado registrado pela LN', `${f.titulo}`, f.contaId)
    setF({ ...f, titulo: '', descricao: '' })
    fechar()
  }
  return (
    <Gaveta aberta={estaAberto} titulo="Novo chamado" sub="Registrar um atendimento que chegou por telefone, e-mail ou WhatsApp" onFechar={fechar}>
      <div className="form-coluna">
        <label className="campo">Para quem<select value={f.contaId} onChange={(e) => { const i = e.target.value === EMPRESA_PRINCIPAL; const eq = i ? 'eq-central' : 'eq-atendimento'; setF({ ...f, contaId: e.target.value, equipeId: eq, categoria: i ? categoriasInternas(eq)[0] : 'Dúvida' }) }}>
          <option value="">Escolher…</option>
          <option value={EMPRESA_PRINCIPAL}>Interno (uma área da LN)</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select></label>
        <label className="campo">Assunto<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
        <label className="campo">O que aconteceu<textarea rows={4} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
        {interno && <label className="campo">Área que vai atender<select value={f.equipeId} onChange={(e) => setF({ ...f, equipeId: e.target.value, categoria: categoriasInternas(e.target.value)[0] })}>{areas.map((a) => <option key={a.equipeId} value={a.equipeId}>{a.nome}</option>)}</select></label>}
        {!interno && <label className="campo">Canal<select value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value as Chamado['canal'] })}>{(['telefone', 'email', 'whatsapp', 'portal'] as const).map((x) => <option key={x} value={x}>{NOME_CANAL[x]}</option>)}</select></label>}
        <label className="campo">Categoria<select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{(interno ? categoriasInternas(f.equipeId) : CATEGORIAS_EXTERNAS).map((x) => <option key={x}>{x}</option>)}</select></label>
        <div className="campo">Prioridade<Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={f.prioridade} onChange={(v) => setF({ ...f, prioridade: v })} /></div>
        {!interno && <label className="campo">Fila<select value={f.equipeId} onChange={(e) => setF({ ...f, equipeId: e.target.value })}>{filas(banco).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>}
        <button onClick={criar} disabled={!f.contaId || !f.titulo.trim()}>Registrar chamado</button>
      </div>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Prazos (SLA)
// ---------------------------------------------------------------------
export function PrazosSla() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const podeEditar = acesso.pode('configuracoes', 'editar')
  const [rascunho, setRascunho] = useState(banco.config.sla)
  const mudou = JSON.stringify(rascunho) !== JSON.stringify(banco.config.sla)
  const chamados = acesso.filtrar('chamados', banco.chamados)
  const prioridades = ['alta', 'media', 'baixa'] as const
  return (
    <>
      <Cabecalho titulo="Prazos de atendimento (SLA)" sub="Quanto tempo a LN tem para responder e para resolver, por prioridade" acoes={podeEditar && <button disabled={!mudou} onClick={() => alterar((b) => ({ ...b, config: { ...b.config, sla: rascunho } }), 'Prazos de atendimento alterados', prioridades.map((p) => `${NOME_PRIORIDADE[p]}: ${rascunho[p].resposta}h/${rascunho[p].solucao}h`).join(' · '), EMPRESA_PRINCIPAL, 'acesso')}>{mudou ? 'Salvar prazos' : 'Salvo'}</button>} />
      {!podeEditar && <Aviso>Só quem pode mudar as regras de segurança altera os prazos. Você está vendo os prazos atuais.</Aviso>}
      <div className="grade-3">
        {prioridades.map((p) => {
          const daPri = chamados.filter((c) => c.prioridade === p)
          const resp = daPri.filter((c) => c.primeiraRespostaEm)
          const respOk = resp.filter((c) => sla(c, banco.config).resposta === 'cumprido').length
          const res = daPri.filter((c) => c.status === 'entregue')
          const resOk = res.filter((c) => sla(c, banco.config).solucao === 'cumprido').length
          return (
            <Painel key={p} titulo={<><Tag cor={p === 'alta' ? 'vermelho' : p === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[p]}</Tag></>}>
              <div className="form-coluna">
                <label className="campo">Primeira resposta em até (horas)<input type="number" min={1} value={rascunho[p].resposta} disabled={!podeEditar} onChange={(e) => setRascunho({ ...rascunho, [p]: { ...rascunho[p], resposta: Math.max(1, Number(e.target.value)) } })} /></label>
                <label className="campo">Resolver em até (horas)<input type="number" min={1} value={rascunho[p].solucao} disabled={!podeEditar} onChange={(e) => setRascunho({ ...rascunho, [p]: { ...rascunho[p], solucao: Math.max(1, Number(e.target.value)) } })} /></label>
              </div>
              <dl className="ficha-dados compacta">
                <dt>Respondidos no prazo</dt><dd>{resp.length ? `${Math.round((respOk / resp.length) * 100)}% (${respOk}/${resp.length})` : '—'}</dd>
                <dt>Resolvidos no prazo</dt><dd>{res.length ? `${Math.round((resOk / res.length) * 100)}% (${resOk}/${res.length})` : '—'}</dd>
                <dt>Abertos agora</dt><dd>{daPri.filter(aberto).length}</dd>
              </dl>
            </Painel>
          )
        })}
      </div>
      <Aviso>Os prazos contam corrido nesta maquete. Na versão real dá para contar só horário comercial e pausar quando o chamado espera resposta do cliente.</Aviso>
    </>
  )
}

// ---------------------------------------------------------------------
// Base de conhecimento
// ---------------------------------------------------------------------
export function BaseConhecimento() {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState('')
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [editando, setEditando] = useState<Artigo | null>(null)
  const categorias = [...new Set(banco.artigos.map((a) => a.categoria))].sort()
  const lista = banco.artigos.filter((a) => (!cat || a.categoria === cat) && (a.titulo + a.conteudo).toLowerCase().includes(busca.toLowerCase())).sort((a, b) => b.usos - a.usos)
  const artigo = banco.artigos.find((a) => a.id === abertoId)
  const autor = (id: string) => banco.membros.find((m) => m.id === id)?.nome ?? '—'

  function salvar() {
    if (!editando || !editando.titulo.trim()) return
    const existe = banco.artigos.some((a) => a.id === editando.id)
    const novo = { ...editando, atualizadoEm: dia(0), autorId: editando.autorId || usuario?.id || '' }
    alterar((b) => ({ ...b, artigos: existe ? b.artigos.map((a) => (a.id === novo.id ? novo : a)) : [novo, ...b.artigos] }), existe ? 'Artigo editado' : 'Artigo criado', novo.titulo, EMPRESA_PRINCIPAL)
    setEditando(null)
    setAbertoId(novo.id)
  }

  return (
    <>
      <Cabecalho titulo="Base de conhecimento" sub="Respostas prontas e passo a passo. Os públicos aparecem também na Ajuda do portal do cliente." acoes={acesso.pode('artigos', 'criar') && <button onClick={() => setEditando({ id: novoId('kb'), titulo: '', categoria: categorias[0] ?? 'Geral', conteudo: '', publico: false, autorId: usuario?.id ?? '', atualizadoEm: dia(0), usos: 0 })}>Novo artigo</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar na base" />
        <div className="linha-tags">
          <button className={`chip ${!cat ? 'ligado' : ''}`} onClick={() => setCat('')}>Todas</button>
          {categorias.map((c) => <button key={c} className={`chip ${cat === c ? 'ligado' : ''}`} onClick={() => setCat(c)}>{c}</button>)}
        </div>
      </div>
      <div className="grade-artigos">
        {lista.map((a) => (
          <button key={a.id} className="cartao-artigo" onClick={() => setAbertoId(a.id)}>
            <span className="linha-tags"><Tag>{a.categoria}</Tag>{a.publico ? <Tag cor="verde">Público</Tag> : <Tag cor="roxo">Interno</Tag>}</span>
            <strong>{a.titulo}</strong>
            <span className="resumo-artigo">{a.conteudo.replace(/\\n/g, ' ').slice(0, 120)}…</span>
            <span className="mini">Usado {a.usos} vezes · atualizado {data(a.atualizadoEm)}</span>
          </button>
        ))}
        {lista.length === 0 && <Vazio>Nada encontrado. Que tal escrever esse artigo?</Vazio>}
      </div>

      <Gaveta aberta={!!artigo && !editando} titulo={artigo?.titulo ?? ''} sub={artigo ? `${artigo.categoria} · por ${autor(artigo.autorId)} · ${data(artigo.atualizadoEm)}` : ''} onFechar={() => setAbertoId(null)}>
        {artigo && (
          <>
            <div className="linha-tags espaco">{artigo.publico ? <Tag cor="verde">Público: clientes também veem</Tag> : <Tag cor="roxo">Só a equipe da LN</Tag>}<Tag>Usado {artigo.usos} vezes</Tag></div>
            <div className="texto-artigo">{artigo.conteudo.split(/\\n|\n/).map((l, i) => <p key={i}>{l}</p>)}</div>
            {acesso.pode('artigos', 'editar') && <div className="form-linha"><button className="secundario" onClick={() => setEditando(artigo)}>Editar</button>{acesso.pode('artigos', 'apagar') && <button className="perigo" onClick={() => { alterar((b) => ({ ...b, artigos: b.artigos.filter((x) => x.id !== artigo.id) }), 'Artigo apagado', artigo.titulo, EMPRESA_PRINCIPAL); setAbertoId(null) }}>Apagar</button>}</div>}
          </>
        )}
      </Gaveta>

      <Gaveta aberta={!!editando} titulo={editando && banco.artigos.some((a) => a.id === editando.id) ? 'Editar artigo' : 'Novo artigo'} onFechar={() => setEditando(null)}>
        {editando && (
          <div className="form-coluna">
            <label className="campo">Título<input value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} /></label>
            <label className="campo">Categoria<input list="categorias-kb" value={editando.categoria} onChange={(e) => setEditando({ ...editando, categoria: e.target.value })} /></label>
            <datalist id="categorias-kb">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
            <label className="campo">Conteúdo<textarea rows={10} value={editando.conteudo.replace(/\\n/g, '\n')} onChange={(e) => setEditando({ ...editando, conteudo: e.target.value.replace(/\n/g, '\\n') })} /></label>
            <label className="check"><input type="checkbox" checked={editando.publico} onChange={(e) => setEditando({ ...editando, publico: e.target.checked })} /> Público (aparece na Ajuda do portal dos clientes)</label>
            <button onClick={salvar} disabled={!editando.titulo.trim()}>Salvar artigo</button>
          </div>
        )}
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Dados dos clientes (LGPD)
// ---------------------------------------------------------------------
export function DadosClientes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const tel = acesso.campo('dadosclientes.telefone')
  const [conta, setConta] = useState('')
  const contas = banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  const contatos = banco.contatos.filter((c) => !conta || c.contaId === conta)
  return (
    <>
      <Cabecalho titulo="Dados dos clientes" sub="Contatos e vendas que cada cliente guarda no próprio CRM" />
      <Aviso tom="alerta">Estes dados são dos clientes dos clientes (LGPD). Use só para resolver o que o cliente pediu.</Aviso>
      <div className="barra-filtros">
        <select value={conta} onChange={(e) => setConta(e.target.value)} aria-label="Conta">
          <option value="">Todas as contas</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>
      <Painel>
        <table>
          <thead><tr><th>Conta</th><th>Contato</th><th>Telefone</th><th>Origem</th><th>Etapa</th></tr></thead>
          <tbody>{contatos.map((c) => <tr key={c.id}><td>{banco.contas.find((x) => x.id === c.contaId)?.nome}</td><td>{c.nome}</td><td><Sensivel acesso={tel} mascara={mascarar(c.telefone.replace(/\D/g, ''))}>{c.telefone}</Sensivel></td><td>{c.origem}</td><td>{c.etapa}</td></tr>)}</tbody>
        </table>
      </Painel>
    </>
  )
}

// ---------------------------------------------------------------------
// Central de ajuda interna (qualquer colaborador da LN)
// ---------------------------------------------------------------------
export function CentralAjuda() {
  const { banco, usuario, alterar } = useDados()
  const areas = AREAS_OCORRENCIA.filter((a) => banco.equipes.some((e) => e.id === a.equipeId))
  const [f, setF] = useState({ titulo: '', descricao: '', equipeId: 'eq-central', categoria: categoriasInternas('eq-central')[0], prioridade: 'media' as Chamado['prioridade'] })
  const area = areas.find((a) => a.equipeId === f.equipeId)
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [resposta, setResposta] = useState('')
  const meus = banco.chamados.filter((c) => c.origem === 'interno' && c.solicitanteId === usuario?.id).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
  const sugestoes = useMemo(() => f.titulo.length < 3 ? [] : banco.artigos.filter((a) => f.titulo.toLowerCase().split(' ').filter((p) => p.length > 3).some((p) => (a.titulo + a.conteudo).toLowerCase().includes(p))).slice(0, 3), [f.titulo, banco.artigos])
  const chamado = meus.find((c) => c.id === abertoId)

  function abrir() {
    if (!usuario || !f.titulo.trim()) return
    const regra = banco.config.sla[f.prioridade]
    alterar((b) => ({ ...b, chamados: [{ id: novoId('ch'), contaId: EMPRESA_PRINCIPAL, titulo: f.titulo.trim(), descricao: f.descricao.trim(), tipo: 'interno', origem: 'interno', canal: 'interno', categoria: f.categoria, nivel: 1, solicitanteId: usuario.id, status: 'triagem', prioridade: f.prioridade, equipeId: f.equipeId, criadoEm: new Date().toISOString(), prazo: dia(-Math.ceil(regra.solucao / 24)) }, ...b.chamados] }), 'Ocorrência aberta', `${f.titulo} · para ${area?.nome ?? 'Central interna'}`, EMPRESA_PRINCIPAL)
    setF({ ...f, titulo: '', descricao: '' })
  }

  return (
    <>
      <Cabecalho titulo="Central de ajuda" sub="Precisa de alguma coisa de outra área? Abra uma ocorrência e ela cai no painel de quem resolve" />
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Nova ocorrência">
          <div className="form-coluna">
            <div className="campo">Quem pode ajudar?
              <div className="escolha-area">
                {areas.map((a) => (
                  <button key={a.equipeId} type="button" className={f.equipeId === a.equipeId ? 'ativo' : ''} aria-pressed={f.equipeId === a.equipeId} onClick={() => setF({ ...f, equipeId: a.equipeId, categoria: a.categorias[0] })}>
                    <strong>{a.nome}</strong><span>{a.ajuda}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="campo">O que você precisa?<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: preciso de acesso ao Financeiro" /></label>
            {sugestoes.length > 0 && (
              <div className="sugestoes">
                <span className="mini">Talvez isto resolva:</span>
                {sugestoes.map((a) => <details key={a.id}><summary>{a.titulo}</summary><div className="texto-artigo">{a.conteudo.split(/\\n|\n/).map((l, i) => <p key={i}>{l}</p>)}</div></details>)}
              </div>
            )}
            <label className="campo">Detalhes<textarea rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
            <label className="campo">Assunto<select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{categoriasInternas(f.equipeId).map((c) => <option key={c}>{c}</option>)}</select></label>
            <div className="campo">Urgência<Segmentado rotulo="Urgência" opcoes={[{ valor: 'baixa', nome: 'Pode esperar' }, { valor: 'media', nome: 'Normal' }, { valor: 'alta', nome: 'Estou parado' }]} valor={f.prioridade} onChange={(v) => setF({ ...f, prioridade: v })} /></div>
            <button onClick={abrir} disabled={!f.titulo.trim()}>Enviar para {area?.para ?? 'a Central interna'}</button>
          </div>
        </Painel>
        <div>
        <Painel titulo={`Minhas ocorrências (${meus.length})`}>
          {meus.length === 0 ? <Vazio>Você ainda não pediu nada.</Vazio> : (
            <div className="lista-acoes">
              {meus.map((c) => (
                <button key={c.id} className="linha-acao" onClick={() => setAbertoId(c.id)}>
                  <span className={`marca-tom ${aberto(c) ? 'azul' : 'verde'}`} aria-hidden="true" />
                  <span className="linha-principal"><strong>{c.titulo}</strong><span className="mini">{banco.equipes.find((e) => e.id === c.equipeId)?.nome} · {data(c.criadoEm)} · {NOME_STATUS_CHAMADO[c.status]}{c.responsavelId ? ` · com ${banco.membros.find((m) => m.id === c.responsavelId)?.nome}` : ''}</span></span>
                  <span className="seta">›</span>
                </button>
              ))}
            </div>
          )}
        </Painel>
        <Painel titulo="Talvez já tenha resposta">
          <p className="mini">Os artigos mais abertos da base de conhecimento.</p>
          <div className="perguntas">
            {[...banco.artigos].sort((a, b) => b.usos - a.usos).slice(0, 5).map((a) => <details key={a.id}><summary>{a.titulo}<span className="mini">{a.categoria}</span></summary><div className="texto-artigo">{a.conteudo.split(/\\n|\n/).map((l, i) => <p key={i}>{l}</p>)}</div></details>)}
          </div>
        </Painel>
        </div>
      </div>

      <Gaveta aberta={!!chamado} titulo={chamado?.titulo ?? ''} sub={chamado ? `${chamado.categoria} · ${NOME_STATUS_CHAMADO[chamado.status]}` : ''} onFechar={() => setAbertoId(null)}>
        {chamado && (
          <>
            <div className="conversa">
              <div className="msg cliente"><div className="msg-topo"><strong>Você</strong><span className="mini">{data(chamado.criadoEm)}</span></div><p>{chamado.descricao || chamado.titulo}</p></div>
              {banco.mensagens.filter((m) => m.chamadoId === chamado.id && m.tipo !== 'nota').map((m) => (
                <div key={m.id} className={`msg ${m.autor === usuario?.nome ? 'cliente' : 'resposta'}`}><div className="msg-topo"><strong>{m.autor}</strong><span className="mini">{dataHora(m.quando)}</span></div><p>{m.texto}</p></div>
              ))}
            </div>
            {aberto(chamado) ? (
              <div className="compositor">
                <textarea rows={3} value={resposta} onChange={(e) => setResposta(e.target.value)} placeholder="Escreva para quem está atendendo" />
                <button disabled={!resposta.trim()} onClick={() => { alterar((b) => ({ ...b, mensagens: [...b.mensagens, { id: novoId('ms'), chamadoId: chamado.id, autor: usuario?.nome ?? '', tipo: 'cliente', texto: resposta.trim(), quando: new Date().toISOString() }] }), 'Mensagem no pedido interno', chamado.titulo, EMPRESA_PRINCIPAL); setResposta('') }}>Enviar</button>
              </div>
            ) : (
              <div className="avaliacao">
                <span>{chamado.avaliacao ? 'Sua avaliação:' : 'Como foi o atendimento?'}</span>
                <div className="estrelas">
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`estrela ${(chamado.avaliacao ?? 0) >= n ? 'cheia' : ''}`} aria-label={`${n} de 5`} onClick={() => alterar((b) => ({ ...b, chamados: b.chamados.map((x) => (x.id === chamado.id ? { ...x, avaliacao: n } : x)) }), 'Atendimento avaliado', `${chamado.titulo}: ${n}/5`, EMPRESA_PRINCIPAL)}>★</button>)}
                </div>
              </div>
            )}
          </>
        )}
      </Gaveta>
    </>
  )
}

export { mesAno }
