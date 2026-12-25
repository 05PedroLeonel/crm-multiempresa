import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { novoChamado } from '../lib/chamados'
import { EQUIPE_N1 } from '../lib/areas'
import { ConversaSolicitante, statusParaQuemPediu } from './Chamado'
import { podePortal, NOME_PAPEL, DESCRICAO_PAPEL, PAPEIS_CLIENTE } from '../lib/permissoes'
import { reais, numero, somaConsumo, data, mesAno, NOME_TIPO, tokensCurto } from '../lib/formato'
import { COR_STATUS_AGENTE, franquiaDe, NOME_STATUS_AGENTE, resultadosDe } from '../lib/operacao'
import { contratarPlano, EFEITOS_CONTRATAR } from '../lib/vendas'
import { SITUACAO_MODELO } from '../data/modelosAgente'
import { BarraUso, nomeCanal } from './Agentes'
import { Aviso, Barras, Cabecalho, Indicador, Painel, Tag, TagFatura, Vazio, Avatar } from '../components/ui'
import { planoPorId, PLANOS, dia } from '../data/seed'
import { UAI } from '../data/edicao'
import { CartaoPlano } from './Comum'
import type { EtapaContato, PapelCliente, Plano } from '../types'


const ETAPAS: { id: EtapaContato; nome: string }[] = [
  { id: 'novo', nome: 'Novo' },
  { id: 'conversando', nome: 'Conversando' },
  { id: 'proposta', nome: 'Proposta' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'perdido', nome: 'Perdido' },
]

const primeiroNome = (n: string) => n.split(' ').slice(0, /^(dra?|sra?)\.$/i.test(n.split(' ')[0]) ? 2 : 1).join(' ') // “Dra. Paula”, não “Dra.”

export function InicioPortal({ irPara }: { irPara: (r: string) => void }) {
  const { visivel: b, usuario } = useDados()
  const conta = b.contas[0]
  if (!conta || !usuario) return null
  const r = resultadosDe(b, conta.id)
  const pendentes = b.membros.filter((m) => m.status === 'pendente').length
  const esperando = podePortal(usuario.papel, 'atender_conversas') ? b.conversas.filter((c) => c.situacao === 'esperando').length : 0
  const aprovar = b.implantacoes.filter((i) => i.etapa === 'homologar' && i.homologacao?.situacao === 'pedida')
  const franquia = b.agentes.map((a) => ({ a, f: franquiaDe(b, a) })).filter((x) => x.f.aviso > 0)
  return (
    <>
      <Cabecalho titulo={`Olá, ${primeiroNome(usuario.nome)}`} sub={`${conta.nome} · ${NOME_TIPO[conta.tipo]}`} />
      {conta.observacao && <Aviso>{conta.observacao}</Aviso>}
      {conta.status === 'negociacao' && <Aviso tom="alerta">Sua conta está sendo preparada. A equipe da LN vai entrar em contato. Enquanto isso, você já pode conhecer os planos e abrir chamados.</Aviso>}
      {esperando > 0 && <Aviso tom="alerta">{esperando} {esperando === 1 ? 'pessoa espera' : 'pessoas esperam'} alguém da sua equipe responder. <button className="texto" onClick={() => irPara('conversas')}>Ver conversas</button></Aviso>}
      {aprovar.length > 0 && podePortal(usuario.papel, 'homologar') && <Aviso tom="alerta">{aprovar.length === 1 ? 'Um agente está pronto' : `${aprovar.length} agentes estão prontos`} para você experimentar e aprovar. <button className="texto" onClick={() => irPara('aprovar')}>Experimentar</button></Aviso>}
      {b.incidentes.filter((i) => !i.resolvido || (i.resolvidoEm ?? '') >= dia(3)).map((i) => <Aviso key={i.id} tom={i.resolvido ? 'ok' : 'alerta'}><strong>{b.agentes.find((a) => a.id === i.agenteId)?.nome}:</strong> {i.aviso!.texto}{i.resolvido ? ' Já está resolvido.' : ''}</Aviso>)}
      {franquia.map(({ a, f }) => <Aviso key={a.id} tom="alerta">{a.nome} usou {Math.round(f.pct)}% das respostas do plano deste mês.{f.aviso === 2 ? ` O que passar custa ${reais(f.preco)} por resposta.` : ''}</Aviso>)}
      {pendentes > 0 && podePortal(usuario.papel, 'gerir_membros') && <Aviso tom="alerta">{pendentes} {pendentes === 1 ? 'pessoa pediu' : 'pessoas pediram'} para entrar na sua empresa. <button className="texto" onClick={() => irPara('membros')}>Ver pedidos</button></Aviso>}
      <div className="grade-indicadores">
        <Indicador rotulo="Conversas (30 dias)" valor={numero(r.conversas)} detalhe={r.conversas ? `${Math.round(r.pctResolvidas)}% resolvidas sem a sua equipe` : undefined} />
        {r.temAgenda ? <Indicador rotulo="Horários marcados" valor={numero(r.agenda.marcados)} detalhe={`${r.agenda.peloAgente} pelo agente`} /> : <Indicador rotulo="Horas economizadas" valor={r.horas ? `${numero(r.horas)} h` : '—'} detalhe="estimativa" />}
        <Indicador rotulo="Contatos" valor={String(b.contatos.length)} detalhe={`${b.contatos.filter((c) => c.criadoPor === 'Agente').length} trazidos pelos agentes`} />
        <Indicador rotulo="Vendas registradas" valor={reais(b.vendas.reduce((s, v) => s + v.valor, 0))} />
      </div>
      <Painel titulo="Atalhos">
        <div className="atalhos">
          <button className="secundario" onClick={() => irPara('conversas')}>Ver conversas</button>
          {r.temAgenda && <button className="secundario" onClick={() => irPara('agenda')}>Abrir a agenda</button>}
          <button className="secundario" onClick={() => irPara('crm')}>Abrir o CRM</button>
          {podePortal(usuario.papel, 'contratar') && <button className="secundario" onClick={() => irPara('contratar')}>Contratar um agente</button>}
          {podePortal(usuario.papel, 'abrir_chamado') && <button className="secundario" onClick={() => irPara('chamados')}>Pedir ajuda ou algo sob medida</button>}
        </div>
      </Painel>
    </>
  )
}

