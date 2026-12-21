import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { pode, NOME_PAPEL, PAPEIS_CLIENTE } from '../lib/permissoes'
import { reais, numero, somaConsumo, data, NOME_TIPO } from '../lib/formato'
import { Aviso, Cabecalho, Indicador, Painel, Tag, Vazio } from '../components/ui'
import { planoPorId } from '../data/seed'
import type { EtapaContato, PapelCliente } from '../types'

const ETAPAS: { id: EtapaContato; nome: string }[] = [
  { id: 'novo', nome: 'Novo' },
  { id: 'conversando', nome: 'Conversando' },
  { id: 'proposta', nome: 'Proposta' },
  { id: 'cliente', nome: 'Cliente' },
  { id: 'perdido', nome: 'Perdido' },
]

export function InicioCliente() {
  const { visivel: b, usuario } = useDados()
  const conta = b.contas[0]
  if (!conta || !usuario) return null
  const cons = somaConsumo(b.consumo)
  const franquia = b.agentes.reduce((s, a) => s + (planoPorId(a.planoId)?.respostas_incluidas ?? 0), 0)
  const vendas = b.vendas.reduce((s, v) => s + v.valor, 0)
  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario.nome}`} sub={`${conta.nome} · ${NOME_TIPO[conta.tipo]}`} />
      {conta.observacao && <Aviso>{conta.observacao}</Aviso>}
      <div className="grade-indicadores">
        <Indicador rotulo="Agentes" valor={String(b.agentes.length)} detalhe={`${b.agentes.filter((a) => a.status === 'ativo').length} ativos`} />
        <Indicador rotulo="Respostas (30 dias)" valor={numero(cons.respostas)} detalhe={franquia ? `de ${numero(franquia)} incluídas` : undefined} />
        <Indicador rotulo="Contatos" valor={String(b.contatos.length)} detalhe={`${b.contatos.filter((c) => c.criadoPor === 'Agente').length} trazidos pelos agentes`} />
        <Indicador rotulo="Vendas registradas" valor={reais(vendas)} />
      </div>
      <Painel titulo="O que você vê aqui">
        <p>Esta é a visão de um membro de cliente: só aparecem os dados da sua conta. As outras empresas não existem pra você, e você não vê os custos internos da empresa principal.</p>
      </Painel>
    </>
  )
}

export function Crm() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeEditar = usuario ? pode(usuario.papel, 'editar_crm') : false
  const [nome, setNome] = useState('')
  const [tel, setTel] = useState('')
  const [contatoVenda, setContatoVenda] = useState('')
  const [desc, setDesc] = useState('')
  const [valor, setValor] = useState('')

  function novoContato() {
    if (!usuario || !nome.trim()) return
    alterar((x) => ({ ...x, contatos: [{ id: novoId('ctt'), contaId: usuario.contaId, nome: nome.trim(), telefone: tel.trim(), origem: 'manual', etapa: 'novo', criadoPor: 'Membro', atualizadoEm: new Date().toISOString().slice(0, 10) }, ...x.contatos] }), 'Contato cadastrado', nome)
    setNome('')
    setTel('')
  }

  function novaVenda() {
    const v = Number(valor.replace(',', '.'))
    if (!usuario || !contatoVenda || !desc.trim() || !(v > 0)) return
    alterar((x) => ({
      ...x,
      vendas: [{ id: novoId('v'), contaId: usuario.contaId, contatoId: contatoVenda, descricao: desc.trim(), valor: v, data: new Date().toISOString().slice(0, 10), registradaPor: usuario.nome }, ...x.vendas],
      contatos: x.contatos.map((c) => (c.id === contatoVenda ? { ...c, etapa: 'cliente' } : c)),
    }), 'Venda registrada', `${desc} — ${reais(v)}`)
    setDesc('')
    setValor('')
  }

  const nomeContato = (id: string) => b.contatos.find((c) => c.id === id)?.nome ?? '—'
  return (
    <>
      <Cabecalho titulo="CRM" sub="Contatos e vendas da sua conta. Os agentes também escrevem aqui." />
      <div className="funil">
        {ETAPAS.map((e) => (
          <div key={e.id} className="funil-etapa">
            <span>{e.nome}</span>
            <strong>{b.contatos.filter((c) => c.etapa === e.id).length}</strong>
          </div>
        ))}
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
                  <td>
                    {podeEditar ? (
                      <select value={c.etapa} onChange={(e) => alterar((x) => ({ ...x, contatos: x.contatos.map((y) => (y.id === c.id ? { ...y, etapa: e.target.value as EtapaContato, atualizadoEm: new Date().toISOString().slice(0, 10) } : y)) }), 'Etapa do contato alterada', `${c.nome}: ${e.target.value}`)}>
                        {ETAPAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                      </select>
                    ) : ETAPAS.find((e) => e.id === c.etapa)?.nome}
                  </td>
                  <td>{data(c.atualizadoEm)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      <Painel titulo="Vendas">
        {podeEditar && (
          <div className="form-linha">
            <select value={contatoVenda} onChange={(e) => setContatoVenda(e.target.value)}>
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
            <tbody>
              {b.vendas.map((v) => (
                <tr key={v.id}><td>{data(v.data)}</td><td>{nomeContato(v.contatoId)}</td><td>{v.descricao}</td><td>{v.registradaPor}</td><td className="num">{reais(v.valor)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
    </>
  )
}

export function Membros() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_membros') : false
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<PapelCliente>('operador')

  function convidar() {
    if (!usuario || !nome.trim() || !email.includes('@')) return
    alterar((x) => ({ ...x, membros: [...x.membros, { id: novoId('m'), contaId: usuario.contaId, nome: nome.trim(), email: email.trim(), papel, ativo: true }] }), 'Membro convidado', `${nome} como ${NOME_PAPEL[papel]}`)
    setNome('')
    setEmail('')
  }

  return (
    <>
      <Cabecalho titulo="Membros da conta" sub="Quem faz login no CRM da sua empresa" />
      {podeGerir && (
        <Painel titulo="Convidar membro">
          <div className="form-linha">
            <input placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
            <select value={papel} onChange={(e) => setPapel(e.target.value as PapelCliente)}>
              {PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
            </select>
            <button onClick={convidar}>Convidar</button>
          </div>
          <p className="mini">Na versão real, o convite chega por e-mail e a pessoa cria a própria senha. Ninguém compartilha senha.</p>
        </Painel>
      )}
      <Painel>
        <table>
          <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th>{podeGerir && <th />}</tr></thead>
          <tbody>
            {b.membros.map((m) => (
              <tr key={m.id}>
                <td>{m.nome}</td>
                <td>{m.email}</td>
                <td>
                  {podeGerir && m.id !== usuario?.id ? (
                    <select value={m.papel} onChange={(e) => alterar((x) => ({ ...x, membros: x.membros.map((y) => (y.id === m.id ? { ...y, papel: e.target.value as PapelCliente } : y)) }), 'Papel alterado', `${m.nome}: ${NOME_PAPEL[e.target.value as PapelCliente]}`)}>
                      {PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
                    </select>
                  ) : <Tag>{NOME_PAPEL[m.papel]}</Tag>}
                </td>
                <td>{m.ativo ? <Tag cor="verde">Ativo</Tag> : <Tag>Desativado</Tag>}</td>
                {podeGerir && (
                  <td>{m.id !== usuario?.id && <button className="secundario" onClick={() => alterar((x) => ({ ...x, membros: x.membros.map((y) => (y.id === m.id ? { ...y, ativo: !y.ativo } : y)) }), m.ativo ? 'Acesso desativado' : 'Acesso reativado', m.nome)}>{m.ativo ? 'Desativar' : 'Reativar'}</button>}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Painel>
    </>
  )
}
