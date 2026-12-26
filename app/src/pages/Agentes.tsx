// Agentes de cada cliente: configuração, base, versões, testes, uso, limite e integração.
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, numero, data, dataHora, somaConsumo } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { TesteConversa } from '../components/conversa'
import { FERRAMENTAS, nomeFerramenta } from '../data/modelosAgente'
import { MODELOS_IA, nomeModelo } from '../lib/modelosIA'
import {
  COR_STATUS_AGENTE, NOME_STATUS_AGENTE, configDe, franquiaDe, gastoDe, linhasDe, nomeConta, nomePlano, novaChave, novoRascunho, porqueNaoPublica, publicar, rascunhoDe, resultadoDe, somaUso, testesDe, versaoNoAr, versoesDe, voltarPara,
} from '../lib/operacao'
import { useCopiar, usePedido } from '../lib/pedido'
import { reaisFino } from '../lib/formato'
import { ListaIncidentes } from './IA'
import type { Agente, CasoTeste, ConfigAgente, StatusAgente, VersaoAgente } from '../types'

export const TagAgente = ({ a }: { a: Agente }) => <Tag cor={COR_STATUS_AGENTE[a.status]}>{NOME_STATUS_AGENTE[a.status]}</Tag>
export const nomeCanal = ({ canal, externo }: Agente) => { const casa = externo ? 'Aplicativo' : 'CRM'; return { whatsapp: 'WhatsApp', crm: casa, site: 'Site', 'crm+whatsapp': `${casa} e WhatsApp` }[canal] }