export function CrmPortal() {
  const { visivel: b, usuario, alterar } = useDados()
  const { espiando } = useDados()
  const podeEditar = podePortal(usuario?.papel, 'editar_crm') && !espiando
  const [nome, setNome] = useState('')
  const [tel, setTel] = useState('')
  const [contatoVenda, setContatoVenda] = useState('')
  const [desc, setDesc] = useState('')
  const [valor, setValor] = useState('')

  function novoContato() {
    if (!usuario || !nome.trim()) return
    alterar((x) => ({ ...x, contatos: [{ id: novoId('ctt'), contaId: usuario.contaId, nome: nome.trim(), telefone: tel.trim(), origem: 'manual', etapa: 'novo', criadoPor: 'Membro', atualizadoEm: dia(0) }, ...x.contatos] }), 'Contato cadastrado', nome)
    setNome('')
    setTel('')
  }

  function novaVenda() {
    const v = Number(valor.replace(',', '.'))
    if (!usuario || !contatoVenda || !desc.trim() || !(v > 0)) return
    alterar((x) => ({
      ...x,
      vendas: [{ id: novoId('v'), contaId: usuario.contaId, contatoId: contatoVenda, descricao: desc.trim(), valor: v, data: dia(0), registradaPor: usuario.nome }, ...x.vendas],
      contatos: x.contatos.map((c) => (c.id === contatoVenda ? { ...c, etapa: 'cliente' } : c)),
    }), 'Venda registrada', `${desc} — ${reais(v)}`)
    setDesc('')
    setValor('')
  }

  const nomeContato = (id: string) => b.contatos.find((c) => c.id === id)?.nome ?? '—'
  return (
    <>
      <Cabecalho titulo="CRM" sub="Contatos e vendas da sua empresa. Os agentes também escrevem aqui." />
      <div className="funil">
        {ETAPAS.map((e) => <div key={e.id} className="funil-etapa"><span>{e.nome}</span><strong>{b.contatos.filter((c) => c.etapa === e.id).length}</strong></div>)}
      </div>
      {podeEditar && (
        <Painel titulo="Novo contato">
          <div className="form-linha">
            <input placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input placeholder="Telefone" value={tel} onChange={(e) => setTel(e.target.value)} />
            <button onClick={novoContato}>Cadastrar</button>
          </div>
        </Painel>
      )}
      <Painel titulo="Contatos">
        {b.contatos.length === 0 ? <Vazio>Nenhum contato ainda.</Vazio> : (
          <table>
            <thead><tr><th>Nome</th><th>Telefone</th><th>Origem</th><th>Quem trouxe</th><th>Etapa</th><th>Atualizado</th></tr></thead>
            <tbody>
              {b.contatos.map((c) => (
                <tr key={c.id}>
                  <td>{c.nome}</td>
                  <td>{c.telefone}</td>
                  <td><Tag cor={c.origem === 'whatsapp' ? 'verde' : 'cinza'}>{c.origem}</Tag></td>
                  <td>{c.criadoPor === 'Agente' ? <Tag cor="roxo">Agente</Tag> : 'Pessoa'}</td>
                  <td>{podeEditar ? (
                    <select value={c.etapa} aria-label={`Etapa de ${c.nome}`} onChange={(e) => alterar((x) => ({ ...x, contatos: x.contatos.map((y) => (y.id === c.id ? { ...y, etapa: e.target.value as EtapaContato, atualizadoEm: dia(0) } : y)) }), 'Etapa do contato alterada', `${c.nome}: ${e.target.value}`)}>
                      {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                    </select>
                  ) : ETAPAS.find((e) => e.id === c.etapa)?.nome}</td>
                  <td>{data(c.atualizadoEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      <Painel titulo="Vendas">
        {podeEditar && (
          <div className="form-linha espaco">
            <select value={contatoVenda} onChange={(e) => setContatoVenda(e.target.value)} aria-label="Contato">
              <option value="">Contato…</option>
              {b.contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <input placeholder="O que foi vendido" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <input placeholder="Valor (R$)" value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" />
            <button onClick={novaVenda}>Registrar venda</button>
          </div>
        )}
        {b.vendas.length === 0 ? <Vazio>Nenhuma venda ainda.</Vazio> : (
          <table>
            <thead><tr><th>Data</th><th>Contato</th><th>Descrição</th><th>Registrada por</th><th className="num">Valor</th></tr></thead>
            <tbody>{b.vendas.map((v) => <tr key={v.id}><td>{data(v.data)}</td><td>{nomeContato(v.contatoId)}</td><td>{v.descricao}</td><td>{v.registradaPor}</td><td className="num">{reais(v.valor)}</td></tr>)}</tbody>
          </table>
        )}
      </Painel>
    </>
  )
}

export function AgentesPortal() {
  const { visivel: b, usuario, alterar, espiando } = useDados()
  const pode = podePortal(usuario?.papel, 'pausar_agente') && !espiando
  const mudar = (id: string, nome: string, pausar: boolean) => alterar((x) => ({ ...x, agentes: x.agentes.map((a) => (a.id === id ? { ...a, status: pausar ? 'pausado' : 'ativo', pausadoPor: pausar ? 'cliente' : undefined } : a)) }), pausar ? 'Agente pausado pelo cliente' : 'Agente voltou a funcionar', nome)
  return (
    <>
      <Cabecalho titulo="Meus agentes" sub="Os agentes que trabalham para a sua empresa" />
      {b.agentes.length === 0 && <Vazio>Nenhum agente ainda. Veja “Contratar”.</Vazio>}
      <div className="lista-cartoes">
        {b.agentes.map((a) => {
          const f = franquiaDe(b, a)
          const modelo = b.modelosagente.find((m) => m.id === a.modeloId)
          const imp = b.implantacoes.find((i) => i.agenteId === a.id && i.etapa !== 'publicado')
          return (
            <article key={a.id} className="cartao">
              <div className="cartao-topo estatico">
                <div>
                  <strong>{a.nome}</strong>
                  <div className="linha-tags"><Tag>{planoPorId(a.planoId)?.nome}</Tag><Tag>{nomeCanal(a.canal)}</Tag><Tag cor={COR_STATUS_AGENTE[a.status]}>{a.status === 'rascunho' ? 'Em preparação' : NOME_STATUS_AGENTE[a.status]}</Tag></div>
                </div>
                {pode && a.status === 'ativo' && <button className="perigo" onClick={() => mudar(a.id, a.nome, true)}>Pausar</button>}
                {pode && a.status === 'pausado' && a.pausadoPor === 'cliente' && <button onClick={() => mudar(a.id, a.nome, false)}>Voltar a funcionar</button>}
              </div>
              <div className="cartao-corpo">
                {modelo && <p className="sub">{modelo.resumo}</p>}
                {a.status === 'pausado' && <p className="mini">{a.pausadoPor === 'cliente' ? 'Pausado por vocês.' : a.pausadoPor === 'limite' ? 'Parou ao chegar no limite de gasto. A LN já foi avisada.' : 'Pausado pela LN.'} Enquanto isso, as mensagens esperam alguém da sua equipe em Conversas.</p>}
                {imp && <p className="mini">{imp.etapa === 'homologar' ? 'Pronto para você experimentar em Aprovar agente.' : `Previsão: ${data(imp.prazo)}.`}</p>}
                {f.incluidas > 0 && a.status !== 'rascunho' && a.status !== 'teste' && <BarraUso pct={f.pct} texto={`${numero(f.usadas)} de ${numero(f.incluidas)} respostas neste mês`} />}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

export function ConsumoPortal() {
  const { visivel: b } = useDados()
  const total = somaConsumo(b.consumo)
  const dias = [...new Set(b.consumo.map((c) => c.data))].sort()
  const porDia = dias.map((d) => b.consumo.filter((c) => c.data === d).reduce((s, c) => s + c.respostas, 0))
  return (
    <>
      <Cabecalho titulo="Consumo" sub="Quanto os seus agentes trabalharam nos últimos 30 dias" />
      <div className="grade-indicadores">
        <Indicador rotulo="Respostas" valor={numero(total.respostas)} />
        <Indicador rotulo="Texto processado" valor={tokensCurto(total.entrada + total.saida)} detalhe="em tokens" />
      </div>
      <Painel titulo="Quanto do plano já foi usado neste mês">
        {b.agentes.filter((a) => !['rascunho', 'teste'].includes(a.status)).map((a) => { const f = franquiaDe(b, a); return f.incluidas > 0 && <div key={a.id} className="espaco"><BarraUso pct={f.pct} texto={`${a.nome}: ${numero(f.usadas)} de ${numero(f.incluidas)}`} />{f.excedente > 0 && <span className="mini">{numero(f.excedente)} respostas além do plano, a {reais(f.preco)} cada: {reais(f.valorExcedente)} até agora, na próxima fatura.</span>}</div> })}
        <p className="mini">Avisamos quando chegar em 80% e em 100%. O agente não para no meio de uma conversa por causa do plano.</p>
      </Painel>
      <Painel titulo="Respostas por dia"><Barras valores={porDia} rotulos={dias.map(data)} formatar={numero} /></Painel>
    </>
  )
}

export function ContratarPortal({ irPara }: { irPara: (r: string) => void }) {
  const { visivel: b, usuario, alterar } = useDados()
  const [feito, setFeito] = useState<string | null>(null)
  const [pedido, setPedido] = useState<string[]>([])
  const { espiando } = useDados()
  const podeContratar = podePortal(usuario?.papel, 'contratar') && !espiando

  function contratar(p: Plano, modeloId?: string) {
    if (!usuario) return
    if (p.id === 'sob-medida') { irPara('chamados'); return }
    const m = b.modelosagente.find((x) => x.id === modeloId)
    const foi = alterar((x) => contratarPlano(x, usuario, p, modeloId), 'Plano contratado', `${m?.nome ?? p.nome}, esperando a assinatura do anexo`, undefined, 'dados', EFEITOS_CONTRATAR)
    if (foi) setFeito(m?.nome ?? p.nome)
  }
  // Interesse vira oportunidade no Hub de Vendas: é assim que a LN decide o que construir primeiro
  function quero(id: string, nome: string) {
    if (!usuario) return
    const conta = b.contas[0]
    const foi = alterar((x) => ({ ...x, oportunidades: [{ id: novoId('op'), titulo: nome, modeloId: id, contaId: conta.id, empresa: conta.nome.replace(/ \(exemplo\)$/, ''), contato: usuario.nome, email: usuario.email, etapa: 'lead', valorMensal: 0, origem: 'cadastro', equipeId: 'eq-comercial', criadaEm: dia(0) }, ...x.oportunidades] }), 'Quer um agente novo', nome, undefined, 'dados', ['oportunidades'])
    if (foi) setPedido([...pedido, id])
  }

  const grupos = [...new Set(PLANOS.map((p) => p.grupo))]
  const prontos = b.modelosagente.filter((m) => m.situacao === 'pronto'), outros = b.modelosagente.filter((m) => m.situacao !== 'pronto').sort((x, y) => x.ordem - y.ordem)
  return (
    <>
      <Cabecalho titulo="Contratar" sub="Escolha um agente ou um plano. Para algo diferente, peça um sob medida." />
      {feito && <Aviso tom="ok">{feito} contratado. Enviamos o anexo do contrato. Depois de assinado, a LN monta o agente e chama você para experimentar antes de ele ir ao ar.</Aviso>}
      {!podeContratar && <Aviso tom="alerta">Só o administrador da sua empresa pode contratar.</Aviso>}
      {([['Agentes prontos', prontos], ['Em breve', outros]] as const).map(([titulo, lista]) => lista.length > 0 && (
        <Painel key={titulo} titulo={titulo}>
          {lista === outros && <p className="sub">Diga qual ajudaria a sua empresa. O mais pedido é feito primeiro.</p>}
          <div className="grade-artigos">
            {lista.map((m) => {
              const plano = PLANOS.find((p) => p.id === m.planoId)!
              const quis = pedido.includes(m.id) || b.oportunidades.some((o) => o.modeloId === m.id && o.etapa !== 'perdida')
              return (
                <article key={m.id} className="cartao-artigo parado">
                  <span className="linha-tags"><strong>{m.nome}</strong>{m.situacao === 'construindo' && <Tag cor="ambar">{SITUACAO_MODELO.construindo}</Tag>}</span>
                  <span className="resumo-artigo">{m.resumo}</span>
                  <span className="mini">{m.situacao === 'pronto' ? '' : 'Previsão: '}{reais(plano.preco_mensal)} por mês, mais {reais(m.implantacao)} de implantação</span>
                  {podeContratar && (m.situacao === 'pronto' ? <button className="pequeno" onClick={() => contratar(plano, m.id)}>Contratar</button> : quis ? <span className="mini pos">Anotado. Avisamos quando ficar pronto.</span> : <button className="secundario pequeno" onClick={() => quero(m.id, m.nome)}>Quero este</button>)}
                </article>
              )
            })}
          </div>
        </Painel>
      ))}
      {grupos.map((g) => (
        <Painel key={g} titulo={g === 'Agentes' ? 'Planos de agente' : g}>
          <div className="grade-planos">
            {PLANOS.filter((p) => p.grupo === g).map((p) => (
              <CartaoPlano key={p.id} p={p} mostrarCusto={false} acao={podeContratar && <button onClick={() => contratar(p)}>{p.id === 'sob-medida' ? 'Pedir sob medida' : b.contratos.some((c) => c.planoId === p.id && c.status !== 'encerrado') ? 'Contratar mais um' : 'Contratar'}</button>} />
            ))}
          </div>
        </Painel>
      ))}
    </>
  )
}

export function ChamadosPortal() {
  const { visivel: b, usuario, alterar } = useDados()
  const { espiando } = useDados()
  const podeAbrir = podePortal(usuario?.papel, 'abrir_chamado') && !espiando
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<'sob_medida' | 'suporte'>(UAI ? 'suporte' : 'sob_medida')
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const chamado = b.chamados.find((c) => c.id === abertoId)

  function abrir() {
    if (!usuario || !titulo.trim()) return
    const foi = alterar((x) => ({ ...x, chamados: [novoChamado(x, { contaId: usuario.contaId, titulo: titulo.trim(), descricao: descricao.trim(), tipo, origem: 'externo', canal: 'portal', categoria: tipo === 'sob_medida' ? 'Novo agente' : 'Dúvida', solicitanteId: usuario.id, prioridade: tipo === 'suporte' && !UAI ? 'alta' : 'media', equipeId: EQUIPE_N1 }), ...x.chamados] }), 'Chamado aberto', titulo)
    if (!foi) return
    setTitulo('')
    setDescricao('')
  }

  return (
    <>
      <Cabecalho titulo="Chamados" sub={UAI ? 'Tire uma dúvida ou conte um problema. A resposta chega aqui.' : 'Peça ajuda ou um agente/automação sob medida'} />
      {podeAbrir && (
        <Painel titulo="Abrir chamado">
          <div className="form-coluna">
            <div className="form-linha">
              <input placeholder="O que você precisa?" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
              {!UAI && <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo">
                <option value="sob_medida">Novo agente ou automação (sob medida)</option>
                <option value="suporte">Problema com algo que já tenho</option>
              </select>}
            </div>
            <textarea placeholder="Explique com suas palavras" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
            <div><button onClick={abrir} disabled={!titulo.trim()}>Enviar chamado</button></div>
          </div>
        </Painel>
      )}
      <Painel titulo="Seus chamados">
        {b.chamados.length === 0 ? <Vazio>Nenhum chamado.</Vazio> : (
          <table>
            <thead><tr><th>Aberto em</th><th>Chamado</th>{!UAI && <th>Tipo</th>}<th>Situação</th>{!UAI && <th>Proposta</th>}</tr></thead>
            <tbody>
              {b.chamados.map((c) => (
                <tr key={c.id} className="clicavel" onClick={() => setAbertoId(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setAbertoId(c.id)}>
                  <td>{data(c.criadoEm)}</td>
                  <td><strong>{c.titulo}</strong><div className="mini">{c.numero} · {c.descricao}</div></td>
                  {!UAI && <td><Tag cor={c.tipo === 'sob_medida' ? 'roxo' : 'cinza'}>{c.tipo === 'sob_medida' ? 'Sob medida' : 'Suporte'}</Tag></td>}
                  <td><Tag cor={c.status === 'entregue' ? 'verde' : c.status === 'recusado' ? 'cinza' : c.status === 'aguardando' ? 'ambar' : 'azul'}>{statusParaQuemPediu(c)}</Tag></td>
                  {!UAI && <td>{c.valorProjeto !== undefined ? `${reais(c.valorProjeto)} + ${reais(c.valorMensal ?? 0)}/mês` : '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      {chamado && <ConversaSolicitante key={chamado.id} chamado={chamado} fechar={() => setAbertoId(null)} />}
    </>
  )
}

export function MembrosPortal() {
  const { visivel: b, usuario, alterar } = useDados()
  const { espiando } = useDados()
  const podeGerir = podePortal(usuario?.papel, 'gerir_membros') && !espiando
  const conta = b.contas[0]
  const pendentes = b.membros.filter((m) => m.status === 'pendente')
  const ativos = b.membros.filter((m) => m.status !== 'pendente')
  const [copiado, setCopiado] = useState(false)

  const mudar = (id: string, mudanca: Partial<{ papel: PapelCliente; status: 'ativo' | 'bloqueado' }>, acao: string, quem: string) =>
    alterar((x) => ({ ...x, membros: x.membros.map((y) => (y.id === id ? { ...y, ...mudanca } : y)) }), acao, quem, undefined, 'acesso')

  return (
    <>
      <Cabecalho titulo="Membros da empresa" sub="Quem da sua empresa entra no portal, e o que cada um pode fazer" />
      {podeGerir && conta && (
        <Painel titulo="Convidar pessoas">
          <p>Mande este código para quem trabalha com você. A pessoa escolhe <strong>Sou cliente → Minha empresa já usa</strong> e digita o código. Você aprova aqui.</p>
          <div className="codigo-convite">
            <code>{conta.codigoConvite}</code>
            <button className="secundario" onClick={() => { navigator.clipboard?.writeText(conta.codigoConvite).catch(() => undefined); setCopiado(true); setTimeout(() => setCopiado(false), 1500) }}>{copiado ? 'Copiado' : 'Copiar código'}</button>
          </div>
        </Painel>
      )}
      {podeGerir && pendentes.length > 0 && (
        <Painel titulo={`Pedidos para entrar (${pendentes.length})`}>
          <ul className="lista-pessoas">
            {pendentes.map((m) => (
              <li key={m.id}>
                <Avatar nome={m.nome} />
                <span className="linha-principal"><strong>{m.nome}</strong><span className="mini">{m.email}</span></span>
                <select defaultValue="operador" id={`papel-${m.id}`} aria-label="Perfil">
                  {PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
                </select>
                <button onClick={() => { const sel = document.getElementById(`papel-${m.id}`) as HTMLSelectElement | null; mudar(m.id, { status: 'ativo', papel: (sel?.value as PapelCliente) ?? 'operador' }, 'Membro aprovado', m.nome) }}>Aprovar</button>
                <button className="perigo" onClick={() => mudar(m.id, { status: 'bloqueado' }, 'Pedido recusado', m.nome)}>Recusar</button>
              </li>
            ))}
          </ul>
        </Painel>
      )}
      <Painel titulo="Pessoas">
        <ul className="lista-pessoas">
          {ativos.map((m) => (
            <li key={m.id}>
              <Avatar nome={m.nome} />
              <span className="linha-principal"><strong>{m.nome} {m.status === 'bloqueado' && <Tag cor="vermelho">Bloqueado</Tag>}</strong><span className="mini">{m.email}</span></span>
              {podeGerir && m.id !== usuario?.id ? (
                <>
                  <select value={m.papel} onChange={(e) => mudar(m.id, { papel: e.target.value as PapelCliente }, 'Perfil alterado', `${m.nome}: ${NOME_PAPEL[e.target.value as PapelCliente]}`)} aria-label={`Perfil de ${m.nome}`}>
                    {PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
                  </select>
                  <button className="secundario" onClick={() => mudar(m.id, { status: m.status === 'ativo' ? 'bloqueado' : 'ativo' }, m.status === 'ativo' ? 'Acesso bloqueado' : 'Acesso desbloqueado', m.nome)}>{m.status === 'ativo' ? 'Bloquear' : 'Desbloquear'}</button>
                </>
              ) : <Tag>{m.papel ? NOME_PAPEL[m.papel] : ''}</Tag>}
            </li>
          ))}
        </ul>
      </Painel>
      <Painel titulo="O que cada perfil faz">
        <ul className="simples">{PAPEIS_CLIENTE.map((p) => <li key={p}><strong>{NOME_PAPEL[p]}:</strong> {DESCRICAO_PAPEL[p]}</li>)}</ul>
      </Painel>
    </>
  )
}

export function ContratosPortal() {
  const { visivel: b } = useDados()
  return (
    <>
      <Cabecalho titulo={UAI ? 'Assinatura e faturas' : 'Contratos e faturas'} sub={UAI ? 'O que você assina e o que foi cobrado' : 'Os documentos e as cobranças da sua empresa com a LN'} />
      <Painel titulo="Faturas">
        {b.faturas.length === 0 ? <Vazio>Nenhuma fatura ainda.</Vazio> : (
          <ul className="lista-pessoas">
            {[...b.faturas].sort((x, y) => y.competencia.localeCompare(x.competencia)).map((f) => (
              <li key={f.id}>
                <details className="linha-principal fatura-itens"><summary><strong>{mesAno(f.competencia)}</strong> <span className="mini">vence em {data(f.vencimento)}</span></summary><ul className="simples">{f.itens.map((i) => <li key={i.nome}><span>{i.nome}</span><span className="num">{reais(i.valor)}</span></li>)}</ul></details>
                <strong className="num">{reais(f.valor)}</strong><TagFatura f={f} />
              </li>
            ))}
          </ul>
        )}
      </Painel>
      <Painel titulo={UAI ? 'O que você aceitou' : 'Contratos'}>
        <table>
          <thead><tr><th>Documento</th><th>Início</th><th className="num">Valor/mês</th><th>Situação</th></tr></thead>
          <tbody>{b.contratos.map((c) => <tr key={c.id}><td>{c.titulo}</td><td>{data(c.inicio)}</td><td className="num">{c.tipo === 'mestre' ? '—' : reais(c.valorMensal * (1 - c.desconto))}</td><td><Tag cor={c.status === 'assinado' ? 'verde' : 'ambar'}>{c.status}</Tag></td></tr>)}</tbody>
        </table>
      </Painel>
    </>
  )
}
