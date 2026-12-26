import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, numero, consumo30, dataHora, plural, somaConsumo } from '../lib/formato'
import { Aviso, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { atrasada, franquiaDe, gastoDe, nomeConta, somaUso } from '../lib/operacao'
import { escondida } from '../data/edicao'
import { nomeCanal, TagAgente } from './Agentes'
import type { Incidente } from '../types'

const NOME_INCIDENTE: Record<Incidente['tipo'], string> = { erro: 'Erro', lentidao: 'Lentidão', fora_do_ar: 'Fora do ar', resposta_ruim: 'Resposta ruim' }

function useAgentes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  return acesso.filtrar('agentes', banco.agentes)
}

// ---------------------------------------------------------------------
export function SaudeAgentes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const agentes = useAgentes()
  const custo = acesso.campo('consumo.custo')
  const linhas = agentes.map((a) => {
    const abertos = banco.incidentes.filter((i) => i.agenteId === a.id && !i.resolvido).length
    const f = franquiaDe(banco, a), g = gastoDe(banco, a)
    return { a, abertos, f, g, uso: f.incluidas ? f.pct : g.pct, saude: a.status !== 'ativo' || g.parou ? 'parado' : abertos > 0 || g.pct >= 80 ? 'atencao' : 'ok' }
  })
  const uso30 = consumo30(banco).filter((c) => agentes.some((a) => a.id === c.agenteId)), total = somaConsumo(uso30)
  const uso = somaUso({ consumo: uso30 }, () => true)
  const incAbertos = acesso.pode('incidentes', 'ler') ? banco.incidentes.filter((i) => !i.resolvido && agentes.some((a) => a.id === i.agenteId)) : []
  const implantando = acesso.pode('implantacoes', 'ler') ? banco.implantacoes.filter((i) => i.etapa !== 'publicado') : []
  const franquia = linhas.filter((l) => l.f.aviso > 0), limite = linhas.filter((l) => l.g.pct >= 80)

  return (
    <>
      <Cabecalho titulo="Saúde dos agentes" sub="Tudo que está rodando, em um olhar" />
      <div className="grade-indicadores">
        <Indicador rotulo="Agentes no ar" valor={String(agentes.filter((a) => a.status === 'ativo').length)} detalhe={`${agentes.filter((a) => ['rascunho', 'teste'].includes(a.status)).length} em preparação, ${plural(agentes.filter((a) => a.status === 'pausado').length, 'pausado', 'pausados')}`} />
        <Indicador rotulo="Conversas sem pessoa (30 dias)" valor={uso.conversas ? `${Math.round(uso.pctResolvidas)}%` : '—'} detalhe={`${numero(uso.resolvidas)} de ${numero(uso.conversas)}`} />
        <Indicador rotulo="Incidentes abertos" valor={String(incAbertos.length)} tom={incAbertos.length ? 'ruim' : 'bom'} />
        {!escondida('implantacoes') && <Indicador rotulo="Implantações" valor={String(implantando.length)} detalhe={`${implantando.filter(atrasada).length} fora do prazo`} />}
        <Indicador rotulo="Custo de IA e WhatsApp (30 dias)" valor={<Sensivel acesso={custo} mascara="R$ ••••">{reais(total.ia + total.whats)}</Sensivel>} detalhe={plural(total.respostas, 'resposta', 'respostas')} />
      </div>
      {limite.length > 0 && <Aviso tom="alerta">Perto do limite de gasto: {limite.map((l) => `${l.a.nome}, de ${nomeConta(banco, l.a.contaId)}: ${Math.round(l.g.pct)}%`).join('; ')}. Em 100% o agente para sozinho e chama uma pessoa.</Aviso>}
      {franquia.length > 0 && <Aviso tom="alerta">Franquia: {franquia.map((l) => `${l.a.nome}, de ${nomeConta(banco, l.a.contaId)}, usou ${Math.round(l.f.pct)}%`).join('; ')}. O cliente vê o aviso no portal. Vale o comercial oferecer o plano acima.</Aviso>}
      <div className="grade-saude">
        {linhas.map(({ a, abertos, f, g, uso, saude }) => (
          <a key={a.id} className={`cartao-saude ${saude}`} href={`#/ia/agentes/${a.id}`}>
            <div className="cartao-saude-topo">
              <span className={`semaforo ${saude}`} aria-hidden="true" />
              <strong>{a.nome}</strong>
              <TagAgente a={a} />
            </div>
            <span className="mini">{nomeConta(banco, a.contaId)} · {nomeCanal(a)}</span>
            <div className="uso-barra"><div style={{ width: `${Math.min(100, uso)}%` }} className={uso >= 100 ? 'estourado' : uso >= 80 ? 'alto' : ''} /></div>
            <span className="mini">{f.incluidas ? `${numero(f.usadas)} de ${numero(f.incluidas)} respostas` : `${plural(f.usadas, 'resposta', 'respostas')} no mês, uso próprio`} · {Math.round(g.pct)}% do limite de gasto{abertos ? ` · ${abertos} incidente${abertos > 1 ? 's' : ''}` : ''}</span>
          </a>
        ))}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
const AVISO_PADRAO: Record<Incidente['tipo'], string> = {
  erro: 'O agente teve uma falha e algumas mensagens podem não ter sido respondidas. Já estamos corrigindo.',
  lentidao: 'O agente está respondendo mais devagar que o normal. Já estamos vendo o motivo.',
  fora_do_ar: 'O agente ficou fora do ar. Enquanto isso, as mensagens esperam alguém da sua equipe em Conversas.',
  resposta_ruim: 'O agente passou uma informação errada em algumas conversas. Já estamos corrigindo.',
}

export function ListaIncidentes({ itens, abrirId }: { itens: Incidente[]; abrirId?: string }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [aberto, setAberto] = useState(abrirId)
  const nome = (id?: string) => banco.membros.find((m) => m.id === id)?.nome
  const quem = (i: Incidente, id: string) => alterar((b) => ({ ...b, incidentes: b.incidentes.map((x) => (x.id === i.id ? { ...x, responsavelId: id || undefined } : x)) }), 'Responsável do incidente', `${i.descricao} · ${nome(id) ?? 'ninguém'}`, i.contaId)
  const atual = itens.find((i) => i.id === aberto)
  return (
    <>
      <ul className="lista-pessoas">
        {[...itens].sort((a, b) => Number(a.resolvido) - Number(b.resolvido) || b.quando.localeCompare(a.quando)).map((i) => {
          const ag = banco.agentes.find((a) => a.id === i.agenteId)
          return (
            <li key={i.id}>
              <span className={`marca-tom ${i.resolvido ? 'verde' : i.tipo === 'fora_do_ar' ? 'vermelho' : 'ambar'}`} />
              <span className="linha-principal"><strong>{NOME_INCIDENTE[i.tipo]}: {i.descricao}</strong><span className="mini">{ag?.nome} · {nomeConta(banco, i.contaId)} · {dataHora(i.quando)}{(i.vezes ?? 1) > 1 ? ` · ${i.vezes} vezes` : ''}{i.responsavelId ? ` · com ${nome(i.responsavelId)}` : ''}</span></span>
              {!i.resolvido && acesso.pessoasPara('incidentes', i).length > 0 && <select value={i.responsavelId ?? ''} aria-label="Responsável" onChange={(e) => quem(i, e.target.value)}><option value="">Sem responsável</option>{[...new Set([...acesso.pessoasPara('incidentes', i), ...banco.membros.filter((m) => m.id === i.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}
              {i.resolvido ? <Tag cor="verde">Resolvido</Tag> : <Tag cor="ambar">Aberto</Tag>}
              <button className="secundario" onClick={() => setAberto(i.id)}>{!i.resolvido && acesso.pode('incidentes', 'editar', i) ? 'Tratar' : 'Ver'}</button>
            </li>
          )
        })}
      </ul>
      {atual && <Roteiro key={atual.id} i={atual} fechar={() => setAberto(undefined)} />}
    </>
  )
}

// O mesmo roteiro para todo incidente: parar, avisar, corrigir e registrar
function Roteiro({ i, fechar }: { i: Incidente; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const a = banco.agentes.find((x) => x.id === i.agenteId)
  const pode = acesso.pode('incidentes', 'editar', i) && !i.resolvido
  const podeAgente = !!a && acesso.pode('agentes', 'editar', a)
  const [aviso, setAviso] = useState(AVISO_PADRAO[i.tipo])
  const [correcao, setCorrecao] = useState(i.correcao ?? '')
  const mudar = (m: Partial<Incidente>, acao: string, detalhe: string) => alterar((b) => ({ ...b, incidentes: b.incidentes.map((x) => (x.id === i.id ? { ...x, ...m } : x)) }), acao, detalhe, i.contaId)
  const ligar = (liga: boolean) => alterar((b) => ({ ...b, agentes: b.agentes.map((x) => (x.id === i.agenteId ? { ...x, status: liga ? 'ativo' : 'pausado', pausadoPor: liga ? undefined : 'ln' } : x)) }), liga ? 'Agente voltou a funcionar' : 'Agente pausado', `${a?.nome}: ${i.descricao}`, i.contaId)
  const parado = a?.status === 'pausado'
  return (
    <Gaveta aberta titulo={i.descricao} sub={`${a?.nome} · ${nomeConta(banco, i.contaId)} · ${dataHora(i.quando)}`} onFechar={fechar} largura={620}>
      <div className="linha-tags espaco"><Tag cor={i.resolvido ? 'verde' : 'ambar'}>{i.resolvido ? 'Resolvido' : 'Aberto'}</Tag><Tag>{NOME_INCIDENTE[i.tipo]}</Tag>{(i.vezes ?? 1) > 1 && <Tag cor="vermelho">Aconteceu {i.vezes} vezes</Tag>}</div>
      <ol className="passos-conexao roteiro">
        <li>
          <div>
            <strong>Parar o agente, se ele está errando com clientes</strong>
            <span className="mini">{parado ? 'Pausado. As mensagens esperam uma pessoa.' : i.resolvido ? 'O agente está funcionando.' : 'Pausado, toda mensagem vai para uma pessoa. Se o erro não atrapalha ninguém, pode seguir.'}</span>
            {pode && podeAgente && a.status === 'ativo' && <span><button className="perigo" onClick={() => ligar(false)}>Pausar agente</button></span>}
          </div>
        </li>
        <li className={i.aviso ? 'feita' : ''}>
          <div>
            <strong>Avisar o cliente</strong>
            {i.aviso ? <><p>{i.aviso.texto}</p><span className="mini">No portal desde {dataHora(i.aviso.quando)}</span></> : pode ? (
              <>
                <span className="mini">Aparece na tela inicial do portal dele. Diga o que aconteceu, sem prometer prazo.</span>
                <textarea rows={3} aria-label="Aviso para o cliente" value={aviso} onChange={(e) => setAviso(e.target.value)} />
                <span><button className="secundario" disabled={!aviso.trim()} onClick={() => mudar({ aviso: { texto: aviso.trim(), quando: new Date().toISOString() } }, 'Cliente avisado do incidente', aviso.trim())}>Avisar no portal</button></span>
              </>
            ) : <span className="mini">O cliente não foi avisado.</span>}
          </div>
        </li>
        <li className={i.correcao ? 'feita' : ''}>
          <div>
            <strong>Corrigir</strong>
            {!pode ? <span className={i.correcao ? '' : 'mini'}>{i.correcao ?? 'Ainda sem correção.'}</span> : (
              <>
                <span className="mini">Escreva a causa e o que mudou, para não acontecer de novo. {a && !a.externo && acesso.pode('agentes', 'ler', a) && <a className="link" href={`#/ia/agentes/${a.id}`}>Abrir o agente</a>}</span>
                <textarea rows={3} aria-label="Causa e correção" value={correcao} onChange={(e) => setCorrecao(e.target.value)} />
                {correcao.trim() !== (i.correcao ?? '') && <span><button className="secundario" disabled={!correcao.trim()} onClick={() => mudar({ correcao: correcao.trim() }, 'Correção do incidente registrada', correcao.trim())}>Salvar correção</button></span>}
              </>
            )}
          </div>
        </li>
        <li className={i.resolvido ? 'feita' : ''}>
          <div>
            <strong>Religar e registrar</strong>
            <span className="mini">{i.resolvido ? `Resolvido${i.resolvidoEm ? ` em ${dataHora(i.resolvidoEm)}` : ''}. Tudo ficou na auditoria.` : i.correcao ? 'Quem fez o quê, e quando, fica na auditoria.' : 'Para resolver, escreva antes o que foi corrigido.'}</span>
            <span className="form-linha">
              {pode && <button disabled={!i.correcao} onClick={() => mudar({ resolvido: true, resolvidoEm: new Date().toISOString() }, 'Incidente resolvido', i.descricao)}>Marcar resolvido</button>}
              {parado && a.pausadoPor === 'ln' && podeAgente && <button className="secundario" onClick={() => ligar(true)}>Religar agente</button>}
            </span>
          </div>
        </li>
      </ol>
    </Gaveta>
  )
}

export function Incidentes({ abrirId }: { abrirId?: string }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const agentes = useAgentes()
  const [novo, setNovo] = useState(false)
  const [visao, setVisao] = useState<'abertos' | 'todos'>(banco.incidentes.find((i) => i.id === abrirId)?.resolvido ? 'todos' : 'abertos')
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
      <Cabecalho titulo="Incidentes" sub="Erros, lentidão e respostas ruins dos agentes. Quando um agente daqui falha, o incidente abre sozinho." acoes={<><Segmentado rotulo="Visão" opcoes={[{ valor: 'abertos', nome: 'Abertos' }, { valor: 'todos', nome: 'Todos' }]} valor={visao} onChange={setVisao} />{acesso.pode('incidentes', 'criar') && <button onClick={() => setNovo(true)}>Registrar incidente</button>}</>} />
      <Painel>{itens.length === 0 ? <Vazio>Nenhum incidente {visao === 'abertos' ? 'aberto' : ''}.</Vazio> : <ListaIncidentes itens={itens} abrirId={abrirId} />}</Painel>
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

