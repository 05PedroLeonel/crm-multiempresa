import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, numero, data, dataHora, somaConsumo } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { planoPorId } from '../data/seed'
import type { Agente, Implantacao, Incidente } from '../types'

const COR_STATUS_AGENTE = { ativo: 'verde', ativando: 'ambar', pausado: 'cinza' } as const
const NOME_STATUS_AGENTE = { ativo: 'Ativo', ativando: 'Ativando', pausado: 'Pausado' }
const NOME_INCIDENTE: Record<Incidente['tipo'], string> = { erro: 'Erro', lentidao: 'Lentidão', fora_do_ar: 'Fora do ar', resposta_ruim: 'Resposta ruim' }
const ETAPAS_IMPLANTACAO: { id: Implantacao['etapa']; nome: string }[] = [
  { id: 'configurar', nome: 'Configurar' },
  { id: 'testar', nome: 'Testar' },
  { id: 'homologar', nome: 'Cliente homologa' },
  { id: 'publicado', nome: 'No ar' },
]

function useAgentes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  return acesso.filtrar('agentes', banco.agentes)
}

function metricasAgente(b: ReturnType<typeof useDados>['banco'], a: Agente) {
  const linhas = b.consumo.filter((c) => c.agenteId === a.id)
  const soma = somaConsumo(linhas)
  const incidentes = b.incidentes.filter((i) => i.agenteId === a.id)
  const abertos = incidentes.filter((i) => !i.resolvido).length
  const franquia = planoPorId(a.planoId)?.respostas_incluidas ?? 0
  const saude = a.status !== 'ativo' ? 'parado' : abertos > 0 ? 'atencao' : 'ok'
  return { soma, incidentes, abertos, franquia, saude, uso: franquia ? soma.respostas / franquia : 0 }
}

