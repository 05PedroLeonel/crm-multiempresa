// Problemas: várias ocorrências com a mesma causa. Resolve uma vez, resolve todas.
import { useEffect, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { data } from '../lib/formato'
import {
  andarProblema, emAberto, ligadosA, mudarChamado, mudarProblema, passarProblema, proximoDoProblema, ACAO_PROBLEMA, COR_STATUS_PROBLEMA, EXPLICA_PROBLEMA, NOME_STATUS_PROBLEMA,
} from '../lib/chamados'
import { abrirChamado, abrirProblema, nomeEquipe, proximoNumero, EVENTO_PROBLEMA } from '../lib/areas'
import { Aviso, Busca, Cabecalho, Gaveta, Painel, Segmentado, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { nomeCliente, nomeSolicitante, TagPrioridade, TagStatusChamado } from './Chamado'
import type { Chamado, Problema } from '../types'

const TagStatusProblema = ({ p }: { p: Problema }) => <Tag cor={COR_STATUS_PROBLEMA[p.status]}>{NOME_STATUS_PROBLEMA[p.status]}</Tag>

export function Problemas() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [visao, setVisao] = useState<'abertos' | 'resolvidos'>('abertos')
  const [equipe, setEquipe] = useState('')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const todos = acesso.filtrar('problemas', banco.problemas)
  const filas = banco.equipes.filter((e) => todos.some((p) => p.equipeId === e.id))
  const lista = todos
    .filter((p) => (visao === 'abertos' ? p.status !== 'resolvido' : p.status === 'resolvido'))
    .filter((p) => !equipe || p.equipeId === equipe)
    .filter((p) => (p.numero + p.titulo + p.descricao + (p.causa ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => ligadosA(banco, b.id).filter(emAberto).length - ligadosA(banco, a.id).filter(emAberto).length)
  return (
    <>
      <Cabecalho titulo="Problemas" sub="Quando a mesma causa gera várias ocorrências, junte aqui: resolve uma vez, resolve todas" acoes={acesso.pode('problemas', 'criar') && <button onClick={() => setNovo(true)}>Novo problema</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar problema ou causa" />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'abertos', nome: 'Em aberto' }, { valor: 'resolvidos', nome: 'Resolvidos' }]} valor={visao} onChange={setVisao} />
        {filas.length > 1 && <select value={equipe} onChange={(e) => setEquipe(e.target.value)} aria-label="Equipe"><option value="">Todas as equipes</option>{filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select>}
      </div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">{visao === 'abertos' ? 'Nenhum problema em aberto.' : 'Nenhum problema resolvido ainda.'}</div> : (
          <table className="tabela-chamados">
            <thead><tr><th>Problema</th><th>Situação</th><th>Prioridade</th><th className="num">Ocorrências</th><th>Equipe</th><th>Responsável</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className="clicavel" onClick={() => abrirProblema(p.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && abrirProblema(p.id)}>
                  <td><strong>{p.titulo}</strong><div className="mini">{p.numero} · desde {data(p.criadoEm)}</div></td>
                  <td><TagStatusProblema p={p} /></td>
                  <td><TagPrioridade p={p.prioridade} /></td>
                  <td className="num">{ligadosA(banco, p.id).length}</td>
                  <td>{nomeEquipe(banco, p.equipeId)}</td>
                  <td>{banco.membros.find((m) => m.id === p.responsavelId)?.nome ?? <span className="mini">ninguém</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      {novo && <NovoProblema fechar={() => setNovo(false)} />}
    </>
  )
}

export function JanelaProblema() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    const abrir = (e: Event) => setId((e as CustomEvent<string>).detail)
    const sair = () => setId(null)
    window.addEventListener(EVENTO_PROBLEMA, abrir)
    window.addEventListener('hashchange', sair)
    return () => { window.removeEventListener(EVENTO_PROBLEMA, abrir); window.removeEventListener('hashchange', sair) }
  }, [])
  const p = banco.problemas.find((x) => x.id === id)
  if (!p || !acesso.pode('problemas', 'ler', p)) return null
  return <DetalheProblema key={p.id} p={p} fechar={() => setId(null)} />
}

function DetalheProblema({ p, fechar }: { p: Problema; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [causa, setCausa] = useState(p.causa ?? '')
  const [contorno, setContorno] = useState(p.contorno ?? '')
  const [ligar, setLigar] = useState('')
  const edita = acesso.pode('problemas', 'editar', p)
  const atribui = acesso.pode('problemas', 'atribuir', p)
  const vivo = p.status !== 'resolvido'
  const prox = proximoDoProblema(p)
  const ligados = ligadosA(banco, p.id)
  const abertos = ligados.filter(emAberto).length
  const pessoas = acesso.pessoasPara('problemas', p)
  const responsavel = banco.membros.find((m) => m.id === p.responsavelId)
  const filas = acesso.equipesParaPassar(p, 'problemas')
  // Só dá para ligar chamado em que a pessoa pode mexer
  const soltos = banco.chamados.filter((c) => emAberto(c) && !c.problemaId && acesso.pode('chamados', 'editar', c))
  const mudar = (m: Partial<Problema>, acao: string, detalhe = '') => alterar((b) => mudarProblema(b, p.id, m), acao, `${p.numero} ${p.titulo}${detalhe ? ' · ' + detalhe : ''}`, EMPRESA_PRINCIPAL)
  const ligacao = (c: Chamado, id?: string) => alterar((b) => mudarChamado(b, c.id, { problemaId: id }), id ? 'Ocorrência ligada ao problema' : 'Ocorrência desligada do problema', `${c.numero} ${c.titulo} · ${p.numero}`, c.contaId)

  return (
    <Gaveta aberta titulo={p.titulo} sub={`${p.numero} · ${nomeEquipe(banco, p.equipeId)} · desde ${data(p.criadoEm)}`} onFechar={fechar} largura={680}>
      <div className="linha-tags espaco">
        <TagStatusProblema p={p} />
        <TagPrioridade p={p.prioridade} />
        <Tag>{ligados.length} {ligados.length === 1 ? 'ocorrência ligada' : 'ocorrências ligadas'}</Tag>
        {responsavel ? <Tag cor={responsavel.id === usuario?.id ? 'verde' : 'cinza'}>{responsavel.id === usuario?.id ? 'Com você' : responsavel.nome}</Tag> : vivo && <Tag cor="ambar">Sem responsável</Tag>}
      </div>
      <p className="mini">{EXPLICA_PROBLEMA[p.status]}.</p>
      {vivo && (edita || atribui) && (
        <div className="barra-acoes-chamado">
          {!p.responsavelId && acesso.podeAssumir('problemas', p) && <button className="secundario" onClick={() => mudar({ responsavelId: usuario?.id }, 'Assumiu o problema')}>Assumir</button>}
          {edita && prox && prox !== 'resolvido' && <button className="secundario" onClick={() => mudar({ status: prox }, `Problema: ${NOME_STATUS_PROBLEMA[prox]}`)} title={`Passa para: ${NOME_STATUS_PROBLEMA[prox].toLowerCase()}`}>{ACAO_PROBLEMA[p.status]}</button>}
          {edita && <button onClick={() => alterar((b) => andarProblema(b, p, 'resolvido'), 'Problema resolvido', `${p.numero} ${p.titulo}${abertos ? ` · ${abertos} ocorrências resolvidas junto` : ''}`, EMPRESA_PRINCIPAL, 'dados', ['chamados', 'mensagens'])}>Resolver{abertos ? ` e fechar ${abertos === 1 ? 'a ocorrência' : `as ${abertos} ocorrências`}` : ''}</button>}
        </div>
      )}
      {!edita && <Aviso tom="alerta">Você acompanha este problema. Quem mexe é {nomeEquipe(banco, p.equipeId)}.</Aviso>}
      {p.descricao && <p>{p.descricao}</p>}
      <div className="form-coluna">
        <label className="campo">Causa<textarea rows={2} value={causa} disabled={!edita || !vivo} placeholder="Ainda não sabemos" onChange={(e) => setCausa(e.target.value)} /></label>
        <label className="campo">O que fazer enquanto não resolve (aparece em cada ocorrência ligada)<textarea rows={2} value={contorno} disabled={!edita || !vivo} placeholder="Ex.: pedir para reenviar o link" onChange={(e) => setContorno(e.target.value)} /></label>
        {edita && vivo && <div className="form-linha"><button className="secundario" disabled={causa === (p.causa ?? '') && contorno === (p.contorno ?? '')} onClick={() => mudar({ causa: causa.trim() || undefined, contorno: contorno.trim() || undefined }, 'Problema atualizado')}>Salvar</button></div>}
      </div>
      <h3>Ocorrências ligadas ({ligados.length})</h3>
      {ligados.length === 0 ? <Vazio>Nenhuma ainda.</Vazio> : (
        <div className="lista-acoes">
          {ligados.map((c) => {
            const ve = !!acesso.porqueAcompanha(c)
            return (
              <div key={c.id} className="linha-acao parada">
                <span className="linha-principal"><strong>{ve ? <button className="link" onClick={() => abrirChamado(c.id)}>{c.titulo}</button> : c.titulo}</strong><span className="mini">{c.numero} · {c.origem === 'interno' ? nomeSolicitante(banco, c) : nomeCliente(banco, c.contaId)} · {nomeEquipe(banco, c.equipeId)}</span></span>
                <TagStatusChamado c={c} />
                {vivo && acesso.pode('chamados', 'editar', c) && <button className="texto" onClick={() => ligacao(c)}>Desligar</button>}
              </div>
            )
          })}
        </div>
      )}
      {edita && vivo && soltos.length > 0 && (
        <div className="form-linha espaco-topo">
          <select value={ligar} onChange={(e) => setLigar(e.target.value)} aria-label="Ocorrência para ligar"><option value="">Ligar outra ocorrência…</option>{soltos.map((c) => <option key={c.id} value={c.id}>{c.numero} {c.titulo}</option>)}</select>
          <button className="secundario" disabled={!ligar} onClick={() => { const c = soltos.find((x) => x.id === ligar); if (c) ligacao(c, p.id); setLigar('') }}>Ligar</button>
        </div>
      )}
      <h3>Quem cuida</h3>
      <dl className="ficha-dados">
        <dt>Equipe</dt>
        <dd>{atribui && vivo && filas.length > 1 ? <select value={p.equipeId} aria-label="Equipe" onChange={(e) => mudar(passarProblema(banco, p, e.target.value), 'Problema passou para outra equipe', nomeEquipe(banco, e.target.value))}>{filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select> : nomeEquipe(banco, p.equipeId)}</dd>
        <dt>Responsável</dt>
        <dd>{atribui && vivo ? <select value={p.responsavelId ?? ''} aria-label="Responsável" onChange={(e) => mudar({ responsavelId: e.target.value || undefined }, 'Problema atribuído', pessoas.find((m) => m.id === e.target.value)?.nome ?? 'ninguém')}><option value="">Ninguém</option>{[...pessoas, ...(responsavel && !pessoas.includes(responsavel) ? [responsavel] : [])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select> : responsavel?.nome ?? '—'}</dd>
        <dt>Prioridade</dt>
        <dd>{edita && vivo ? <Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={p.prioridade} onChange={(v) => mudar({ prioridade: v }, 'Prioridade do problema alterada')} /> : <TagPrioridade p={p.prioridade} />}</dd>
        {p.resolvidoEm && <><dt>Resolvido em</dt><dd>{data(p.resolvidoEm)}</dd></>}
      </dl>
    </Gaveta>
  )
}

// Cria do zero ou a partir de um chamado (que já fica ligado)
export function NovoProblema({ chamado, fechar }: { chamado?: Chamado; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  // Pode nascer na fila de uma equipe sua ou de uma para quem a sua equipe pode mandar
  const filas = banco.equipes.filter((e) => e.fila?.app === 'atendimento' && acesso.podeMandarPara(e.id, 'criar', 'problemas'))
  const minha = (id: string) => !!usuario?.equipes.includes(id)
  const [f, setF] = useState({ titulo: chamado?.titulo ?? '', descricao: chamado?.descricao ?? '', contorno: '', prioridade: chamado?.prioridade ?? ('media' as Problema['prioridade']), equipeId: filas.find((e) => e.id === chamado?.equipeId)?.id ?? filas.find((e) => minha(e.id))?.id ?? filas[0]?.id ?? '' })
  function criar() {
    if (!f.titulo.trim() || !f.equipeId || !usuario) return
    const id = novoId('pb')
    const foi = alterar((b) => {
      const p: Problema = { id, numero: proximoNumero(b, 'PB'), titulo: f.titulo.trim(), descricao: f.descricao.trim(), contorno: f.contorno.trim() || undefined, status: 'identificado', prioridade: f.prioridade, equipeId: f.equipeId, responsavelId: minha(f.equipeId) ? usuario.id : undefined, criadoPorId: usuario.id, criadoEm: new Date().toISOString() }
      const nb = { ...b, problemas: [p, ...b.problemas] }
      return chamado ? mudarChamado(nb, chamado.id, { problemaId: id }) : nb
    }, 'Problema registrado', `${f.titulo.trim()} · ${nomeEquipe(banco, f.equipeId)}${chamado ? ` · ligado ao ${chamado.numero}` : ''}`, EMPRESA_PRINCIPAL)
    if (!foi) return
    fechar()
    if (!chamado) abrirProblema(id)
  }
  return (
    <Gaveta aberta titulo="Novo problema" sub={chamado ? `O chamado ${chamado.numero} já fica ligado a ele` : 'Depois você liga as ocorrências que têm a mesma causa'} onFechar={fechar}>
      <div className="form-coluna">
        <label className="campo">Qual é o problema?<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: link de acesso vence rápido demais" autoFocus /></label>
        <label className="campo">O que acontece<textarea rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
        <label className="campo">O que fazer enquanto não resolve<textarea rows={2} value={f.contorno} onChange={(e) => setF({ ...f, contorno: e.target.value })} /></label>
        <div className="campo">Prioridade<Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={f.prioridade} onChange={(v) => setF({ ...f, prioridade: v })} /></div>
        <label className="campo">Equipe que vai cuidar<select value={f.equipeId} onChange={(e) => setF({ ...f, equipeId: e.target.value })}>{filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
        <p className="mini">{minha(f.equipeId) ? 'Fica com você. Dá para passar para outra pessoa depois.' : `Vai para a fila de ${nomeEquipe(banco, f.equipeId)}.`}</p>
        <button onClick={criar} disabled={!f.titulo.trim() || !f.equipeId}>Registrar problema</button>
      </div>
    </Gaveta>
  )
}
