import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { novoChamado } from '../lib/chamados'
import { EQUIPE_N1 } from '../lib/areas'
import { ConversaSolicitante, statusParaQuemPediu } from './Chamado'
import { podePortal, NOME_PAPEL, DESCRICAO_PAPEL, PAPEIS_CLIENTE } from '../lib/permissoes'
import { reais, numero, somaConsumo, data, NOME_TIPO, tokensCurto } from '../lib/formato'
import { Aviso, Barras, Cabecalho, Indicador, Painel, Tag, Vazio, Avatar } from '../components/ui'
import { planoPorId, PLANOS, dia } from '../data/seed'
import { CartaoPlano } from './Comum'
import type { EtapaContato, PapelCliente, Plano } from '../types'


const ETAPAS: { id: EtapaContato; nome: string }[] = [
  { id: 'novo', nome: 'Novo' },
  { id: 'conversando', nome: 'Conversando' },
  { id: 'proposta', nome: 'Proposta' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'perdido', nome: 'Perdido' },
]

export function InicioPortal({ irPara }: { irPara: (r: string) => void }) {
  const { visivel: b, usuario } = useDados()
  const conta = b.contas[0]
  if (!conta || !usuario) return null
  const cons = somaConsumo(b.consumo)
  const franquia = b.agentes.reduce((s, a) => s + (planoPorId(a.planoId)?.respostas_incluidas ?? 0), 0)
  const pendentes = b.membros.filter((m) => m.status === 'pendente').length
  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario.nome.split(' ')[0]}`} sub={`${conta.nome} · ${NOME_TIPO[conta.tipo]}`} />
      {conta.observacao && <Aviso>{conta.observacao}</Aviso>}
      {conta.status === 'negociacao' && <Aviso tom="alerta">Sua conta está sendo preparada. A equipe da LN vai entrar em contato. Enquanto isso, você já pode conhecer os planos e abrir chamados.</Aviso>}
      {pendentes > 0 && podePortal(usuario.papel, 'gerir_membros') && <Aviso tom="alerta">{pendentes} {pendentes === 1 ? 'pessoa pediu' : 'pessoas pediram'} para entrar na sua empresa. <button className="texto" onClick={() => irPara('membros')}>Ver pedidos</button></Aviso>}
      <div className="grade-indicadores">
        <Indicador rotulo="Agentes" valor={String(b.agentes.length)} detalhe={`${b.agentes.filter((a) => a.status === 'ativo').length} ativos`} />
        <Indicador rotulo="Respostas (30 dias)" valor={numero(cons.respostas)} detalhe={franquia ? `de ${numero(franquia)} incluídas` : undefined} />
        <Indicador rotulo="Contatos" valor={String(b.contatos.length)} detalhe={`${b.contatos.filter((c) => c.criadoPor === 'Agente').length} trazidos pelos agentes`} />
        <Indicador rotulo="Vendas registradas" valor={reais(b.vendas.reduce((s, v) => s + v.valor, 0))} />
      </div>
      <Painel titulo="Atalhos">
        <div className="atalhos">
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
  const { visivel: b } = useDados()
  return (
    <>
      <Cabecalho titulo="Meus agentes" sub="Os agentes que trabalham para a sua empresa" />
      {b.agentes.length === 0 && <Vazio>Nenhum agente ainda. Veja “Contratar”.</Vazio>}
      <div className="lista-cartoes">
        {b.agentes.map((a) => {
          const plano = planoPorId(a.planoId)
          const cons = somaConsumo(b.consumo.filter((c) => c.agenteId === a.id))
          const franquia = plano?.respostas_incluidas ?? 0
          const uso = franquia ? Math.min(100, (cons.respostas / franquia) * 100) : 0
          return (
            <article key={a.id} className="cartao">
              <div className="cartao-topo estatico">
                <div>
                  <strong>{a.nome}</strong>
                  <div className="linha-tags"><Tag>{plano?.nome}</Tag><Tag cor={a.status === 'ativo' ? 'verde' : 'ambar'}>{a.status === 'ativando' ? 'ativando (aguardando assinatura)' : a.status}</Tag></div>
                </div>
              </div>
              <div className="cartao-corpo">
                <div className="uso">
                  <div className="uso-texto"><span>{numero(cons.respostas)} de {numero(franquia)} respostas no mês</span></div>
                  <div className="uso-barra"><div style={{ width: `${uso}%` }} className={uso > 90 ? 'alto' : ''} /></div>
                </div>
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
      <Painel titulo="Respostas por dia"><Barras valores={porDia} rotulos={dias.map(data)} formatar={numero} /></Painel>
    </>
  )
}

export function ContratarPortal({ irPara }: { irPara: (r: string) => void }) {
  const { visivel: b, usuario, alterar } = useDados()
  const [feito, setFeito] = useState<string | null>(null)
  const { espiando } = useDados()
  const podeContratar = podePortal(usuario?.papel, 'contratar') && !espiando

  function contratar(p: Plano) {
    if (!usuario) return
    if (p.id === 'sob-medida') { irPara('chamados'); return }
    const contratoId = novoId('ct')
    const ehAgente = p.grupo !== 'CRM' || p.id === 'copiloto'
    alterar((x) => {
      const conta = x.contas.find((c) => c.id === usuario.contaId)!
      return {
        ...x,
        contratos: [...x.contratos, { id: contratoId, contaId: conta.id, tipo: 'anexo', planoId: p.id, titulo: `Anexo: ${p.nome}`, status: 'enviado', inicio: dia(0), valorMensal: p.preco_mensal, desconto: conta.desconto }],
        agentes: ehAgente ? [...x.agentes, { id: novoId('ag'), contaId: conta.id, contratoId, planoId: p.id, nome: p.nome, canal: p.whatsapp ? 'whatsapp' : 'crm', status: 'ativando', chave: 'agt_live_' + Math.random().toString(16).slice(2, 12) }] : x.agentes,
      }
    }, 'Plano contratado', `${p.nome} — aguardando assinatura do anexo`)
    setFeito(p.nome)
  }

  const grupos = [...new Set(PLANOS.map((p) => p.grupo))]
  return (
    <>
      <Cabecalho titulo="Contratar" sub="Escolha um plano. Para algo diferente, peça um sob medida." />
      {feito && <Aviso tom="ok">{feito} contratado. Enviamos o anexo do contrato; o agente fica “ativando” até a assinatura.</Aviso>}
      {!podeContratar && <Aviso tom="alerta">Só o administrador da sua empresa pode contratar.</Aviso>}
      {grupos.map((g) => (
        <Painel key={g} titulo={g}>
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
  const [tipo, setTipo] = useState<'sob_medida' | 'suporte'>('sob_medida')
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const chamado = b.chamados.find((c) => c.id === abertoId)

  function abrir() {
    if (!usuario || !titulo.trim()) return
    const foi = alterar((x) => ({ ...x, chamados: [novoChamado(x, { contaId: usuario.contaId, titulo: titulo.trim(), descricao: descricao.trim(), tipo, origem: 'externo', canal: 'portal', categoria: tipo === 'sob_medida' ? 'Novo agente' : 'Dúvida', solicitanteId: usuario.id, prioridade: tipo === 'suporte' ? 'alta' : 'media', equipeId: EQUIPE_N1 }), ...x.chamados] }), 'Chamado aberto', titulo)
    if (!foi) return
    setTitulo('')
    setDescricao('')
  }

  return (
    <>
      <Cabecalho titulo="Chamados" sub="Peça ajuda ou um agente/automação sob medida" />
      {podeAbrir && (
        <Painel titulo="Abrir chamado">
          <div className="form-coluna">
            <div className="form-linha">
              <input placeholder="O que você precisa?" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
              <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo">
                <option value="sob_medida">Novo agente ou automação (sob medida)</option>
                <option value="suporte">Problema com algo que já tenho</option>
              </select>
            </div>
            <textarea placeholder="Explique com suas palavras" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
            <div><button onClick={abrir} disabled={!titulo.trim()}>Enviar chamado</button></div>
          </div>
        </Painel>
      )}
      <Painel titulo="Seus chamados">
        {b.chamados.length === 0 ? <Vazio>Nenhum chamado.</Vazio> : (
          <table>
            <thead><tr><th>Aberto em</th><th>Chamado</th><th>Tipo</th><th>Situação</th><th>Proposta</th></tr></thead>
            <tbody>
              {b.chamados.map((c) => (
                <tr key={c.id} className="clicavel" onClick={() => setAbertoId(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setAbertoId(c.id)}>
                  <td>{data(c.criadoEm)}</td>
                  <td><strong>{c.titulo}</strong><div className="mini">{c.numero} · {c.descricao}</div></td>
                  <td><Tag cor={c.tipo === 'sob_medida' ? 'roxo' : 'cinza'}>{c.tipo === 'sob_medida' ? 'Sob medida' : 'Suporte'}</Tag></td>
                  <td><Tag cor={c.status === 'entregue' ? 'verde' : c.status === 'recusado' ? 'cinza' : c.status === 'aguardando' ? 'ambar' : 'azul'}>{statusParaQuemPediu(c)}</Tag></td>
                  <td>{c.valorProjeto !== undefined ? `${reais(c.valorProjeto)} + ${reais(c.valorMensal ?? 0)}/mês` : '—'}</td>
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
      <Cabecalho titulo="Contratos" sub="Os documentos da sua empresa com a LN" />
      <Painel>
        <table>
          <thead><tr><th>Documento</th><th>Início</th><th className="num">Valor/mês</th><th>Situação</th></tr></thead>
          <tbody>{b.contratos.map((c) => <tr key={c.id}><td>{c.titulo}</td><td>{data(c.inicio)}</td><td className="num">{c.tipo === 'mestre' ? '—' : reais(c.valorMensal * (1 - c.desconto))}</td><td><Tag cor={c.status === 'assinado' ? 'verde' : 'ambar'}>{c.status}</Tag></td></tr>)}</tbody>
        </table>
      </Painel>
    </>
  )
}