// ---------------------------------------------------------------------
export function SaudeAgentes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const agentes = useAgentes()
  const custo = acesso.campo('consumo.custo')
  const linhas = agentes.map((a) => ({ a, m: metricasAgente(banco, a), conta: banco.contas.find((c) => c.id === a.contaId)?.nome ?? '' }))
  const total = somaConsumo(banco.consumo.filter((c) => agentes.some((a) => a.id === c.agenteId)))
  const incAbertos = acesso.pode('incidentes', 'ler') ? banco.incidentes.filter((i) => !i.resolvido && agentes.some((a) => a.id === i.agenteId)) : []
  const implantando = acesso.pode('implantacoes', 'ler') ? banco.implantacoes.filter((i) => i.etapa !== 'publicado') : []
  const perto = linhas.filter((l) => l.m.uso >= 0.8)

  return (
    <>
      <Cabecalho titulo="Saúde dos agentes" sub="Tudo que está rodando nos clientes, em um olhar" />
      <div className="grade-indicadores">
        <Indicador rotulo="Agentes ativos" valor={String(agentes.filter((a) => a.status === 'ativo').length)} detalhe={`${agentes.filter((a) => a.status === 'ativando').length} ativando · ${agentes.filter((a) => a.status === 'pausado').length} pausados`} />
        <Indicador rotulo="Respostas (30 dias)" valor={numero(total.respostas)} />
        <Indicador rotulo="Incidentes abertos" valor={String(incAbertos.length)} tom={incAbertos.length ? 'ruim' : 'bom'} />
        <Indicador rotulo="Implantações em andamento" valor={String(implantando.length)} />
        <Indicador rotulo="Custo de IA (30 dias)" valor={<Sensivel acesso={custo} mascara="R$ ••••">{reais(total.ia + total.whats)}</Sensivel>} />
      </div>
      {perto.length > 0 && <Aviso tom="alerta">{perto.map((l) => `${l.a.nome} (${l.conta}) usou ${Math.round(l.m.uso * 100)}% da franquia`).join(' · ')}. Vale avisar o comercial para oferecer o plano acima.</Aviso>}
      <div className="grade-saude">
        {linhas.map(({ a, m, conta }) => (
          <a key={a.id} className={`cartao-saude ${m.saude}`} href={`#/ia/agentes/${a.id}`}>
            <div className="cartao-saude-topo">
              <span className={`semaforo ${m.saude}`} aria-hidden="true" />
              <strong>{a.nome}</strong>
              <Tag cor={COR_STATUS_AGENTE[a.status]}>{NOME_STATUS_AGENTE[a.status]}</Tag>
            </div>
            <span className="mini">{conta} · {a.canal === 'whatsapp' ? 'WhatsApp' : 'CRM / site'}</span>
            <div className="uso-barra"><div style={{ width: `${Math.min(100, m.uso * 100)}%` }} className={m.uso >= 1 ? 'estourado' : m.uso >= 0.8 ? 'alto' : ''} /></div>
            <span className="mini">{numero(m.soma.respostas)} de {numero(m.franquia)} respostas{m.abertos ? ` · ${m.abertos} incidente${m.abertos > 1 ? 's' : ''} aberto${m.abertos > 1 ? 's' : ''}` : ''}</span>
          </a>
        ))}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
export function AgentesIA({ abrirId }: { abrirId?: string }) {
  const { banco } = useDados()
  const agentes = useAgentes()
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState<'todos' | Agente['status']>('todos')
  const [aberto, setAberto] = useState<string | null>(abrirId ?? null)
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = agentes.filter((a) => (status === 'todos' || a.status === status) && (a.nome + nomeConta(a.contaId)).toLowerCase().includes(busca.toLowerCase()))
  const agente = banco.agentes.find((a) => a.id === aberto)
  return (
    <>
      <Cabecalho titulo="Agentes" sub="Configuração de cada agente em cada cliente" />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar agente ou cliente" />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'ativo', nome: 'Ativos' }, { valor: 'ativando', nome: 'Ativando' }, { valor: 'pausado', nome: 'Pausados' }]} valor={status} onChange={setStatus} />
      </div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhum agente.</div> : (
          <table>
            <thead><tr><th>Agente</th><th>Cliente</th><th>Canal</th><th>Modelo</th><th>Prompt</th><th className="num">Respostas</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((a) => {
                const m = metricasAgente(banco, a)
                return (
                  <tr key={a.id} className="clicavel" onClick={() => setAberto(a.id)}>
                    <td><strong>{a.nome}</strong><div className="mini">{planoPorId(a.planoId)?.nome}</div></td>
                    <td>{nomeConta(a.contaId)}</td>
                    <td>{a.canal === 'whatsapp' ? 'WhatsApp' : 'CRM / site'}</td>
                    <td className="mini">{a.modelo ?? 'Claude Haiku 5.5'}</td>
                    <td>v{a.promptVersao ?? 1}</td>
                    <td className="num">{numero(m.soma.respostas)}</td>
                    <td><Tag cor={COR_STATUS_AGENTE[a.status]}>{NOME_STATUS_AGENTE[a.status]}</Tag></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Painel>
      {agente && <DetalheAgente agente={agente} fechar={() => setAberto(null)} />}
    </>
  )
}

function DetalheAgente({ agente: a, fechar }: { agente: Agente; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [f, setF] = useState({ modelo: a.modelo ?? 'Claude Haiku 5.5', tom: a.tom ?? '', horario: a.horario ?? '' })
  const [aba, setAba] = useState<'config' | 'uso' | 'incidentes'>('config')
  const pode = acesso.pode('agentes', 'editar', a)
  const chave = acesso.campo('agentes.chave')
  const custo = acesso.campo('consumo.custo')
  const m = metricasAgente(banco, a)
  const conta = banco.contas.find((c) => c.id === a.contaId)
  const mudou = f.modelo !== (a.modelo ?? 'Claude Haiku 5.5') || f.tom !== (a.tom ?? '') || f.horario !== (a.horario ?? '')
  const dias = [...new Set(banco.consumo.filter((c) => c.agenteId === a.id).map((c) => c.data))].sort().slice(-14)

  const salvar = () => alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, ...f, promptVersao: (x.promptVersao ?? 1) + (f.tom !== (x.tom ?? '') ? 1 : 0) } : x)) }), 'Agente reconfigurado', `${a.nome} — ${conta?.nome}`, a.contaId)
  const status = (s: Agente['status'], acao: string) => alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, status: s } : x)) }), acao, `${a.nome} — ${conta?.nome}`, a.contaId)
  const girarChave = () => alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, chave: 'agt_live_' + Math.random().toString(16).slice(2, 12) } : x)) }), 'Chave do agente trocada', `${a.nome} — ${conta?.nome}`, a.contaId)

  return (
    <Gaveta aberta titulo={a.nome} sub={`${conta?.nome} · ${planoPorId(a.planoId)?.nome}`} onFechar={fechar} largura={600}>
      <div className="linha-tags espaco"><Tag cor={COR_STATUS_AGENTE[a.status]}>{NOME_STATUS_AGENTE[a.status]}</Tag><Tag>{a.canal === 'whatsapp' ? 'WhatsApp' : 'CRM / site'}</Tag><Tag>Prompt v{a.promptVersao ?? 1}</Tag></div>
      <Segmentado rotulo="Seção" opcoes={[{ valor: 'config', nome: 'Configuração' }, { valor: 'uso', nome: 'Uso' }, { valor: 'incidentes', nome: `Incidentes (${m.incidentes.length})` }]} valor={aba} onChange={setAba} />
      {aba === 'config' && (
        <div className="form-coluna espaco-topo">
          <label className="campo">Modelo<select value={f.modelo} disabled={!pode} onChange={(e) => setF({ ...f, modelo: e.target.value })}><option>Claude Haiku 5.5</option><option>Claude Sonnet 5.5</option><option>Claude Haiku 5.5 + Sonnet 5.5</option></select></label>
          <label className="campo">Tom de voz e regras<textarea rows={3} value={f.tom} disabled={!pode} placeholder="Ex.: educado, direto, chama o cliente pelo primeiro nome, nunca fala de preço sem confirmar com humano" onChange={(e) => setF({ ...f, tom: e.target.value })} /></label>
          <label className="campo">Horário de atendimento<input value={f.horario} disabled={!pode} placeholder="Ex.: seg a sex, 8h às 18h; fora disso, avisa que retorna" onChange={(e) => setF({ ...f, horario: e.target.value })} /></label>
          <div className="campo">Chave do agente
            <div className="form-linha"><code className="chave-api"><Sensivel acesso={chave} mascara="agt_live_••••••••">{a.chave}</Sensivel></code>{pode && chave >= 3 && <button className="secundario" onClick={girarChave}>Trocar chave</button>}</div>
            <span className="mini">É com ela que o agente manda o consumo para o CRM. Trocou, atualize no servidor do agente.</span>
          </div>
          {pode && (
            <div className="form-linha">
              <button onClick={salvar} disabled={!mudou}>Salvar{f.tom !== (a.tom ?? '') ? ' (nova versão do prompt)' : ''}</button>
              {a.status === 'ativo' && <button className="perigo" onClick={() => status('pausado', 'Agente pausado')}>Pausar</button>}
              {a.status !== 'ativo' && <button className="secundario" onClick={() => status('ativo', 'Agente ativado')}>Ativar</button>}
            </div>
          )}
        </div>
      )}
      {aba === 'uso' && (
        <div className="espaco-topo">
          <dl className="ficha-dados compacta">
            <dt>Respostas (30 dias)</dt><dd>{numero(m.soma.respostas)} de {numero(m.franquia)}</dd>
            <dt>Tokens de entrada</dt><dd>{numero(m.soma.entrada)}</dd>
            <dt>Tokens de saída</dt><dd>{numero(m.soma.saida)}</dd>
            <dt>Custo de IA</dt><dd><Sensivel acesso={custo} mascara="R$ ••••">{reais(m.soma.ia)}</Sensivel></dd>
            <dt>Custo de WhatsApp</dt><dd><Sensivel acesso={custo} mascara="R$ ••••">{reais(m.soma.whats)}</Sensivel></dd>
          </dl>
          <h3>Respostas por dia</h3>
          <div className="mini-barras">{dias.map((d) => { const r = banco.consumo.filter((c) => c.agenteId === a.id && c.data === d).reduce((s, c) => s + c.respostas, 0); const max = Math.max(1, ...dias.map((x) => banco.consumo.filter((c) => c.agenteId === a.id && c.data === x).reduce((s, c) => s + c.respostas, 0))); return <div key={d} title={`${data(d)}: ${r}`} style={{ height: `${(r / max) * 100}%` }} /> })}</div>
        </div>
      )}
      {aba === 'incidentes' && (
        <div className="espaco-topo">
          {m.incidentes.length === 0 ? <Vazio>Nenhum incidente com este agente.</Vazio> : <ListaIncidentes itens={m.incidentes} />}
        </div>
      )}
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
export function Implantacoes({ abrirId }: { abrirId?: string } = {}) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const lista = banco.implantacoes
  const imp = lista.find((i) => i.id === aberta)
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const pode = acesso.pode('implantacoes', 'editar')
  const mudar = (i: Implantacao, m: Partial<Implantacao>, acao: string) => alterar((b) => ({ ...b, implantacoes: b.implantacoes.map((x) => (x.id === i.id ? { ...x, ...m } : x)), agentes: m.etapa === 'publicado' && i.agenteId ? b.agentes.map((a) => (a.id === i.agenteId ? { ...a, status: 'ativo' } : a)) : b.agentes }), acao, `${i.titulo}`, i.contaId, 'dados', ['agentes']) // publicado: o agente entra no ar sozinho

  return (
    <>
      <Cabecalho titulo="Implantações" sub="Do contrato assinado até o agente no ar, com checklist" />
      <div className="quadro">
        {ETAPAS_IMPLANTACAO.map((e) => {
          const itens = lista.filter((i) => i.etapa === e.id)
          return (
            <div key={e.id} className="coluna-quadro">
              <div className="coluna-topo"><strong>{e.nome}</strong><span className="contagem">{itens.length}</span></div>
              {itens.map((i) => {
                const feitos = i.checklist.filter((c) => c.feito).length
                return (
                  <button key={i.id} className="cartao-quadro" onClick={() => setAberta(i.id)}>
                    <strong>{i.titulo}</strong>
                    <span className="mini">{nomeConta(i.contaId)}</span>
                    <div className="uso-barra fina"><div style={{ width: `${(feitos / Math.max(1, i.checklist.length)) * 100}%` }} /></div>
                    <span className="mini">{feitos}/{i.checklist.length} itens · {internos.find((m) => m.id === i.responsavelId)?.nome ?? 'sem responsável'}</span>
                  </button>
                )
              })}
              {itens.length === 0 && <span className="mini vazio-coluna">Nada aqui</span>}
            </div>
          )
        })}
      </div>
      <Gaveta aberta={!!imp} titulo={imp?.titulo ?? ''} sub={imp ? `${nomeConta(imp.contaId)} · aberta em ${data(imp.criadaEm)}` : ''} onFechar={() => setAberta(null)}>
        {imp && (
          <>
            <label className="campo">Responsável<select disabled={acesso.pessoasPara('implantacoes', imp).length === 0} value={imp.responsavelId ?? ''} onChange={(e) => mudar(imp, { responsavelId: e.target.value || undefined }, 'Responsável da implantação')}><option value="">Ninguém</option>{[...new Set([...acesso.pessoasPara('implantacoes', imp), ...internos.filter((m) => m.id === imp.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
            <h3>Checklist</h3>
            <ul className="checklist">
              {imp.checklist.map((c, k) => (
                <li key={c.item}><label><input type="checkbox" disabled={!pode} checked={c.feito} onChange={() => mudar(imp, { checklist: imp.checklist.map((x, j) => (j === k ? { ...x, feito: !x.feito } : x)) }, c.feito ? 'Item reaberto' : 'Item concluído')} /> <span className={c.feito ? 'riscado' : ''}>{c.item}</span></label></li>
              ))}
            </ul>
            {pode && (
              <div className="form-linha">
                {ETAPAS_IMPLANTACAO.map((e, k) => e.id !== imp.etapa && k === ETAPAS_IMPLANTACAO.findIndex((x) => x.id === imp.etapa) + 1 && (
                  <button key={e.id} disabled={e.id === 'publicado' && imp.checklist.some((c) => !c.feito)} onClick={() => mudar(imp, { etapa: e.id }, `Implantação: ${e.nome}`)}>Avançar para {e.nome}</button>
                ))}
              </div>
            )}
            {imp.etapa === 'homologar' && imp.checklist.some((c) => !c.feito) && <p className="mini">Só dá para colocar no ar com o checklist completo.</p>}
          </>
        )}
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
function ListaIncidentes({ itens }: { itens: Incidente[] }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const nome = (id?: string) => banco.membros.find((m) => m.id === id)?.nome
  const quem = (i: Incidente, id: string) => alterar((b) => ({ ...b, incidentes: b.incidentes.map((x) => (x.id === i.id ? { ...x, responsavelId: id || undefined } : x)) }), 'Responsável do incidente', `${i.descricao} · ${nome(id) ?? 'ninguém'}`, i.contaId)
  return (
    <ul className="lista-pessoas">
      {itens.sort((a, b) => Number(a.resolvido) - Number(b.resolvido) || b.quando.localeCompare(a.quando)).map((i) => {
        const ag = banco.agentes.find((a) => a.id === i.agenteId)
        return (
          <li key={i.id}>
            <span className={`marca-tom ${i.resolvido ? 'verde' : i.tipo === 'fora_do_ar' ? 'vermelho' : 'ambar'}`} />
            <span className="linha-principal"><strong>{NOME_INCIDENTE[i.tipo]}: {i.descricao}</strong><span className="mini">{ag?.nome} · {banco.contas.find((c) => c.id === i.contaId)?.nome} · {dataHora(i.quando)}{i.responsavelId ? ` · com ${nome(i.responsavelId)}` : ''}</span></span>
            {!i.resolvido && acesso.pessoasPara('incidentes', i).length > 0 && <select value={i.responsavelId ?? ''} aria-label="Responsável" onChange={(e) => quem(i, e.target.value)}><option value="">Sem responsável</option>{[...new Set([...acesso.pessoasPara('incidentes', i), ...banco.membros.filter((m) => m.id === i.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}
            {i.resolvido ? <Tag cor="verde">Resolvido</Tag> :  acesso.pode('incidentes', 'editar', i) ? <button className="secundario" onClick={() => alterar((b) => ({ ...b, incidentes: b.incidentes.map((x) => (x.id === i.id ? { ...x, resolvido: true } : x)) }), 'Incidente resolvido', i.descricao, i.contaId)}>Marcar resolvido</button> : <Tag cor="ambar">Aberto</Tag>}
          </li>
        )
      })}
    </ul>
  )
}

export function Incidentes() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const agentes = useAgentes()
  const [novo, setNovo] = useState(false)
  const [visao, setVisao] = useState<'abertos' | 'todos'>('abertos')
  const [f, setF] = useState({ agenteId: '', tipo: 'erro' as Incidente['tipo'], descricao: '' })
  const itens = banco.incidentes.filter((i) => agentes.some((a) => a.id === i.agenteId) && (visao === 'todos' || !i.resolvido))
  function criar() {
    const ag = banco.agentes.find((a) => a.id === f.agenteId)
    if (!ag || !f.descricao.trim()) return
    const foi = alterar((b) => ({ ...b, incidentes: [{ id: novoId('inc'), agenteId: ag.id, contaId: ag.contaId, quando: new Date().toISOString(), tipo: f.tipo, descricao: f.descricao.trim(), resolvido: false }, ...b.incidentes] }), 'Incidente registrado', `${NOME_INCIDENTE[f.tipo]} · ${ag.nome}`, ag.contaId)
    if (!foi) return
    setF({ agenteId: '', tipo: 'erro', descricao: '' })
    setNovo(false)
  }
  return (
    <>
      <Cabecalho titulo="Incidentes" sub="Erros, lentidão e respostas ruins dos agentes. Na versão real, os erros chegam sozinhos." acoes={<><Segmentado rotulo="Visão" opcoes={[{ valor: 'abertos', nome: 'Abertos' }, { valor: 'todos', nome: 'Todos' }]} valor={visao} onChange={setVisao} />{acesso.pode('incidentes', 'criar') && <button onClick={() => setNovo(true)}>Registrar incidente</button>}</>} />
      <Painel>{itens.length === 0 ? <Vazio>Nenhum incidente {visao === 'abertos' ? 'aberto' : ''}.</Vazio> : <ListaIncidentes itens={itens} />}</Painel>
      <Gaveta aberta={novo} titulo="Registrar incidente" onFechar={() => setNovo(false)}>
        <div className="form-coluna">
          <label className="campo">Agente<select value={f.agenteId} onChange={(e) => setF({ ...f, agenteId: e.target.value })}><option value="">Escolher…</option>{agentes.map((a) => <option key={a.id} value={a.id}>{a.nome} — {banco.contas.find((c) => c.id === a.contaId)?.nome}</option>)}</select></label>
          <label className="campo">Tipo<select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Incidente['tipo'] })}>{(Object.keys(NOME_INCIDENTE) as Incidente['tipo'][]).map((t) => <option key={t} value={t}>{NOME_INCIDENTE[t]}</option>)}</select></label>
          <label className="campo">O que aconteceu<textarea rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
          <button onClick={criar} disabled={!f.agenteId || !f.descricao.trim()}>Registrar</button>
        </div>
      </Gaveta>
    </>
  )
}