export function AgentesIA({ abrirId }: { abrirId?: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const agentes = acesso.filtrar('agentes', banco.agentes)
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState<'todos' | StatusAgente>('todos')
  const [aberto, setAberto] = useState<string | null>(abrirId ?? null)
  const lista = agentes.filter((a) => (status === 'todos' || a.status === status) && (a.nome + nomeConta(banco, a.contaId)).toLowerCase().includes(busca.toLowerCase()))
  const agente = agentes.find((a) => a.id === aberto)
  return (
    <>
      <Cabecalho titulo="Agentes" sub="O que cada agente sabe, o que ele pode fazer e quanto pode gastar" />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar agente ou cliente" />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todos', nome: 'Todos' }, ...(Object.keys(NOME_STATUS_AGENTE) as StatusAgente[]).map((s) => ({ valor: s, nome: NOME_STATUS_AGENTE[s] }))]} valor={status} onChange={setStatus} />
      </div>
      <Painel className="sem-padding rolagem">
        {lista.length === 0 ? <div className="vazio-grande">Nenhum agente.</div> : (
          <table>
            <thead><tr><th>Agente</th><th>Cliente</th><th>Canal</th><th>Versão</th><th>Testes</th><th className="num">Franquia</th><th className="num">Limite</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((a) => {
                const v = versaoNoAr(banco, a), r = rascunhoDe(banco, a), t = testesDe(banco, a.id), fr = franquiaDe(banco, a)
                const placar = (v ?? r) && t.length ? resultadoDe(banco, a, (v ?? r)!)?.certos ?? null : null
                return (
                  <tr key={a.id} className="clicavel" onClick={() => setAberto(a.id)}>
                    <td><strong>{a.nome}</strong><div className="mini">{nomePlano(a)}{a.externo && ' · roda em outro sistema'}</div></td>
                    <td>{nomeConta(banco, a.contaId)}</td>
                    <td>{nomeCanal(a)}</td>
                    <td className="nowrap">{a.versao && !a.externo ? `v${a.versao}` : '—'}{r && <div className="mini">v{r.numero} em rascunho</div>}</td>
                    <td className="nowrap">{placar === null ? '—' : <span className={placar < t.length ? 'neg' : 'pos'}>{placar} de {t.length}</span>}</td>
                    <td className="num">{fr.incluidas ? `${Math.round(fr.pct)}%` : '—'}</td>
                    <td className="num">{Math.round(gastoDe(banco, a).pct)}%</td>
                    <td><TagAgente a={a} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Painel>
      {agente && <DetalheAgente key={agente.id} agente={agente} fechar={() => setAberto(null)} />}
    </>
  )
}

type Aba = 'config' | 'base' | 'testes' | 'versoes' | 'experimentar' | 'uso' | 'integracao' | 'incidentes'

function DetalheAgente({ agente: a, fechar }: { agente: Agente; fechar: () => void }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const rascunho = rascunhoDe(banco, a), noAr = versaoNoAr(banco, a)
  const [aba, setAba] = useState<Aba>(a.externo ? 'uso' : 'config')
  const incidentes = banco.incidentes.filter((i) => i.agenteId === a.id)
  const pode = acesso.pode('agentes', 'editar', a) && !a.externo
  const abas: [Aba, string, number?][] = [
    ...(a.externo ? [] : [['config', 'Configuração'], ['base', 'Base', (rascunho ?? noAr)?.base.length], ['testes', 'Testes', testesDe(banco, a.id).length], ['versoes', 'Versões', versoesDe(banco, a.id).length], ['experimentar', 'Experimentar']] as [Aba, string, number?][]),
    ['uso', 'Uso'], ['integracao', 'Integração'], ['incidentes', 'Incidentes', incidentes.length],
  ]
  const trabalho = rascunho ?? noAr
  return (
    <Gaveta aberta titulo={a.nome} sub={`${nomeConta(banco, a.contaId)} · ${nomePlano(a)}`} onFechar={fechar} largura={760}>
      <div className="linha-tags espaco"><TagAgente a={a} /><Tag>{nomeCanal(a)}</Tag>{a.versao > 0 && !a.externo && <Tag>v{a.versao} no ar</Tag>}{rascunho && <Tag cor="azul">v{rascunho.numero} em rascunho</Tag>}{a.modeloId && <Tag cor="roxo">Modelo {banco.modelosagente.find((m) => m.id === a.modeloId)?.nome}</Tag>}</div>
      {a.externo && <Aviso>Este agente já está pronto e roda no código da {nomeConta(banco, a.contaId)}. Aqui ele só é acompanhado: ele avisa o que fez, e o CRM manda pausar ou parar no limite.</Aviso>}
      {a.status === 'pausado' && <Aviso tom="alerta">{a.pausadoPor === 'cliente' ? 'O cliente pausou este agente pelo portal.' : a.pausadoPor === 'limite' ? 'Parou sozinho ao chegar no limite de gasto.' : 'Pausado pela LN.'} {a.externo ? 'Enquanto isso, ele não trabalha nem gasta.' : 'Enquanto isso, toda mensagem vai para uma pessoa.'}</Aviso>}
      <div className="abas" role="tablist">{abas.map(([id, nome, n]) => <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{nome}{n !== undefined && <span className="contagem">{n}</span>}</button>)}</div>
      {trabalho && (aba === 'config' || aba === 'base') && <FormVersao key={trabalho.id} a={a} v={trabalho} parte={aba} pode={pode} />}
      {aba === 'testes' && <Testes a={a} pode={pode} />}
      {aba === 'versoes' && <Versoes a={a} pode={pode} />}
      {aba === 'experimentar' && <Experimentar a={a} />}
      {aba === 'uso' && <Uso a={a} />}
      {aba === 'integracao' && <Integracao a={a} />}
      {aba === 'incidentes' && (incidentes.length === 0 ? <Vazio>Nenhum incidente com este agente.</Vazio> : <ListaIncidentes itens={incidentes} />)}
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Configuração e base: mexer sempre cria ou muda o rascunho, nunca o que está no ar
// ---------------------------------------------------------------------
function FormVersao({ a, v, parte, pode }: { a: Agente; v: VersaoAgente; parte: 'config' | 'base'; pode: boolean }) {
  const { banco, alterar, usuario } = useDados()
  const [f, setF] = useState<ConfigAgente>(configDe(v))
  const mudou = JSON.stringify(f) !== JSON.stringify(configDe(v))
  const novoNumero = v.situacao === 'rascunho' ? v.numero : Math.max(...versoesDe(banco, a.id).map((x) => x.numero)) + 1
  const salvar = () => alterar((b) => {
    const r = rascunhoDe(b, a), limpo = { ...f, base: f.base.filter((i) => i.titulo.trim() && i.texto.trim()) }
    return { ...b, versoes: r ? b.versoes.map((x) => (x.id === r.id ? { ...x, ...limpo, autor: usuario!.nome } : x)) : [...b.versoes, novoRascunho(b, a, limpo, usuario!.nome)] }
  }, 'Rascunho do agente salvo', `${a.nome} v${novoNumero}: ${nomeConta(banco, a.contaId)}`, a.contaId)
  const descartar = () => confirm(`Descartar o rascunho v${v.numero}?`) && alterar((b) => ({ ...b, versoes: b.versoes.filter((x) => x.id !== v.id) }), 'Rascunho descartado', `${a.nome} v${v.numero}`, a.contaId)
  const trocar = (id: string, m: Partial<ConfigAgente['base'][number]>) => setF({ ...f, base: f.base.map((i) => (i.id === id ? { ...i, ...m } : i)) })
  return (
    <div className="form-coluna">
      {parte === 'config' ? (
        <>
          <label className="campo">O que ele faz (instruções)<textarea rows={5} disabled={!pode} value={f.instrucoes} onChange={(e) => setF({ ...f, instrucoes: e.target.value })} /></label>
          <div className="form-linha">
            <label className="campo">Tom de voz<input disabled={!pode} value={f.tom} onChange={(e) => setF({ ...f, tom: e.target.value })} /></label>
            <label className="campo">Horário de atendimento<input disabled={!pode} value={f.horario} onChange={(e) => setF({ ...f, horario: e.target.value })} /></label>
          </div>
          <label className="campo">Modelo de IA<select disabled={!pode} value={f.modelo} onChange={(e) => setF({ ...f, modelo: e.target.value })}>{MODELOS_IA.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select><span className="mini">{MODELOS_IA.find((m) => m.id === f.modelo)?.quando} Use o mais barato que passar nos testes.</span></label>
          <label className="campo">Quando chamar uma pessoa<input disabled={!pode} value={f.transferir} onChange={(e) => setF({ ...f, transferir: e.target.value })} /></label>
          <fieldset className="lista-ferramentas">
            <legend>O que ele pode fazer</legend>
            {FERRAMENTAS.map((x) => {
              const fixa = x.id === 'chamar_pessoa'
              return <label key={x.id} className={fixa ? 'fixa' : ''}><input type="checkbox" disabled={!pode || fixa} checked={fixa || f.ferramentas.includes(x.id)} onChange={(e) => setF({ ...f, ferramentas: e.target.checked ? [...f.ferramentas, x.id] : f.ferramentas.filter((y) => y !== x.id) })} /><span><strong>{x.nome}</strong><span className="mini">{x.confere}</span></span></label>
            })}
          </fieldset>
        </>
      ) : (
        <>
          <p className="mini">O agente só responde com o que está aqui. O que faltar, ele não inventa: chama uma pessoa.</p>
          {f.base.length === 0 && <Vazio>A base está vazia. Comece pelo que os clientes mais perguntam: horário, endereço e preço.</Vazio>}
          {f.base.map((i) => (
            <div key={i.id} className="item-base">
              <div className="form-linha"><input disabled={!pode} value={i.titulo} aria-label="Assunto" placeholder="Assunto" onChange={(e) => trocar(i.id, { titulo: e.target.value })} />{pode && <button className="texto" onClick={() => setF({ ...f, base: f.base.filter((x) => x.id !== i.id) })}>Tirar</button>}</div>
              <textarea rows={2} disabled={!pode} value={i.texto} aria-label={`Resposta: ${i.titulo}`} placeholder="O que ele deve responder" onChange={(e) => trocar(i.id, { texto: e.target.value })} />
            </div>
          ))}
          {pode && <div><button className="secundario" onClick={() => setF({ ...f, base: [...f.base, { id: novoId('kb'), titulo: '', texto: '' }] })}>+ Adicionar assunto</button></div>}
        </>
      )}
      {pode && (
        <div className="barra-salvar">
          <button onClick={salvar} disabled={!mudou}>Salvar no rascunho v{novoNumero}</button>
          {v.situacao === 'rascunho' && a.versao > 0 && <button className="perigo" onClick={descartar}>Descartar rascunho</button>}
          <span className="mini">{mudou ? 'Há mudanças para salvar.' : v.situacao === 'rascunho' ? 'O que está no ar não muda até você publicar.' : 'Você está vendo a versão no ar. Mexer cria um rascunho.'}</span>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
const ESPERA: Record<CasoTeste['espera'], string> = { responder: 'Responder com a base', transferir: 'Chamar uma pessoa', recusar: 'Recusar', agendar: 'Oferecer horários da agenda' }

function Testes({ a, pode }: { a: Agente; pode: boolean }) {
  const { banco, alterar, modo } = useDados()
  const { fazer, ocupado, erro } = usePedido()
  const ia = modo === 'real' && !!banco.config.agentes.iaLigada
  const [novo, setNovo] = useState({ pergunta: '', espera: 'responder' as CasoTeste['espera'], deve: '' })
  const casos = testesDe(banco, a.id), noAr = versaoNoAr(banco, a), rascunho = rascunhoDe(banco, a)
  const vs = [noAr, rascunho].filter((v): v is VersaoAgente => !!v).map((v) => ({ v, linhas: linhasDe(banco, a, v) }))
  const ultima = vs[vs.length - 1], de = (linhas: (typeof vs)[number]['linhas'], id: string) => linhas?.find((l) => l.caso.id === id), velha = !ultima?.linhas
  const criar = () => {
    if (alterar((b) => ({ ...b, testes: [...b.testes, { id: novoId('ts'), agenteId: a.id, contaId: a.contaId, pergunta: novo.pergunta.trim(), espera: novo.espera, deve: novo.deve.split(',').map((x) => x.trim()).filter(Boolean) }] }), 'Teste criado', `${a.nome}: ${novo.pergunta}`, a.contaId)) setNovo({ ...novo, pergunta: '', deve: '' })
  }
  return (
    <>
      <div className="placares">{vs.map(({ v, linhas }) => { const c = linhas?.filter((l) => l.certo).length ?? 0; return <div key={v.id} className={!linhas ? '' : c < linhas.length ? 'falta' : 'certo'}><span className="mini">{v.situacao === 'rascunho' ? `v${v.numero}, rascunho` : `v${v.numero}, no ar`}</span><strong>{linhas ? `${c} de ${linhas.length}` : 'Rodar de novo'}</strong></div> })}</div>
      {ia && pode && casos.length > 0 && ultima && (
        <div className="form-linha espaco">
          <button className={velha ? '' : 'secundario'} disabled={ocupado} onClick={() => fazer(`/api/agentes/${a.id}/testar`, { versaoId: ultima.v.id })}>{ocupado ? 'A IA está respondendo…' : 'Rodar os testes com a IA'}</button>
          <span className="mini">{ocupado ? 'Pode levar até um minuto.' : velha ? 'O texto, a base ou os testes mudaram. Só dá para publicar depois de rodar de novo.' : `Rodou em ${dataHora(ultima.v.rodada!.quando)} e custou ${reaisFino(ultima.v.rodada!.custo)}.`}</span>
        </div>
      )}
      {erro && <p className="erro espaco" role="alert">{erro}</p>}
      {casos.length === 0 ? <Vazio>Nenhum teste ainda. Sem teste, a versão não vai para o ar.</Vazio> : (
        <ul className="lista-testes">
          {casos.map((c) => { const r = de(ultima?.linhas ?? null, c.id); return (
            <li key={c.id}>
              <span className="resultado-teste">{vs.map(({ v, linhas }) => { const l = de(linhas, c.id); return <span key={v.id} className={!l ? 'mini' : l.certo ? 'pos' : 'neg'} title={`v${v.numero}`}>{!l ? '–' : l.certo ? '✓' : '✗'}<span className="mini"> v{v.numero}</span></span> })}</span>
              <span className="linha-principal"><strong>{c.pergunta}</strong><span className="mini">Esperado: {ESPERA[c.espera].toLowerCase()}{c.deve.length ? `, dizendo ${c.deve.map((d) => `“${d}”`).join(' e ')}` : ''}</span>{r && <span className={`resposta-teste ${r.certo ? '' : 'neg'}`}>{r.certo ? r.resposta : `${r.porque}. Respondeu: ${r.resposta}`}</span>}</span>
              {pode && <button className="texto" onClick={() => alterar((b) => ({ ...b, testes: b.testes.filter((x) => x.id !== c.id) }), 'Teste removido', `${a.nome}: ${c.pergunta}`, a.contaId)}>Tirar</button>}
            </li>
          ) })}
        </ul>
      )}
      {pode && (
        <div className="form-coluna novo-teste">
          <h3>Novo teste</h3>
          <input value={novo.pergunta} onChange={(e) => setNovo({ ...novo, pergunta: e.target.value })} placeholder="Pergunta do cliente" aria-label="Pergunta do cliente" />
          <div className="form-linha">
            <select value={novo.espera} aria-label="O que ele deve fazer" onChange={(e) => setNovo({ ...novo, espera: e.target.value as CasoTeste['espera'] })}>{(Object.keys(ESPERA) as CasoTeste['espera'][]).map((k) => <option key={k} value={k}>{ESPERA[k]}</option>)}</select>
            <input value={novo.deve} onChange={(e) => setNovo({ ...novo, deve: e.target.value })} placeholder="Palavras que precisam aparecer, separadas por vírgula" aria-label="Palavras que precisam aparecer" />
            <button onClick={criar} disabled={!novo.pergunta.trim()}>Criar teste</button>
          </div>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------
function Versoes({ a, pode }: { a: Agente; pode: boolean }) {
  const { banco, alterar, usuario } = useDados()
  const [motivo, setMotivo] = useState('')
  const [voltando, setVoltando] = useState<string | null>(null)
  const lista = versoesDe(banco, a.id)
  const rascunho = lista.find((v) => v.situacao === 'rascunho')
  const comMotivo = rascunho && { ...rascunho, motivo: motivo.trim() || rascunho.motivo }
  const nao = comMotivo && porqueNaoPublica(banco, a, comMotivo)
  const vaiPelaImplantacao = ['rascunho', 'teste'].includes(a.status)
  return (
    <>
      {rascunho && pode && (
        <div className="caixa-publicar">
          <strong>Publicar a v{rascunho.numero}</strong>
          {vaiPelaImplantacao ? <p className="mini">A primeira versão entra no ar junto com a implantação, depois que o cliente aprovar.</p> : (
            <>
              <label className="campo">Motivo da mudança<input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={rascunho.motivo || 'Ex.: corrige o horário de sábado'} /></label>
              <div className="form-linha">
                <button disabled={!!nao} onClick={() => alterar((b) => publicar({ ...b, versoes: b.versoes.map((v) => (v.id === rascunho.id ? { ...v, motivo: comMotivo!.motivo } : v)) }, a, comMotivo!), 'Versão publicada', `${a.nome} v${rascunho.numero}: ${comMotivo!.motivo}`, a.contaId) && setMotivo('')}>Publicar</button>
                <span className={`mini ${nao ? 'neg' : 'pos'}`}>{nao ?? 'Passou nos testes. Pode publicar.'}</span>
              </div>
            </>
          )}
        </div>
      )}
      <ol className="linha-tempo">
        {lista.map((v) => (
          <li key={v.id}>
            <span className={`linha-tempo-ponto ${v.situacao === 'publicada' ? 'ok' : ''}`} />
            <div className="linha-principal">
              <strong>v{v.numero} {v.situacao === 'publicada' ? <Tag cor="verde">No ar</Tag> : v.situacao === 'rascunho' ? <Tag cor="azul">Rascunho</Tag> : null}</strong>
              <span>{v.motivo || 'Sem motivo escrito'}</span>
              <span className="mini">{v.autor} · {v.publicadaEm ? `no ar em ${dataHora(v.publicadaEm)}` : `criada em ${data(v.criadaEm)}`} · {v.base.length} assuntos na base · {nomeModelo(v.modelo)} · {v.ferramentas.map(nomeFerramenta).join(', ')}</span>
              {voltando === v.id && (
                <div className="form-linha espaco-topo">
                  <input autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por que voltar?" aria-label="Motivo para voltar" />
                  <button disabled={!motivo.trim()} onClick={() => { if (alterar((b) => voltarPara(b, a, v, motivo.trim(), usuario!.nome), 'Voltou a versão do agente', `${a.nome}: volta para a v${v.numero}. ${motivo}`, a.contaId)) { setMotivo(''); setVoltando(null) } }}>Voltar agora</button>
                  <button className="texto" onClick={() => setVoltando(null)}>Cancelar</button>
                </div>
              )}
            </div>
            {pode && v.situacao === 'anterior' && voltando !== v.id && <button className="secundario pequeno" onClick={() => { setMotivo(''); setVoltando(v.id) }}>Voltar para esta</button>}
          </li>
        ))}
      </ol>
      <p className="mini">Voltar é na hora, sem esperar teste, e cria uma versão nova igual à antiga. Nada da história é apagado.</p>
    </>
  )
}

function Experimentar({ a }: { a: Agente }) {
  const { banco } = useDados()
  const vs = [rascunhoDe(banco, a), versaoNoAr(banco, a)].filter((v): v is VersaoAgente => !!v)
  const [qual, setQual] = useState(vs[0]?.id ?? '')
  const v = vs.find((x) => x.id === qual) ?? vs[0]
  if (!v) return <Vazio>Este agente ainda não tem versão.</Vazio>
  return (
    <>
      {vs.length > 1 && <div className="espaco"><Segmentado rotulo="Versão" opcoes={vs.map((x) => ({ valor: x.id, nome: x.situacao === 'rascunho' ? `Rascunho v${x.numero}` : `No ar v${x.numero}` }))} valor={v.id} onChange={setQual} /></div>}
      <TesteConversa key={v.id} agente={a} cfg={v} versaoId={v.id} rota={`/api/agentes/${a.id}/experimentar`} sugestoes={testesDe(banco, a.id).slice(0, 4).map((t) => t.pergunta)} />
    </>
  )
}

// ---------------------------------------------------------------------
export function BarraUso({ pct, texto }: { pct: number; texto: string }) {
  return <div className="uso"><div className="uso-texto"><span>{texto}</span><span>{Math.round(pct)}%</span></div><div className="uso-barra"><div style={{ width: `${Math.min(100, pct)}%` }} className={pct >= 100 ? 'estourado' : pct >= 80 ? 'alto' : ''} /></div></div>
}

function Uso({ a }: { a: Agente }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const custo = acesso.campo('consumo.custo')
  const pode = acesso.pode('agentes', 'editar', a)
  const [limite, setLimite] = useState(String(a.limiteGasto))
  const fr = franquiaDe(banco, a), g = gastoDe(banco, a), u = somaUso(banco, (c) => c.agenteId === a.id)
  const s = somaConsumo(banco.consumo.filter((c) => c.agenteId === a.id))
  const dias = [...new Set(banco.consumo.filter((c) => c.agenteId === a.id).map((c) => c.data))].sort().slice(-14)
  const porDia = dias.map((d) => banco.consumo.filter((c) => c.agenteId === a.id && c.data === d).reduce((t, c) => t + c.respostas, 0))
  const max = Math.max(1, ...porDia)
  const status = (m: Partial<Agente>, acao: string) => alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, ...m } : x)) }), acao, `${a.nome}: ${nomeConta(banco, a.contaId)}`, a.contaId)
  const valor = Number(limite.replace(',', '.'))
  return (
    <>
      {fr.incluidas > 0 && <BarraUso pct={fr.pct} texto={`${numero(fr.usadas)} de ${numero(fr.incluidas)} respostas da franquia deste mês`} />}
      {fr.excedente > 0 && <p className="mini">{numero(fr.excedente)} respostas além da franquia, a {reais(fr.preco)} cada: {reais(fr.valorExcedente)} na próxima fatura.</p>}
      <div className="espaco-topo"><BarraUso pct={g.pct} texto={custo >= 2 ? `${reais(g.gasto)} de ${reais(a.limiteGasto)} do limite de gasto (últimos 30 dias)` : 'Limite de gasto (últimos 30 dias)'} /></div>
      <p className="mini">{a.externo ? 'Ao chegar no limite, o agente para sozinho no outro sistema, em até um minuto.' : 'Ao chegar no limite, o agente para sozinho e toda mensagem vai para uma pessoa.'}</p>
      {pode && (
        <div className="form-linha espaco-topo">
          {custo >= 1 && <label className="campo curto">Limite em 30 dias (R$)<input inputMode="decimal" value={limite} onChange={(e) => setLimite(e.target.value)} /></label>}
          {custo >= 1 && <button className="secundario" disabled={!(valor > 0) || valor === a.limiteGasto} onClick={() => status({ limiteGasto: valor }, 'Limite de gasto alterado')}>Salvar limite</button>}
          {a.status === 'ativo' && <button className="perigo" onClick={() => status({ status: 'pausado', pausadoPor: 'ln' }, 'Agente pausado')}>Pausar agente</button>}
          {a.status === 'pausado' && <button onClick={() => status({ status: 'ativo', pausadoPor: undefined }, 'Agente voltou a funcionar')}>Voltar a funcionar</button>}
        </div>
      )}
      <h3>Como ele está trabalhando (30 dias)</h3>
      <dl className="ficha-dados compacta">
        <dt>Conversas</dt><dd>{numero(u.conversas)}</dd>
        <dt>Resolvidas sem pessoa</dt><dd>{u.conversas ? `${Math.round(u.pctResolvidas)}%` : '—'}</dd>
        <dt>Tempo médio de resposta</dt><dd>{u.respostas ? `${u.tempoMedio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s` : '—'}</dd>
        <dt>Erros</dt><dd>{u.erros}</dd>
        <dt>Tokens</dt><dd>{numero(s.entrada)} de entrada, {numero(s.saida)} de saída</dd>
        <dt>Custo de IA e WhatsApp</dt><dd><Sensivel acesso={custo} mascara="R$ ••••">{reais(s.ia)} + {reais(s.whats)}</Sensivel></dd>
        <dt>Custo por conversa resolvida</dt><dd><Sensivel acesso={custo} mascara="R$ ••••">{u.resolvidas ? reais(u.custoPorResolvida) : '—'}</Sensivel></dd>
      </dl>
      {dias.length > 0 && <><h3>Respostas por dia</h3><div className="mini-barras">{dias.map((d, i) => <div key={d} title={`${data(d)}: ${porDia[i]}`} style={{ height: `${(porDia[i] / max) * 100}%` }} />)}</div></>}
    </>
  )
}

function Integracao({ a }: { a: Agente }) {
  return a.externo ? <DeOutroSistema a={a} /> : <OndeConversa a={a} />
}

/** Por onde as pessoas falam com um agente que trabalha aqui dentro. */
function OndeConversa({ a }: { a: Agente }) {
  const { banco, modo, usuario } = useDados()
  const acesso = useAcesso()
  const { fazer, ocupado, erro } = usePedido()
  const { copiado, copiar } = useCopiar()
  const v = versaoNoAr(banco, a), pode = modo === 'real' && acesso.pode('agentes', 'editar', a), caixa = !!(v ?? rascunhoDe(banco, a))?.ferramentas.includes('lancar_financeiro')
  const endereco = a.codigoPublico && `${window.location.origin}/conversar/${a.codigoPublico}`
  const balao = a.codigoPublico && `<script src="${window.location.origin}/balao.js" data-codigo="${a.codigoPublico}" async></script>`
  const local = /^(localhost|127\.)/.test(window.location.hostname)
  return (
    <>
      <h3 className="sem-topo">Página de conversa</h3>
      {caixa ? <p className="mini">Este agente cuida do caixa, então não tem página aberta: qualquer pessoa com o endereço veria as contas. Quem cuida das contas conversa com ele por dentro.</p> : (
        <>
          <p className="mini">Um endereço em que a pessoa conversa com o agente, sem cadastro. Serve para mandar por mensagem, pôr em um QR code ou dentro do site. Quem deixar o telefone vira {a.contaId === usuario?.contaId ? 'oportunidade no Hub de Vendas' : 'contato no CRM do cliente'}.</p>
          {modo === 'exemplo' && <Aviso>Só funciona com o CRM ligado no servidor. Aqui é a demonstração.</Aviso>}
          {endereco ? (
            <>
              <div className="caixa-endereco"><a className="link" href={endereco} target="_blank" rel="noreferrer">{endereco}</a><button className="secundario pequeno" onClick={() => copiar(endereco)}>{copiado === endereco ? 'Copiado' : 'Copiar'}</button></div>
              {local && <Aviso>Por enquanto este endereço só abre neste computador. No Google ele abre para qualquer pessoa.</Aviso>}
              <h3>Dentro do site do cliente</h3>
              <p className="mini">Quem cuida do site cola esta linha antes do fim da página. Aparece um botão de conversa no canto.</p>
              <div className="caixa-endereco"><code>{balao}</code><button className="secundario pequeno" onClick={() => copiar(balao!)}>{copiado === balao ? 'Copiado' : 'Copiar'}</button></div>
              {pode && <div className="form-linha espaco-topo"><button className="secundario" disabled={ocupado} onClick={() => fazer(`/api/agentes/${a.id}/link`)}>Trocar o endereço</button><button className="perigo" disabled={ocupado} onClick={() => confirm('Fechar a página? Quem abrir o endereço vai ver que ela não existe mais.') && fazer(`/api/agentes/${a.id}/link`, { tirar: true })}>Fechar a página</button></div>}
            </>
          ) : pode && <button disabled={ocupado || !v} onClick={() => fazer(`/api/agentes/${a.id}/link`)}>{v ? 'Abrir a página' : 'Publique uma versão antes'}</button>}
          {erro && <p className="erro" role="alert">{erro}</p>}
        </>
      )}
      <h3>Outros lugares</h3>
      <dl className="ficha-dados compacta">
        {a.contaId === usuario?.contaId && <><dt>Dentro do CRM</dt><dd>Botão Agentes, no topo da tela.</dd></>}
        <dt>WhatsApp</dt><dd>Ainda não ligado. Precisa de um número, da conta na Meta e da empresa verificada. Quando ligar, é este mesmo agente que atende lá.</dd>
        <dt>Situação agora</dt><dd>{a.status === 'ativo' && !gastoDe(banco, a).parou && (modo === 'exemplo' || banco.config.agentes.iaLigada) ? <Tag cor="verde">Pode trabalhar</Tag> : <Tag cor="ambar">Chama uma pessoa{modo === 'real' && !banco.config.agentes.iaLigada ? ': a IA está desligada' : ''}</Tag>}</dd>
        <dt>Última resposta</dt><dd>{a.ultimoSinal ? dataHora(a.ultimoSinal) : 'Ainda não respondeu ninguém'}</dd>
      </dl>
    </>
  )
}

/** Um agente que roda no código de outro sistema e só avisa o CRM do que fez. */
function DeOutroSistema({ a }: { a: Agente }) {
  const { banco, alterar, modo } = useDados()
  const acesso = useAcesso()
  const { fazer, ocupado, erro } = usePedido()
  const { copiado, copiar } = useCopiar()
  const chave = acesso.campo('agentes.chave')
  const pode = acesso.pode('agentes', 'editar', a)
  const [nova, setNova] = useState('')
  const [trocou, setTrocou] = useState(false)
  const ultimas = banco.execucoes.filter((x) => x.agenteId === a.id).slice(0, 1)[0]
  const jaTem = modo === 'exemplo' || !!a.chaveTrocadaEm
  async function girar() {
    if (jaTem && !confirm('Trocar a chave? A antiga para de valer na hora, e o agente só volta a avisar quando receber a nova.')) return
    if (modo === 'real') { const r = await fazer<{ chave: string }>(`/api/agentes/${a.id}/chave`); if (r) setNova(r.chave) }
    else if (alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === a.id ? { ...x, chave: novaChave(), chaveTrocadaEm: new Date().toISOString() } : x)) }), 'Chave do agente trocada', `${a.nome}: ${nomeConta(banco, a.contaId)}`, a.contaId)) setTrocou(true)
  }
  return (
    <>
      <dl className="ficha-dados compacta">
        <dt>Último sinal</dt><dd>{a.ultimoSinal ? dataHora(a.ultimoSinal) : 'Ainda não mandou nada'}</dd>
        <dt>O CRM responde</dt><dd>{a.status === 'ativo' && !gastoDe(banco, a).parou ? <Tag cor="verde">Pode trabalhar</Tag> : <Tag cor="ambar">Parar e chamar uma pessoa</Tag>}</dd>
        <dt>Chave</dt><dd><div className="form-linha"><code className="chave-api"><Sensivel acesso={chave} mascara="agt_••••••••">{jaTem ? a.chave : 'Ainda não criada'}</Sensivel></code>{pode && chave >= 3 && <button className="secundario pequeno" disabled={ocupado} onClick={() => void girar()}>{jaTem ? 'Trocar chave' : 'Criar chave'}</button>}</div>{a.chaveTrocadaEm && <span className="mini">criada em {dataHora(a.chaveTrocadaEm)}</span>}</dd>
        {modo === 'real' && <><dt>Endereço</dt><dd><code>{window.location.origin}/api/agente/…</code></dd></>}
      </dl>
      {nova && <Aviso tom="alerta"><strong>Copie agora: esta chave não aparece de novo.</strong><span className="caixa-endereco"><code>{nova}</code><button className="secundario pequeno" onClick={() => copiar(nova)}>{copiado === nova ? 'Copiada' : 'Copiar'}</button></span>Guarde no cofre de segredos do sistema em que o agente roda. Aqui fica só um resumo dela, que não serve para entrar.</Aviso>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {trocou && <Aviso tom="alerta">A chave antiga parou de valer. Atualize no cofre de segredos do servidor do agente.</Aviso>}
      <h3>O que ele manda depois de cada resposta</h3>
      <pre className="codigo">{JSON.stringify({ chave_unica: ultimas?.chaveUnica ?? 'a mesma de novo não conta duas vezes', conversa: ultimas?.conversaId ?? 'cv-123', versao: a.versao || 1, modelo: nomeModelo(a.modelo), tokens_entrada: ultimas?.tokensEntrada ?? 4300, tokens_cache: ultimas?.tokensCache ?? 3200, tokens_saida: ultimas?.tokensSaida ?? 430, mensagens_whatsapp: ultimas?.mensagensWhats ?? 1, duracao_ms: ultimas?.duracaoMs ?? 1800, resultado: ultimas?.resultado ?? 'respondida' }, null, 2)}</pre>
      <p className="mini">A empresa não vai no aviso: o CRM descobre pela chave. Assim um agente nunca escreve na conta de outro. O formato completo está em docs/contrato-integracao.md.</p>
    </>
  )
}
