import { useEffect, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar } from '../lib/acessos'
import { data, somaConsumo, NOME_STATUS_CHAMADO, NOME_PRIORIDADE, COR_EQUIPE_HEX, plural } from '../lib/formato'
import { emAberto, novoChamado, passouDoPrazo, pertoDoPrazo, prazoDe, sla, COLUNAS_QUADRO } from '../lib/chamados'
import { abrirChamado, appDaFila, nomeEquipe, CATEGORIAS_EXTERNAS, EQUIPE_N1 } from '../lib/areas'
import { Aviso, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, planoPorId, dia } from '../data/seed'
import { nomeCliente, nomeSolicitante, NOME_CANAL, TagPrioridade, TagSla } from './Chamado'
import { irPara } from './Clientes'
import type { Artigo, Chamado } from '../types'

// Os chamados das equipes que atendem neste aplicativo e que a pessoa pode ver.
// As ocorrências das outras áreas ficam no aplicativo de cada uma.
function useMinhaFila() {
  const { banco } = useDados()
  const acesso = useAcesso()
  return acesso.filtrar('chamados', banco.chamados).filter((c) => appDaFila(banco, c.equipeId) === 'atendimento')
}

// ---------------------------------------------------------------------
// Painel do atendimento
// ---------------------------------------------------------------------
export function PainelAtendimento() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const [origem, setOrigem] = useState<'todos' | 'externo' | 'interno'>('todos')
  const todos = useMinhaFila().filter((c) => origem === 'todos' || c.origem === origem)
  const abertos = todos.filter(emAberto)
  const estourados = abertos.filter((c) => passouDoPrazo(c, banco.config))
  const risco = abertos.filter((c) => pertoDoPrazo(c, banco.config))
  const semDono = abertos.filter((c) => !c.responsavelId)
  const meus = abertos.filter((c) => c.responsavelId === usuario?.id)
  const avaliados = todos.filter((c) => c.avaliacao)
  const csat = avaliados.length ? avaliados.reduce((s, c) => s + (c.avaliacao ?? 0), 0) / avaliados.length : null
  const resolvidos = todos.filter((c) => c.status === 'entregue')
  const noPrazo = resolvidos.filter((c) => sla(c, banco.config).solucao === 'cumprido').length
  const esperando = origem !== 'interno' && acesso.pode('membrosclientes', 'ler') ? banco.membros.filter((m) => m.tipo === 'cliente' && m.status === 'pendente') : []
  const noLimite = origem !== 'interno' && acesso.pode('agentes', 'ler') ? banco.agentes.filter((a) => { const f = planoPorId(a.planoId)?.respostas_incluidas ?? 0; return f > 0 && somaConsumo(banco.consumo.filter((c) => c.agenteId === a.id)).respostas / f > 0.85 }) : []
  const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno' : nomeCliente(banco, id))
  const doChamado = (c: Chamado, t: string, tom: string) => ({ k: c.id, t: `${t}: ${c.titulo}`, d: `${c.numero} · ${nomeConta(c.contaId)} · ${prazoDe(c, banco.config).texto}`, tom, ir: () => abrirChamado(c.id) })

  const itens = [
    ...estourados.map((c) => doChamado(c, 'Prazo estourado', 'vermelho')),
    ...risco.map((c) => doChamado(c, 'Prazo em risco', 'ambar')),
    ...semDono.filter((c) => !estourados.includes(c) && !risco.includes(c)).map((c) => doChamado(c, 'Sem responsável', 'ambar')),
    ...esperando.map((m) => ({ k: m.id, t: `${m.nome} quer entrar no portal`, d: nomeConta(m.contaId), tom: 'azul', ir: () => irPara('atendimento/usuarios') })),
    ...noLimite.map((a) => ({ k: a.id, t: `Agente perto do limite da franquia: ${a.nome}`, d: `${nomeConta(a.contaId)} · avisar sobre excedente`, tom: 'ambar', ir: () => irPara(`atendimento/clientes/${a.contaId}`) })),
  ]

  return (
    <>
      <Cabecalho titulo="Atendimento de hoje" sub="O que precisa de atenção agora" acoes={<Segmentado rotulo="Origem" opcoes={[{ valor: 'todos', nome: 'Tudo' }, { valor: 'externo', nome: 'Clientes' }, { valor: 'interno', nome: 'Ocorrências internas' }]} valor={origem} onChange={setOrigem} />} />
      <div className="grade-indicadores">
        <Indicador rotulo="Abertos" valor={String(abertos.length)} detalhe={`${meus.length} com você`} />
        <Indicador rotulo="Prazo estourado" valor={String(estourados.length)} tom={estourados.length ? 'ruim' : 'bom'} detalhe={`${risco.length} em risco`} />
        <Indicador rotulo="Sem responsável" valor={String(semDono.length)} tom={semDono.length ? 'ruim' : undefined} />
        <Indicador rotulo="Resolvidos no prazo" valor={resolvidos.length ? `${Math.round((noPrazo / resolvidos.length) * 100)}%` : '—'} detalhe={plural(resolvidos.length, 'resolvido', 'resolvidos')} />
        <Indicador rotulo="Satisfação" valor={csat ? `${csat.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5` : '—'} detalhe={plural(avaliados.length, 'avaliação', 'avaliações')} tom={csat && csat >= 4 ? 'bom' : undefined} />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel titulo="Para resolver">
          {itens.length === 0 ? <Vazio>Tudo em dia.</Vazio> : (
            <div className="lista-acoes">
              {itens.map((i) => (
                <button key={i.k + i.t} className="linha-acao" onClick={i.ir}>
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
            {acesso.equipesDoApp('atendimento').map((e) => {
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
          <p className="mini">{acesso.equipesDoApp('atendimento').every((e) => usuario?.equipes.includes(e.id)) ? 'Você vê as filas das suas equipes.' : 'Você vê todas as filas.'} O N1 atende clientes, o Suporte Técnico recebe o que o N1 escala e entrega acesso, e a Central interna atende os colegas da LN.</p>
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
  const minhas = useMinhaFila()
  const passados = banco.chamados.filter((c) => acesso.porqueAcompanha(c) === 'passou')
  const [origem, setOrigem] = useState<'todos' | 'externo' | 'interno'>('todos')
  const [fila, setFila] = useState('')
  const [quem, setQuem] = useState<'todos' | 'meus' | 'sem' | 'passados'>('todos')
  const [modo, setModo] = useState<'quadro' | 'lista'>('lista')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const equipes = acesso.equipesDoApp('atendimento')
  // Link direto para um chamado: abre a janela por cima da lista
  useEffect(() => {
    if (!abrirId) return
    const t = setTimeout(() => abrirChamado(abrirId), 0)
    return () => clearTimeout(t)
  }, [abrirId])

  const lista = (quem === 'passados' ? passados : minhas)
    .filter((c) => origem === 'todos' || c.origem === origem)
    .filter((c) => quem === 'passados' || !fila || c.equipeId === fila)
    .filter((c) => ['todos', 'passados'].includes(quem) || (quem === 'meus' ? c.responsavelId === usuario?.id : !c.responsavelId))
    .filter((c) => (c.numero + c.titulo + c.descricao + nomeCliente(banco, c.contaId) + nomeSolicitante(banco, c) + c.categoria).toLowerCase().includes(busca.toLowerCase()))
  const ordenada = [...lista].sort((a, b) => Number(emAberto(b)) - Number(emAberto(a)) || ({ alta: 0, media: 1, baixa: 2 }[a.prioridade] - { alta: 0, media: 1, baixa: 2 }[b.prioridade]))

  return (
    <>
      <Cabecalho titulo="Fila de chamados" sub={`Você vê ${['nada', 'só os seus', 'as filas das suas equipes', 'todas as filas'][acesso.nivel('chamados', 'ler')]}`} acoes={acesso.pode('chamados', 'criar') && <button onClick={() => setNovo(true)}>Novo chamado</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar chamado, número, cliente ou categoria" />
        <Segmentado rotulo="Origem" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'externo', nome: 'Clientes' }, { valor: 'interno', nome: 'Ocorrências internas' }]} valor={origem} onChange={setOrigem} />
        {equipes.length > 1 && (
          <select value={fila} disabled={quem === 'passados'} onChange={(e) => setFila(e.target.value)} aria-label="Fila">
            <option value="">Todas as filas</option>
            {equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        )}
        <Segmentado rotulo="Responsável" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'meus', nome: 'Comigo' }, { valor: 'sem', nome: 'Sem dono' }, ...(passados.length ? [{ valor: 'passados' as const, nome: 'Que passamos adiante' }] : [])]} valor={quem} onChange={setQuem} />
        <Segmentado rotulo="Visualização" opcoes={[{ valor: 'lista', nome: 'Lista' }, { valor: 'quadro', nome: 'Quadro' }]} valor={modo} onChange={setModo} />
      </div>
      {quem === 'passados' && <Aviso>Chamados que a sua equipe já atendeu e passou para outra. Você acompanha para dar retorno ao cliente, sem mexer.</Aviso>}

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
                    <tr key={c.id} className="clicavel" onClick={() => abrirChamado(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && abrirChamado(c.id)}>
                      <td><strong>{c.titulo}</strong><div className="mini">{c.numero} · {c.categoria} · {NOME_CANAL[c.canal]}{c.origem === 'externo' ? ` · N${c.nivel}` : ''}</div></td>
                      <td>{nomeCliente(banco, c.contaId)}<div className="mini">{nomeSolicitante(banco, c)}</div></td>
                      <td>{eq ? <span className="fila-nome"><span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[eq.cor] }} />{eq.nome}</span> : '—'}</td>
                      <td><TagPrioridade p={c.prioridade} /></td>
                      <td>{c.status === 'aguardando' ? <Tag>Pausado</Tag> : emAberto(c) ? <TagSla s={!c.primeiraRespostaEm ? s.resposta : s.solucao} rotulo={!c.primeiraRespostaEm ? 'Resposta' : 'Solução'} /> : <TagSla s={s.solucao} />}</td>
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
          {COLUNAS_QUADRO.map((st) => {
            const col = lista.filter((c) => c.status === st)
            return (
              <div key={st} className="coluna">
                <h3>{NOME_STATUS_CHAMADO[st]} <span className="contagem">{col.length}</span></h3>
                {col.map((c) => {
                  const s = sla(c, banco.config)
                  return (
                    <button key={c.id} className={`ficha clicavel ${s.solucao === 'estourado' ? 'atrasado' : ''}`} onClick={() => abrirChamado(c.id)}>
                      <strong>{c.titulo}</strong>
                      <span className="mini">{c.numero} · {c.origem === 'interno' ? nomeSolicitante(banco, c) : nomeCliente(banco, c.contaId)}</span>
                      <span className="linha-tags"><Tag cor={c.origem === 'interno' ? 'rosa' : 'azul'}>{c.origem === 'interno' ? 'Interno' : 'Cliente'}</Tag><TagPrioridade p={c.prioridade} /></span>
                      {c.status === 'aguardando' ? <Tag>Prazo pausado</Tag> : emAberto(c) && <TagSla s={s.solucao} />}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
      {novo && <NovoChamadoInterno fechar={() => setNovo(false)} />}
    </>
  )
}

// Registrar um atendimento que chegou por fora do portal, ou pedir algo a outra equipe
function NovoChamadoInterno({ fechar }: { fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const contas = acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL))
  const paraCliente = acesso.equipesParaCliente()
  const paraColega = acesso.equipesParaAjuda()
  // Começa na fila da própria equipe, se ela atende aquele tipo de pedido
  const padrao = (lista: typeof paraCliente) => (lista.find((e) => usuario?.equipes.includes(e.id)) ?? lista.find((e) => e.id === EQUIPE_N1) ?? lista[0])?.id ?? ''
  const [f, setF] = useState({ contaId: '', titulo: '', descricao: '', canal: 'telefone' as Chamado['canal'], categoria: 'Dúvida', prioridade: 'media' as Chamado['prioridade'], equipeId: padrao(paraCliente) })
  const interno = f.contaId === EMPRESA_PRINCIPAL
  const filas = interno ? paraColega : paraCliente
  const assuntos = interno ? banco.equipes.find((e) => e.id === f.equipeId)?.fila?.assuntos ?? ['Outro'] : CATEGORIAS_EXTERNAS
  const comigo = !!usuario?.equipes.includes(f.equipeId)
  function criar() {
    if (!f.contaId || !f.titulo.trim() || !usuario || !f.equipeId) return
    const foi = alterar((b) => ({ ...b, chamados: [novoChamado(b, { contaId: f.contaId, titulo: f.titulo.trim(), descricao: f.descricao.trim(), tipo: interno ? 'interno' : 'suporte', origem: interno ? 'interno' : 'externo', canal: interno ? 'interno' : f.canal, categoria: f.categoria, prioridade: f.prioridade, equipeId: f.equipeId, solicitanteId: interno ? usuario.id : b.membros.find((m) => m.contaId === f.contaId && m.papel === 'admin_cliente')?.id, responsavelId: comigo ? usuario.id : undefined }), ...b.chamados] }), interno ? 'Ocorrência aberta' : 'Chamado registrado pela LN', `${f.titulo} · para ${nomeEquipe(banco, f.equipeId)}`, f.contaId)
    if (foi) fechar()
  }
  return (
    <Gaveta aberta titulo="Novo chamado" sub="Registrar um atendimento que chegou por telefone, e-mail ou WhatsApp" onFechar={fechar}>
      <div className="form-coluna">
        <label className="campo">Para quem<select value={f.contaId} onChange={(e) => { const i = e.target.value === EMPRESA_PRINCIPAL; const eq = padrao(i ? paraColega : paraCliente); setF({ ...f, contaId: e.target.value, equipeId: eq, categoria: i ? banco.equipes.find((x) => x.id === eq)?.fila?.assuntos[0] ?? 'Outro' : 'Dúvida' }) }}>
          <option value="">Escolher…</option>
          {paraColega.length > 0 && <option value={EMPRESA_PRINCIPAL}>Interno (uma área da LN)</option>}
          {paraCliente.length > 0 && contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select></label>
        <label className="campo">Assunto<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
        <label className="campo">O que aconteceu<textarea rows={4} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
        <label className="campo">Equipe que vai atender<select value={f.equipeId} onChange={(e) => setF({ ...f, equipeId: e.target.value, categoria: interno ? banco.equipes.find((x) => x.id === e.target.value)?.fila?.assuntos[0] ?? 'Outro' : f.categoria })}>{filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
        {!interno && <label className="campo">Canal<select value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value as Chamado['canal'] })}>{(['telefone', 'email', 'whatsapp', 'portal'] as const).map((x) => <option key={x} value={x}>{NOME_CANAL[x]}</option>)}</select></label>}
        <label className="campo">Categoria<select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{assuntos.map((x) => <option key={x}>{x}</option>)}</select></label>
        <div className="campo">Prioridade<Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={f.prioridade} onChange={(v) => setF({ ...f, prioridade: v })} /></div>
        <p className="mini">{comigo ? 'É da sua equipe, então já fica com você.' : f.equipeId ? `Vai para a fila de ${nomeEquipe(banco, f.equipeId)}. Alguém de lá assume.` : 'A sua equipe não pode mandar para nenhuma fila. Quem libera é o administrador, no Painel de Acessos.'}</p>
        <button onClick={criar} disabled={!f.contaId || !f.titulo.trim() || !f.equipeId}>Registrar chamado</button>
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
                <dt>Abertos agora</dt><dd>{daPri.filter(emAberto).length}</dd>
              </dl>
            </Painel>
          )
        })}
      </div>
      <Aviso>O prazo de solução para de correr enquanto o chamado está em Aguardando solicitante. Nesta maquete conta o dia inteiro; na versão real dá para contar só o horário comercial.</Aviso>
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
    const foi = alterar((b) => ({ ...b, artigos: existe ? b.artigos.map((a) => (a.id === novo.id ? novo : a)) : [novo, ...b.artigos] }), existe ? 'Artigo editado' : 'Artigo criado', novo.titulo, EMPRESA_PRINCIPAL)
    if (!foi) return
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
            {(acesso.pode('artigos', 'editar') || acesso.pode('artigos', 'apagar')) && <div className="form-linha">{acesso.pode('artigos', 'editar') && <button className="secundario" onClick={() => setEditando(artigo)}>Editar</button>}{acesso.pode('artigos', 'apagar') && <button className="perigo" onClick={() => { alterar((b) => ({ ...b, artigos: b.artigos.filter((x) => x.id !== artigo.id) }), 'Artigo apagado', artigo.titulo, EMPRESA_PRINCIPAL); setAbertoId(null) }}>Apagar</button>}</div>}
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
