// Portal do cliente: conversas, agenda, resultados, aprovação do agente e dados pessoais.
// Tudo aqui já chega filtrado pela conta da pessoa (store.tsx → visivel) e o guarda confere de novo.
import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { podePortal } from '../lib/permissoes'
import { consumo30, data, dataHora, diasDoUso, numero, reais } from '../lib/formato'
import { dia, isoLocal } from '../lib/datas'
import { Aviso, Barras, Cabecalho, Indicador, Painel, Tag, Vazio } from '../components/ui'
import { TesteConversa } from '../components/conversa'
import { linhasDe, MINUTOS_POR_CONVERSA, rascunhoDe, resultadosDe, testesDe, versaoNoAr } from '../lib/operacao'
import { ListaConversas } from './Conversas'
import { AgendaDaConta } from './Agenda'
import type { Implantacao, SolicitacaoLgpd } from '../types'

export function ConversasPortal({ abrirId }: { abrirId?: string }) {
  const { visivel, usuario, espiando } = useDados()
  const pode = podePortal(usuario?.papel, 'atender_conversas') && !espiando
  return (
    <>
      <Cabecalho titulo="Conversas" sub="O que as pessoas falam com os seus agentes. Assuma quando quiser responder você mesmo." />
      <ListaConversas banco={visivel} lista={visivel.conversas} abrirId={abrirId} podeAtender={pode} telefone={3} />
    </>
  )
}

export function AgendaPortal() {
  const { visivel, usuario, espiando } = useDados()
  const ag = visivel.agendas[0]
  if (!ag) return <><Cabecalho titulo="Agenda" /><Vazio>Sua empresa ainda não tem agenda aqui.</Vazio></>
  return <AgendaDaConta ag={ag} podeMarcar={podePortal(usuario?.papel, 'usar_agenda') && !espiando} podeConfigurar={podePortal(usuario?.papel, 'configurar_agenda') && !espiando} telefone={3} />
}

export function ResultadosPortal() {
  const { visivel: b, usuario } = useDados()
  if (!usuario) return null
  const r = resultadosDe(b, usuario.contaId)
  const uso30 = consumo30(b), dias = diasDoUso(uso30)
  const porDia = dias.map((d) => uso30.filter((c) => c.data === d).reduce((s, c) => s + c.resolvidas, 0))
  return (
    <>
      <Cabecalho titulo="Resultados" sub="O que os agentes fizeram pela sua empresa nos últimos 30 dias" />
      <div className="grade-indicadores">
        <Indicador rotulo="Conversas atendidas" valor={numero(r.conversas)} />
        <Indicador rotulo="Resolvidas sem a sua equipe" valor={r.conversas ? `${Math.round(r.pctResolvidas)}%` : '—'} detalhe={`${numero(r.resolvidas)} conversas`} tom="bom" />
        <Indicador rotulo="Horas economizadas" valor={r.horas ? `${numero(r.horas)} h` : '—'} detalhe={`estimativa: ${MINUTOS_POR_CONVERSA} min por conversa`} />
        <Indicador rotulo="Tempo de resposta" valor={r.respostas ? `${r.tempoMedio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s` : '—'} detalhe="em média" />
        {r.qtdVendas > 0 && <Indicador rotulo="Vendas pelos agentes" valor={reais(r.vendas)} detalhe={`${r.qtdVendas} ${r.qtdVendas === 1 ? 'venda' : 'vendas'}`} />}
      </div>
      {r.temAgenda && (
        <Painel titulo="Agenda">
          <div className="grade-indicadores sem-margem">
            <Indicador rotulo="Horários marcados" valor={numero(r.agenda.marcados)} detalhe={`${r.agenda.peloAgente} pelo agente`} />
            <Indicador rotulo="Presenças confirmadas" valor={numero(r.agenda.confirmados)} />
            <Indicador rotulo="Faltas" valor={numero(r.agenda.faltas)} detalhe={r.agenda.atendidos + r.agenda.faltas ? `${Math.round((r.agenda.faltas / (r.agenda.atendidos + r.agenda.faltas)) * 100)}% dos horários` : undefined} />
            <Indicador rotulo="Vagas recuperadas" valor={numero(r.agenda.recuperadas)} detalhe="cancelou e alguém entrou no lugar" />
          </div>
        </Painel>
      )}
      <Painel titulo="Conversas resolvidas por dia">{porDia.some(Boolean) ? <Barras valores={porDia} rotulos={dias.map(data)} formatar={(v) => `${numero(v)} conversas`} /> : <Vazio>Ainda não há conversas.</Vazio>}</Painel>
    </>
  )
}

