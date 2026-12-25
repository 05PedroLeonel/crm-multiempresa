// A janela de um chamado ou ocorrência: conversa, ações e detalhes.
// Abre por cima de qualquer tela (painel, busca, sino, cliente). Cada botão confere o Painel de Acessos.
import { useEffect, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { data, dataHora, numero, NOME_STATUS_CHAMADO, NOME_PRIORIDADE } from '../lib/formato'
import {
  aguardarSolicitante, assumir, emAberto, ligadosA, mudarChamado, passarPara, prazoDe, proximoPasso, recusar, resolver, responderComoSolicitante, retomar, sla, trocarResponsavel,
  pedeAcesso, NOME_STATUS_PROBLEMA, type SituacaoSla,
} from '../lib/chamados'
import { abrirProblema, assuntosDe, nomeEquipe, EQUIPE_N1, EQUIPE_N2, EVENTO_CHAMADO } from '../lib/areas'
import { Aviso, Gaveta, Segmentado, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, dia } from '../data/seed'
import { EntregaAcesso } from './EntregaAcesso'
import { NovoProblema } from './Problemas'
import { irPara } from './Clientes'
import { criarDoModelo } from '../lib/operacao'
import type { Banco, Chamado } from '../types'

export const NOME_CANAL = { portal: 'Portal', whatsapp: 'WhatsApp', email: 'E-mail', telefone: 'Telefone', interno: 'Interno' } as const
const NOME_SLA: Record<SituacaoSla, string> = { ok: 'No prazo', risco: 'Em risco', estourado: 'Estourado', cumprido: 'Cumprido', perdido: 'Fora do prazo' }
const COR_SLA: Record<SituacaoSla, 'verde' | 'ambar' | 'vermelho' | 'cinza'> = { ok: 'verde', risco: 'ambar', estourado: 'vermelho', cumprido: 'verde', perdido: 'vermelho' }

export function TagSla({ s, rotulo }: { s: SituacaoSla; rotulo?: string }) {
  return <Tag cor={COR_SLA[s]}>{rotulo ? `${rotulo}: ` : ''}{NOME_SLA[s]}</Tag>
}
export const TagPrioridade = ({ p }: { p: Chamado['prioridade'] }) => <Tag cor={p === 'alta' ? 'vermelho' : p === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[p]}</Tag>
export const TagStatusChamado = ({ c }: { c: Chamado }) => <Tag cor={c.status === 'entregue' ? 'verde' : c.status === 'recusado' ? 'cinza' : c.status === 'aguardando' ? 'ambar' : 'roxo'}>{NOME_STATUS_CHAMADO[c.status]}</Tag>

export const nomeSolicitante = (b: Banco, c: Chamado) => b.membros.find((m) => m.id === c.solicitanteId)?.nome ?? '—'
export const nomeCliente = (b: Banco, id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno · LN' : b.contas.find((c) => c.id === id)?.nome ?? '')

function restante(limite: number) {
  const ms = limite - Date.now()
  const h = Math.round(Math.abs(ms) / 3600000)
  const txt = h >= 48 ? `${Math.round(h / 24)} dias` : `${h} h`
  return ms >= 0 ? `faltam ${txt}` : `passou ${txt}`
}

// Fica no fundo do sistema esperando alguém pedir para abrir um chamado.
// Assim dá para conversar e resolver sem sair do aplicativo em que a pessoa está.
export function JanelaChamado() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    const abrir = (e: Event) => setId((e as CustomEvent<string>).detail)
    const sair = () => setId(null) // mudou de tela: a janela não fica por cima
    window.addEventListener(EVENTO_CHAMADO, abrir)
    window.addEventListener('hashchange', sair)
    return () => { window.removeEventListener(EVENTO_CHAMADO, abrir); window.removeEventListener('hashchange', sair) }
  }, [])
  const chamado = banco.chamados.find((c) => c.id === id)
  const motivo = chamado && acesso.porqueAcompanha(chamado)
  if (!chamado || !motivo) return null
  const fechar = () => setId(null)
  return motivo === 'pediu' ? <ConversaSolicitante key={chamado.id} chamado={chamado} fechar={fechar} /> : <DetalheChamado key={chamado.id} chamado={chamado} fechar={fechar} />
}