// ---------------------------------------------------------------------
// Aprovar o agente antes de ele falar com os clientes
// ---------------------------------------------------------------------
export function AprovarPortal() {
  const { visivel } = useDados()
  const lista = visivel.implantacoes.filter((i) => i.etapa === 'homologar')
  return (
    <>
      <Cabecalho titulo="Aprovar agente" sub="Converse com ele, confira o que ele sabe e diga se pode ir ao ar" />
      {lista.length === 0 && <Vazio>Nenhum agente esperando a sua aprovação.</Vazio>}
      {lista.map((i) => <Aprovar key={i.id} i={i} />)}
    </>
  )
}

function Aprovar({ i }: { i: Implantacao }) {
  const { visivel: banco, usuario, alterar, espiando } = useDados()
  const [comentario, setComentario] = useState('')
  const [ajustes, setAjustes] = useState(false)
  const agente = banco.agentes.find((a) => a.id === i.agenteId)
  const v = agente && (rascunhoDe(banco, agente) ?? versaoNoAr(banco, agente))
  const pode = podePortal(usuario?.papel, 'homologar') && !espiando
  if (!agente || !v) return null
  const casos = testesDe(banco, agente.id), testes = linhasDe(banco, agente, v)
  const responder = (situacao: 'aprovada' | 'ajustes') => alterar((b) => ({ ...b, implantacoes: b.implantacoes.map((x) => (x.id === i.id ? { ...x, homologacao: { situacao, quando: new Date().toISOString(), por: usuario!.nome, comentario: comentario.trim() || undefined } } : x)) }), situacao === 'aprovada' ? 'Aprovou o agente' : 'Pediu ajustes no agente', `${agente.nome}${comentario.trim() ? `: ${comentario.trim()}` : ''}`) && (setAjustes(false), setComentario(''))
  return (
    <>
      {i.homologacao?.situacao !== 'pedida' && <Aviso tom={i.homologacao?.situacao === 'aprovada' ? 'ok' : 'alerta'}>{i.homologacao?.situacao === 'aprovada' ? 'Você aprovou. A LN está terminando os últimos itens e avisa quando ele entrar no ar.' : 'Pedido de ajustes enviado. A LN avisa quando estiver pronto para ver de novo.'}</Aviso>}
      <div className="duas-colunas alinhar-topo">
        <Painel titulo={`Converse com ${agente.nome}`}><TesteConversa agente={agente} cfg={v} versaoId={v.id} rota={`/api/agentes/${agente.id}/experimentar`} sugestoes={casos.slice(0, 4).map((t) => t.pergunta)} /></Painel>
        <div>
          <Painel titulo="O que ele sabe">
            <dl className="lista-base">{v.base.map((x) => <div key={x.id}><dt>{x.titulo}</dt><dd>{x.texto}</dd></div>)}</dl>
            <p className="mini">Se algo estiver errado, peça ajuste. O que não está aqui, ele não responde: chama uma pessoa da sua equipe.</p>
          </Painel>
          <Painel titulo="Sua decisão">
            <p>{testes ? `Ele passou em ${testes.filter((t) => t.certo).length} de ${testes.length} testes da LN.` : 'A LN está testando esta versão.'}</p>
            {!pode && <p className="mini">Só o administrador da sua empresa aprova.</p>}
            {pode && i.homologacao?.situacao !== 'aprovada' && (
              <div className="form-coluna">
                {ajustes && <textarea autoFocus rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="O que precisa mudar?" aria-label="O que precisa mudar" />}
                <div className="form-linha">{ajustes
                  ? <><button disabled={!comentario.trim()} onClick={() => responder('ajustes')}>Enviar ajustes</button><button className="texto" onClick={() => setAjustes(false)}>Cancelar</button></>
                  : <><button onClick={() => responder('aprovada')}>Aprovar</button><button className="secundario" onClick={() => setAjustes(true)}>Pedir ajustes</button></>}</div>
              </div>
            )}
          </Painel>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
// Dados pessoais (LGPD): quem recebe, por quanto tempo, exportar e pedidos
// ---------------------------------------------------------------------
export const PEDIDO: Record<SolicitacaoLgpd['tipo'], string> = { acesso: 'Ver os dados', correcao: 'Corrigir', exclusao: 'Apagar', portabilidade: 'Levar os dados' }
export const SITUACAO: Record<SolicitacaoLgpd['status'], string> = { aberta: 'Aberto', em_analise: 'Em análise', concluida: 'Concluído', negada: 'Negado' }

export function PrivacidadePortal() {
  const { visivel: b, usuario, alterar, espiando } = useDados()
  const conta = b.contas[0]
  const [f, setF] = useState({ titular: '', email: '', tipo: 'exclusao' as SolicitacaoLgpd['tipo'] })
  const pode = podePortal(usuario?.papel, 'privacidade') && !espiando
  if (!conta || !usuario) return null
  const guarda = conta.guardaDias ?? b.config.agentes.guardaDias

  function exportar() {
    const tudo = { empresa: conta.nome, exportado_em: new Date().toISOString(), contatos: b.contatos, vendas: b.vendas, conversas: b.conversas.map((c) => ({ ...c, mensagens: b.falas.filter((x) => x.conversaId === c.id) })), agenda: { horarios: b.agendamentos, espera: b.esperas } }
    const url = URL.createObjectURL(new Blob([JSON.stringify(tudo, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `dados-${isoLocal(new Date())}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    alterar((x) => x, 'Exportou os dados da empresa', `${b.contatos.length} contatos, ${b.conversas.length} conversas e ${b.agendamentos.length} horários`, undefined, 'acesso')
  }
  const pedir = () => alterar((x) => ({ ...x, lgpd: [{ id: novoId('lg'), contaId: conta.id, titular: f.titular.trim(), email: f.email.trim(), tipo: f.tipo, status: 'aberta', abertaEm: dia(0), prazo: dia(-15) }, ...x.lgpd] }), 'Pedido de titular registrado', `${PEDIDO[f.tipo]}: ${f.titular}`) && setF({ ...f, titular: '', email: '' })

  return (
    <>
      <Cabecalho titulo="Dados e privacidade" sub="Os dados dos seus clientes são seus. A LN só usa para o agente trabalhar." acoes={pode && <button onClick={exportar}>Baixar todos os dados</button>} />
      <div className="grade-indicadores">
        <Indicador rotulo="Conversas guardadas por" valor={`${guarda} dias`} detalhe="depois disso, são apagadas" />
        <Indicador rotulo="Aceitaram receber mensagem" valor={String(b.conversas.filter((c) => c.autorizou && !c.pediuParar).length)} detalhe={`${b.conversas.filter((c) => c.pediuParar).length} pediram para parar`} />
        <Indicador rotulo="Pedidos em aberto" valor={String(b.lgpd.filter((l) => ['aberta', 'em_analise'].includes(l.status)).length)} detalhe="prazo de 15 dias" />
      </div>
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Pedidos das pessoas">
          <p className="mini">Quando um cliente seu pedir para ver, corrigir ou apagar os dados dele, registre aqui. A LN executa e avisa.</p>
          {pode && (
            <div className="form-linha espaco">
              <input placeholder="Nome da pessoa" aria-label="Nome da pessoa" value={f.titular} onChange={(e) => setF({ ...f, titular: e.target.value })} /><input placeholder="E-mail ou telefone" aria-label="E-mail ou telefone" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              <select aria-label="Pedido" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as SolicitacaoLgpd['tipo'] })}>{(Object.keys(PEDIDO) as SolicitacaoLgpd['tipo'][]).map((t) => <option key={t} value={t}>{PEDIDO[t]}</option>)}</select>
              <button disabled={!f.titular.trim() || !f.email.trim()} onClick={pedir}>Registrar</button>
            </div>
          )}
          {b.lgpd.length === 0 ? <Vazio>Nenhum pedido.</Vazio> : <ul className="lista-pessoas">{b.lgpd.map((l) => <li key={l.id}><span className="linha-principal"><strong>{l.titular}</strong><span className="mini">{PEDIDO[l.tipo]} · até {data(l.prazo)}</span></span><Tag cor={l.status === 'concluida' ? 'verde' : l.status === 'negada' ? 'cinza' : 'ambar'}>{SITUACAO[l.status]}</Tag></li>)}</ul>}
        </Painel>
        <QuemRecebe />
      </div>
    </>
  )
}

export function QuemRecebe() {
  const { visivel: b } = useDados()
  return (
    <Painel titulo="Quem mais recebe os dados">
      <ul className="lista-pessoas">{b.fornecedores.map((x) => <li key={x.id}><span className="linha-principal"><strong>{x.nome}</strong><span className="mini">{x.paraQue}. Recebe: {x.dados.charAt(0).toLowerCase() + x.dados.slice(1)}. Fica em: {x.onde}.</span></span>{x.situacao === 'previsto' && <Tag>Ainda não usado</Tag>}</li>)}</ul>
      <p className="mini">As conversas não são usadas para treinar inteligência artificial. Lista atualizada em {dataHora(new Date().toISOString()).slice(0, 5)}.</p>
    </Painel>
  )
}