export function DetalheChamado({ chamado: c, fechar }: { chamado: Chamado; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [texto, setTexto] = useState('')
  const [tipoMsg, setTipoMsg] = useState<'resposta' | 'nota'>('resposta')
  const [aba, setAba] = useState<'conversa' | 'detalhes'>('conversa')
  const [novoProblema, setNovoProblema] = useState(false)
  const motivo = acesso.porqueAcompanha(c)
  const podeEditar = acesso.pode('chamados', 'editar', c)
  const podeAtribuir = acesso.pode('chamados', 'atribuir', c)
  const vivo = emAberto(c)
  const s = sla(c, banco.config)
  const artigos = acesso.pode('artigos', 'ler') ? banco.artigos : []
  const nomeConta = nomeCliente(banco, c.contaId)
  const prox = proximoPasso(c)
  const problema = banco.problemas.find((p) => p.id === c.problemaId)
  const veProblemas = acesso.pode('problemas', 'ler')
  // Outra equipe pode estar com o problema: quem atende vê a situação e o que dizer, mas não abre
  const abreProblema = !!problema && acesso.pode('problemas', 'ler', problema)
  // Nota interna é da equipe que cuida ou já cuidou. Quem só acompanha a conta do cliente não vê.
  const veNotas = motivo === 'fila' || motivo === 'passou'
  const msgs = banco.mensagens.filter((m) => m.chamadoId === c.id && (veNotas || m.tipo !== 'nota')).sort((a, b) => a.quando.localeCompare(b.quando))
  const filas = acesso.equipesParaPassar(c)
  const pessoas = acesso.pessoasPara('chamados', c)
  const responsavel = banco.membros.find((m) => m.id === c.responsavelId)
  // Pedido de acesso: quem recebe é a pessoa do cadastro novo ou quem abriu a ocorrência
  const recebe = pedeAcesso(c) ? banco.membros.find((m) => m.id === (c.membroId ?? c.solicitanteId)) : undefined
  const entrega = !!recebe && vivo && podeEditar && acesso.pode('usuarios', 'atribuir')
  const cadastroNovo = entrega && recebe.status === 'pendente' // só fecha liberando ou recusando a pessoa

  function mudar(m: Partial<Chamado>, acao: string, detalhe = '') {
    // Projeto sob medida entregue vira anexo de contrato, agente em rascunho e implantação. No ar, só depois que o cliente aprovar
    const vira = m.status === 'entregue' && c.tipo === 'sob_medida'
    alterar((b) => {
      let nb = mudarChamado(b, c.id, m)
      if (vira) {
        const contratoId = novoId('ct')
        const conta = b.contas.find((x) => x.id === c.contaId)
        const novo = criarDoModelo(b, { contaId: c.contaId, contratoId, planoId: 'sob-medida', nome: c.titulo.slice(0, 48), autor: usuario?.nome ?? 'Sistema' })
        nb = {
          ...nb,
          contratos: [...nb.contratos, { id: contratoId, contaId: c.contaId, tipo: 'anexo', planoId: 'sob-medida', titulo: `Anexo: ${c.titulo}`, status: 'assinado', inicio: dia(0), valorMensal: c.valorMensal ?? 497, desconto: conta?.desconto ?? 0, implantacao: c.valorProjeto || undefined }],
          agentes: [...nb.agentes, novo.agente], versoes: [...nb.versoes, novo.versao], testes: [...nb.testes, ...novo.testes], implantacoes: [...nb.implantacoes, novo.implantacao],
        }
      }
      return nb
    }, acao, `${c.numero} ${c.titulo} — ${nomeConta}${detalhe ? ' · ' + detalhe : ''}`, c.contaId, 'dados', vira ? ['contratos', 'agentes', 'versoes', 'testes', 'implantacoes'] : undefined)
  }

  function enviar(aguardar = false) {
    if (!texto.trim() || !usuario) return
    let m: Partial<Chamado> = {}
    if (tipoMsg === 'resposta') {
      // Responder um chamado sem dono já é assumir
      if (!c.responsavelId && acesso.podeAssumir('chamados', c)) m = assumir(c, usuario)
      m = { ...m, primeiraRespostaEm: c.primeiraRespostaEm ?? new Date().toISOString() }
      if (aguardar) m = { ...m, ...aguardarSolicitante({ ...c, ...m }) }
    }
    const foi = alterar((b) => ({ ...mudarChamado(b, c.id, m), mensagens: [...b.mensagens, { id: novoId('ms'), chamadoId: c.id, autor: usuario.nome, tipo: tipoMsg, texto: texto.trim(), quando: new Date().toISOString() }] }),
      tipoMsg === 'nota' ? 'Nota interna' : aguardar ? 'Resposta enviada, aguardando o solicitante' : 'Resposta enviada ao solicitante', `${c.numero} ${c.titulo}`, c.contaId)
    if (foi) setTexto('')
  }

  function usarArtigo(id: string) {
    const a = banco.artigos.find((x) => x.id === id)
    if (!a) return
    setTexto((t) => (t ? t + '\n\n' : '') + a.conteudo.replace(/\\n/g, '\n'))
    // O contador de uso é do sistema, não precisa poder editar artigo
    alterar((b) => ({ ...b, artigos: b.artigos.map((x) => (x.id === id ? { ...x, usos: x.usos + 1 } : x)) }), 'Resposta pronta usada', a.titulo, c.contaId, 'dados', ['artigos'])
  }

  return (
    <Gaveta aberta titulo={c.titulo} sub={`${c.numero} · ${nomeConta} · ${nomeSolicitante(banco, c)}`} onFechar={fechar} largura={680}>
      <div className="linha-tags espaco">
        <Tag cor={c.origem === 'interno' ? 'rosa' : 'azul'}>{c.origem === 'interno' ? 'Ocorrência interna' : 'Chamado de cliente'}</Tag>
        <Tag>{c.categoria}</Tag>
        <TagStatusChamado c={c} />
        {c.origem === 'externo' && <><Tag>{NOME_CANAL[c.canal]}</Tag><Tag>N{c.nivel}</Tag></>}
        <TagPrioridade p={c.prioridade} />
        <TagSla s={s.resposta} rotulo="Resposta" />
        {c.status === 'aguardando' ? <Tag cor="cinza">Prazo pausado</Tag> : <TagSla s={s.solucao} rotulo="Solução" />}
      </div>

      {vivo && (podeEditar || podeAtribuir) && (
        <div className="barra-acoes-chamado">
          {!c.responsavelId && acesso.podeAssumir('chamados', c) && usuario && <button className="secundario" onClick={() => mudar(assumir(c, usuario), 'Assumiu o chamado')}>Assumir</button>}
          {podeEditar && (c.status === 'aguardando'
            ? <button className="secundario" onClick={() => mudar(retomar(c), 'Atendimento retomado')}>Retomar atendimento</button>
            : c.status === 'desenvolvimento' && <button className="secundario" onClick={() => mudar(aguardarSolicitante(c), 'Aguardando o solicitante')} title="O prazo para de correr até a pessoa responder">Aguardar solicitante</button>)}
          {podeEditar && prox && <button className="secundario" onClick={() => mudar({ status: prox, ...(prox === 'proposta' && c.valorProjeto === undefined ? { valorProjeto: 3000, valorMensal: 497 } : {}) }, `Chamado: ${NOME_STATUS_CHAMADO[prox]}`)}>Marcar: {NOME_STATUS_CHAMADO[prox].toLowerCase()}</button>}
          {podeAtribuir && c.origem === 'externo' && c.nivel === 1 && acesso.podeMandarPara(EQUIPE_N2, 'atribuir') && <button className="secundario" onClick={() => mudar(passarPara(banco, c, EQUIPE_N2), 'Escalado para o N2')}>Escalar para N2</button>}
          {podeAtribuir && c.origem === 'externo' && c.equipeId === EQUIPE_N2 && acesso.podeMandarPara(EQUIPE_N1, 'atribuir') && <button className="secundario" onClick={() => mudar(passarPara(banco, c, EQUIPE_N1), 'Devolvido ao N1')}>Devolver ao N1</button>}
          {podeEditar && !cadastroNovo && <button className={entrega ? 'secundario' : ''} onClick={() => mudar(resolver(c), entrega ? 'Resolvido sem mudar o acesso' : 'Chamado resolvido')}>{entrega ? 'Resolver sem mudar o acesso' : 'Resolver'}</button>}
          {podeEditar && !cadastroNovo && <button className="perigo" onClick={() => mudar(recusar(c), 'Chamado recusado')}>Recusar</button>}
        </div>
      )}
      {!podeEditar && (
        <Aviso tom="alerta">
          {motivo === 'passou' ? `A sua equipe passou este chamado para ${nomeEquipe(banco, c.equipeId)}. Você acompanha a conversa, e quem mexe é quem está com ele.`
            : motivo === 'conta' ? `É de um cliente da sua carteira. Você acompanha, e quem atende é ${nomeEquipe(banco, c.equipeId)}.`
              : 'Você pode ver este chamado, mas não mexer nele.'}
        </Aviso>
      )}
      {problema && (podeEditar || abreProblema) && problema.status !== 'resolvido' && (
        <Aviso>
          <strong>Problema conhecido:</strong> {problema.titulo} ({NOME_STATUS_PROBLEMA[problema.status].toLowerCase()}).{problema.contorno && <> Enquanto isso: {problema.contorno.charAt(0).toLowerCase() + problema.contorno.slice(1)}</>} {abreProblema ? <button className="texto" onClick={() => abrirProblema(problema.id)}>Abrir {problema.numero}</button> : <>Quem cuida é {nomeEquipe(banco, problema.equipeId)}.</>}
        </Aviso>
      )}
      {entrega && <EntregaAcesso membro={recebe} chamado={c} />}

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
          {podeEditar && vivo && (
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
                {tipoMsg === 'resposta' && c.status !== 'aguardando' && <button className="secundario" onClick={() => enviar(true)} disabled={!texto.trim()} title="Envia e para o prazo até a pessoa responder">Enviar e aguardar resposta</button>}
                <button onClick={() => enviar()} disabled={!texto.trim()}>{tipoMsg === 'nota' ? 'Salvar nota' : 'Enviar'}</button>
              </div>
            </div>
          )}
          {c.avaliacao && <Aviso tom="ok">O solicitante avaliou o atendimento com {c.avaliacao} de 5.</Aviso>}
        </>
      )}

      {aba === 'detalhes' && (
        <dl className="ficha-dados">
          <dt>Número</dt><dd>{c.numero}</dd>
          <dt>Aberto em</dt><dd>{data(c.criadoEm)}</dd>
          <dt>Prazo de resposta</dt><dd>{c.primeiraRespostaEm ? `respondido em ${dataHora(c.primeiraRespostaEm.length === 10 ? c.primeiraRespostaEm + 'T10:00:00' : c.primeiraRespostaEm)}` : restante(s.limResp)}</dd>
          <dt>Prazo de solução</dt><dd>{c.resolvidoEm ? `resolvido em ${dataHora(c.resolvidoEm.length === 10 ? c.resolvidoEm + 'T17:00:00' : c.resolvidoEm)}` : c.status === 'aguardando' ? prazoDe(c, banco.config).texto.toLowerCase() : restante(s.limSol)}</dd>
          <dt>Fila</dt>
          <dd>{podeAtribuir && vivo && filas.length > 1 ? (
            <select value={c.equipeId ?? ''} onChange={(e) => mudar(passarPara(banco, c, e.target.value), 'Chamado passou para outra equipe', `${nomeEquipe(banco, c.equipeId)} → ${nomeEquipe(banco, e.target.value)}`)} aria-label="Fila">
              {filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          ) : nomeEquipe(banco, c.equipeId)}</dd>
          {!!c.passouPor?.length && <><dt>Já passou por</dt><dd>{c.passouPor.map((e) => nomeEquipe(banco, e)).join(', ')}</dd></>}
          <dt>Responsável</dt>
          <dd>{podeAtribuir && vivo ? (
            <select value={c.responsavelId ?? ''} onChange={(e) => mudar(trocarResponsavel(c, e.target.value || undefined), 'Chamado atribuído', pessoas.find((x) => x.id === e.target.value)?.nome ?? 'ninguém')} aria-label="Responsável">
              <option value="">Ninguém</option>
              {[...pessoas, ...(responsavel && !pessoas.includes(responsavel) ? [responsavel] : [])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          ) : responsavel?.nome ?? '—'}</dd>
          <dt>Prioridade</dt>
          <dd>{podeEditar && vivo ? <Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={c.prioridade} onChange={(v) => mudar({ prioridade: v }, 'Prioridade alterada', NOME_PRIORIDADE[v])} /> : NOME_PRIORIDADE[c.prioridade]}</dd>
          <dt>Categoria</dt>
          <dd>{podeEditar && vivo ? (
            <select value={c.categoria} onChange={(e) => mudar({ categoria: e.target.value }, 'Categoria alterada', e.target.value)} aria-label="Categoria">
              {[...new Set([c.categoria, ...assuntosDe(banco, c)])].map((x) => <option key={x}>{x}</option>)}
            </select>
          ) : c.categoria}</dd>
          {veProblemas && (
            <>
              <dt>Problema</dt>
              <dd>{podeEditar && vivo ? (
                <span className="linha-campo-acao">
                  <select value={c.problemaId ?? ''} aria-label="Problema" onChange={(e) => (e.target.value === '+' ? setNovoProblema(true) : mudar({ problemaId: e.target.value || undefined }, e.target.value ? 'Ligado a um problema' : 'Desligado do problema', banco.problemas.find((p) => p.id === (e.target.value || c.problemaId))?.titulo))}>
                    <option value="">Nenhum</option>
                    {banco.problemas.filter((p) => p.id === c.problemaId || (p.status !== 'resolvido' && acesso.pode('problemas', 'ler', p))).map((p) => <option key={p.id} value={p.id}>{p.numero} {p.titulo} ({ligadosA(banco, p.id).length})</option>)}
                    {acesso.pode('problemas', 'criar') && <option value="+">+ Novo problema com este chamado…</option>}
                  </select>
                </span>
              ) : !problema ? '—' : abreProblema ? <button className="link" onClick={() => abrirProblema(problema.id)}>{problema.numero} {problema.titulo}</button> : `${problema.numero} ${problema.titulo}`}</dd>
            </>
          )}
          {c.valorProjeto !== undefined && <><dt>Proposta</dt><dd>R$ {numero(c.valorProjeto)} + R$ {numero(c.valorMensal ?? 0)}/mês</dd></>}
          {c.origem === 'externo' && <><dt>Cliente</dt><dd>{acesso.temApp('atendimento') && acesso.pode('contas', 'ler') ? <button className="link" onClick={() => { fechar(); irPara(`atendimento/clientes/${c.contaId}`) }}>Abrir {nomeConta}</button> : nomeConta}</dd></>}
        </dl>
      )}
      {novoProblema && <NovoProblema chamado={c} fechar={() => setNovoProblema(false)} />}
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// O lado de quem pediu: o cliente no portal e o colega na Central de ajuda.
// Não mostra nota interna nem quem mais está na fila.
// ---------------------------------------------------------------------
export const statusParaQuemPediu = (c: Chamado) => (c.status === 'aguardando' ? 'Aguardando sua resposta' : NOME_STATUS_CHAMADO[c.status])

export function ConversaSolicitante({ chamado: c, fechar }: { chamado: Chamado; fechar: () => void }) {
  const { banco, usuario, alterar, espiando } = useDados()
  const [texto, setTexto] = useState('')
  const msgs = banco.mensagens.filter((m) => m.chamadoId === c.id && m.tipo !== 'nota').sort((a, b) => a.quando.localeCompare(b.quando))
  const responsavel = banco.membros.find((m) => m.id === c.responsavelId)
  const minha = c.solicitanteId === usuario?.id
  function responder() {
    if (!usuario || !texto.trim()) return
    if (alterar((b) => responderComoSolicitante(b, c, usuario, texto.trim()), 'Solicitante respondeu', `${c.numero} ${c.titulo}`, c.contaId)) setTexto('')
  }
  const avaliar = (n: number) => alterar((b) => mudarChamado(b, c.id, { avaliacao: n }), 'Atendimento avaliado', `${c.titulo}: ${n}/5`, c.contaId)
  return (
    <Gaveta aberta titulo={c.titulo} sub={`${c.numero} · ${statusParaQuemPediu(c)}${responsavel && emAberto(c) ? ` · com ${responsavel.nome}` : ''}`} onFechar={fechar}>
      {c.status === 'aguardando' && <Aviso tom="alerta">Falta a sua resposta para continuar. Escreva aqui embaixo.</Aviso>}
      <div className="conversa">
        <div className="msg cliente"><div className="msg-topo"><strong>{minha ? 'Você' : nomeSolicitante(banco, c)}</strong><span className="mini">{data(c.criadoEm)}</span></div><p>{c.descricao || c.titulo}</p></div>
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.tipo === 'cliente' ? 'cliente' : 'resposta'}`}><div className="msg-topo"><strong>{m.autor}</strong><span className="mini">{dataHora(m.quando)}</span></div><p>{m.texto}</p></div>
        ))}
      </div>
      {espiando ? null : emAberto(c) ? (
        <div className="compositor">
          <textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva para quem está atendendo" aria-label="Sua mensagem" />
          <button disabled={!texto.trim()} onClick={responder}>Enviar</button>
        </div>
      ) : c.status === 'entregue' && minha ? (
        <div className="avaliacao">
          <span>{c.avaliacao ? 'Sua avaliação:' : 'Como foi o atendimento?'}</span>
          <div className="estrelas">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`estrela ${(c.avaliacao ?? 0) >= n ? 'cheia' : ''}`} aria-label={`${n} de 5`} onClick={() => avaliar(n)}>★</button>)}
          </div>
        </div>
      ) : <Vazio>Encerrado.</Vazio>}
    </Gaveta>
  )
}
