import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { pode, NOME_PAPEL, NOME_ACAO, PAPEIS_INTERNOS, PAPEIS_CLIENTE, TODAS_ACOES } from '../lib/permissoes'
import { custoConta, receitaConta, precoCheioConta, reais, NOME_TIPO, somaConsumo, data, numero } from '../lib/formato'
import { Barras, Cabecalho, Indicador, Painel, Tag, Vazio, Aviso } from '../components/ui'
import { EMPRESA_PRINCIPAL, PLANOS, planoPorId } from '../data/seed'
import type { Conta, PapelInterno, TipoConta } from '../types'

export function PainelGeral() {
  const { visivel: b, usuario } = useDados()
  const verCustos = usuario ? pode(usuario.papel, 'ver_custos') : false
  const clientes = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  const linhas = clientes.map((c) => {
    const receita = receitaConta(b, c.id)
    const custo = custoConta(b, c)
    return { c, receita, cheio: precoCheioConta(b, c.id), custo, margem: receita - custo.total }
  })
  const receita = linhas.reduce((s, l) => s + l.receita, 0)
  const custo = linhas.reduce((s, l) => s + l.custo.total, 0)
  const descontos = linhas.reduce((s, l) => s + (l.cheio - l.receita), 0)
  const cons = somaConsumo(b.consumo)

  const dias = [...new Set(b.consumo.map((c) => c.data))].sort()
  const custoDia = dias.map((d) => b.consumo.filter((c) => c.data === d).reduce((s, c) => s + c.custoIA + c.custoWhats, 0))

  return (
    <>
      <Cabecalho titulo="Painel geral" sub="Todas as contas, últimos 30 dias" />
      <div className="grade-indicadores">
        <Indicador rotulo="Receita mensal" valor={reais(receita)} detalhe={`${reais(descontos)} em descontos`} />
        {verCustos && <Indicador rotulo="Custo (30 dias)" valor={reais(custo)} detalhe="IA + WhatsApp + plataforma + impostos" />}
        {verCustos && <Indicador rotulo="Margem" valor={reais(receita - custo)} tom={receita - custo >= 0 ? 'bom' : 'ruim'} />}
        <Indicador rotulo="Respostas dos agentes" valor={numero(cons.respostas)} detalhe={`${b.agentes.filter((a) => a.status === 'ativo').length} agentes ativos`} />
        <Indicador rotulo="Chamados abertos" valor={String(b.chamados.filter((c) => !['entregue', 'recusado'].includes(c.status)).length)} />
      </div>

      {verCustos && (
        <Painel titulo="Custo por dia (IA + WhatsApp)">
          <Barras valores={custoDia} rotulos={dias.map(data)} formatar={reais} />
        </Painel>
      )}

      <Painel titulo="Resultado por conta">
        <table>
          <thead>
            <tr>
              <th>Conta</th>
              <th>Tipo</th>
              <th className="num">Preço cheio</th>
              <th className="num">Cobrado</th>
              {verCustos && <th className="num">Custo</th>}
              {verCustos && <th className="num">Margem</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.c.id}>
                <td>
                  {l.c.nome}
                  {l.c.desconto === 1 && <div className="mini">Parceiro fundador: não paga mensalidade, mas o custo aparece aqui</div>}
                </td>
                <td><TagTipo tipo={l.c.tipo} /></td>
                <td className="num">{reais(l.cheio)}</td>
                <td className="num">{reais(l.receita)}</td>
                {verCustos && <td className="num">{reais(l.custo.total)}</td>}
                {verCustos && <td className={`num ${l.margem < 0 ? 'neg' : 'pos'}`}>{reais(l.margem)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Painel>
    </>
  )
}

export function TagTipo({ tipo }: { tipo: TipoConta }) {
  const cor = tipo === 'parceiro' ? 'roxo' : tipo === 'cliente' ? 'azul' : tipo === 'direto' ? 'verde' : 'cinza'
  return <Tag cor={cor}>{NOME_TIPO[tipo]}</Tag>
}

export function Contas() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_contas') : false
  const verCustos = usuario ? pode(usuario.papel, 'ver_custos') : false
  const [aberta, setAberta] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<TipoConta>('cliente')

  function criar() {
    if (!nome.trim()) return
    const conta: Conta = { id: novoId('conta'), nome: nome.trim(), tipo, status: 'negociacao', desconto: 0, criadaEm: new Date().toISOString().slice(0, 10), responsavel: usuario?.nome ?? '' }
    alterar(
      (x) => ({
        ...x,
        contas: [...x.contas, conta],
        contratos: [...x.contratos, { id: novoId('ct'), contaId: conta.id, tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'rascunho', inicio: conta.criadaEm, valorMensal: 0, desconto: 0 }],
      }),
      'Conta criada',
      `${conta.nome} (${NOME_TIPO[tipo]})`,
      conta.id,
    )
    setNome('')
  }

  const clientes = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  return (
    <>
      <Cabecalho titulo="Contas" sub="Cada cliente tem a própria conta, isolada das outras" />
      {podeGerir && (
        <Painel titulo="Nova conta">
          <div className="form-linha">
            <input placeholder="Nome da empresa ou pessoa" value={nome} onChange={(e) => setNome(e.target.value)} />
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoConta)}>
              <option value="parceiro">Parceiro</option>
              <option value="cliente">Cliente</option>
              <option value="direto">Usuário final direto</option>
            </select>
            <button onClick={criar}>Criar conta</button>
          </div>
          <p className="mini">A conta já nasce com um contrato-mestre em rascunho.</p>
        </Painel>
      )}
      <div className="lista-cartoes">
        {clientes.map((c) => {
          const membros = b.membros.filter((m) => m.contaId === c.id)
          const agentes = b.agentes.filter((a) => a.contaId === c.id)
          const contatos = b.contatos.filter((x) => x.contaId === c.id)
          const custo = custoConta(b, c)
          const aberto = aberta === c.id
          return (
            <article key={c.id} className={`cartao ${aberto ? 'aberto' : ''}`}>
              <button className="cartao-topo" onClick={() => setAberta(aberto ? null : c.id)}>
                <div>
                  <strong>{c.nome}</strong>
                  <div className="linha-tags">
                    <TagTipo tipo={c.tipo} />
                    <Tag cor={c.status === 'ativa' ? 'verde' : c.status === 'negociacao' ? 'ambar' : 'cinza'}>{c.status === 'negociacao' ? 'Em negociação' : c.status === 'ativa' ? 'Ativa' : 'Pausada'}</Tag>
                    {c.desconto > 0 && <Tag cor="roxo">{Math.round(c.desconto * 100)}% de desconto</Tag>}
                  </div>
                </div>
                <div className="cartao-numeros">
                  <span>{membros.length} membros</span>
                  <span>{agentes.length} agentes</span>
                  <span>{contatos.length} contatos</span>
                </div>
              </button>
              {aberto && (
                <div className="cartao-corpo">
                  {c.observacao && <Aviso>{c.observacao}</Aviso>}
                  <div className="duas-colunas">
                    <div>
                      <h3>Membros (fazem login)</h3>
                      {membros.length ? (
                        <ul className="simples">{membros.map((m) => <li key={m.id}>{m.nome} <Tag>{NOME_PAPEL[m.papel]}</Tag></li>)}</ul>
                      ) : <Vazio>Nenhum membro ainda.</Vazio>}
                    </div>
                    <div>
                      <h3>Agentes ativos</h3>
                      {agentes.length ? (
                        <ul className="simples">{agentes.map((a) => <li key={a.id}>{a.nome} <Tag cor="verde">{planoPorId(a.planoId)?.nome}</Tag></li>)}</ul>
                      ) : <Vazio>Nenhum agente ainda.</Vazio>}
                    </div>
                  </div>
                  <div className="grade-indicadores pequena">
                    <Indicador rotulo="Cobrado por mês" valor={reais(receitaConta(b, c.id))} />
                    {verCustos && <Indicador rotulo="Custo IA (30d)" valor={reais(custo.ia)} />}
                    {verCustos && <Indicador rotulo="Custo WhatsApp (30d)" valor={reais(custo.whats)} />}
                    {verCustos && <Indicador rotulo="Custo total" valor={reais(custo.total)} />}
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}

export function Contratos() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_contratos') : false
  const nomeConta = (id: string) => b.contas.find((c) => c.id === id)?.nome ?? id
  const [conta, setConta] = useState('')
  const [plano, setPlano] = useState(PLANOS[0].id)

  function avancar(id: string) {
    const ct = b.contratos.find((c) => c.id === id)!
    const prox = ct.status === 'rascunho' ? 'enviado' : ct.status === 'enviado' ? 'assinado' : ct.status
    alterar(
      (x) => ({
        ...x,
        contratos: x.contratos.map((c) => (c.id === id ? { ...c, status: prox } : c)),
        agentes: x.agentes.map((a) => (a.contratoId === id && prox === 'assinado' && a.status === 'ativando' ? { ...a, status: 'ativo' } : a)),
        contas: x.contas.map((c) => (c.id === ct.contaId && prox === 'assinado' && c.status === 'negociacao' ? { ...c, status: 'ativa' } : c)),
      }),
      prox === 'enviado' ? 'Contrato enviado para assinatura' : 'Contrato assinado',
      `${ct.titulo} — ${nomeConta(ct.contaId)}`,
      ct.contaId,
    )
  }

  function novoAnexo() {
    const p = planoPorId(plano)
    const c = b.contas.find((x) => x.id === conta)
    if (!p || !c) return
    alterar(
      (x) => ({ ...x, contratos: [...x.contratos, { id: novoId('ct'), contaId: c.id, tipo: 'anexo', planoId: p.id, titulo: `Anexo: ${p.nome}`, status: 'rascunho', inicio: new Date().toISOString().slice(0, 10), valorMensal: p.preco_mensal, desconto: c.desconto }] }),
      'Anexo criado',
      `${p.nome} para ${c.nome}`,
      c.id,
    )
  }

  const contas = b.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  return (
    <>
      <Cabecalho titulo="Contratos" sub="Um contrato-mestre por conta e um anexo para cada plano ou agente" />
      {podeGerir && (
        <Painel titulo="Novo anexo">
          <div className="form-linha">
            <select value={conta} onChange={(e) => setConta(e.target.value)}>
              <option value="">Escolha a conta…</option>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <select value={plano} onChange={(e) => setPlano(e.target.value)}>
              {PLANOS.map((p) => <option key={p.id} value={p.id}>{p.nome} — {reais(p.preco_mensal)}/mês</option>)}
            </select>
            <button onClick={novoAnexo} disabled={!conta}>Criar anexo</button>
          </div>
        </Painel>
      )}
      <Painel>
        <table>
          <thead><tr><th>Conta</th><th>Documento</th><th>Início</th><th className="num">Valor/mês</th><th>Status</th>{podeGerir && <th />}</tr></thead>
          <tbody>
            {b.contratos.map((c) => (
              <tr key={c.id}>
                <td>{nomeConta(c.contaId)}</td>
                <td>{c.titulo}</td>
                <td>{data(c.inicio)}</td>
                <td className="num">{c.tipo === 'mestre' ? '—' : `${reais(c.valorMensal * (1 - c.desconto))}${c.desconto ? ` (de ${reais(c.valorMensal)})` : ''}`}</td>
                <td><Tag cor={c.status === 'assinado' ? 'verde' : c.status === 'enviado' ? 'ambar' : 'cinza'}>{c.status}</Tag></td>
                {podeGerir && <td>{(c.status === 'rascunho' || c.status === 'enviado') && <button className="secundario" onClick={() => avancar(c.id)}>{c.status === 'rascunho' ? 'Enviar' : 'Marcar assinado'}</button>}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mini">Na versão real a assinatura vem de um serviço de assinatura eletrônica. Aqui é só um botão.</p>
      </Painel>
    </>
  )
}

export function Equipe() {
  const { banco, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_equipe') : false
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<PapelInterno>('suporte')
  const equipe = banco.membros.filter((m) => m.contaId === EMPRESA_PRINCIPAL)

  function convidar() {
    if (!nome.trim() || !email.includes('@')) return
    alterar((x) => ({ ...x, membros: [...x.membros, { id: novoId('m'), contaId: EMPRESA_PRINCIPAL, nome: nome.trim(), email: email.trim(), papel, ativo: true }] }), 'Membro interno adicionado', `${nome} como ${NOME_PAPEL[papel]}`, EMPRESA_PRINCIPAL)
    setNome('')
    setEmail('')
  }

  return (
    <>
      <Cabecalho titulo="Equipe interna" sub="Quem trabalha na empresa principal e o papel de cada um" />
      {podeGerir && (
        <Painel titulo="Adicionar pessoa">
          <div className="form-linha">
            <input placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
            <select value={papel} onChange={(e) => setPapel(e.target.value as PapelInterno)}>
              {PAPEIS_INTERNOS.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
            </select>
            <button onClick={convidar}>Adicionar</button>
          </div>
        </Painel>
      )}
      <Painel>
        <table>
          <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th>{podeGerir && <th />}</tr></thead>
          <tbody>
            {equipe.map((m) => (
              <tr key={m.id}>
                <td>{m.nome}</td>
                <td>{m.email}</td>
                <td><Tag cor="roxo">{NOME_PAPEL[m.papel]}</Tag></td>
                <td>{m.ativo ? <Tag cor="verde">Ativo</Tag> : <Tag>Desativado</Tag>}</td>
                {podeGerir && (
                  <td>
                    {m.id !== usuario?.id && (
                      <button className="secundario" onClick={() => alterar((x) => ({ ...x, membros: x.membros.map((y) => (y.id === m.id ? { ...y, ativo: !y.ativo } : y)) }), m.ativo ? 'Acesso desativado' : 'Acesso reativado', m.nome, EMPRESA_PRINCIPAL)}>
                        {m.ativo ? 'Desativar' : 'Reativar'}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Painel>
    </>
  )
}

export function Permissoes() {
  const papeis = [...PAPEIS_INTERNOS, ...PAPEIS_CLIENTE]
  return (
    <>
      <Cabecalho titulo="Quem pode o quê" sub="A tabela de permissões usada em todo o CRM" />
      <Aviso>
        Internos veem todas as contas (cada um só nas áreas do seu papel). Membros de cliente veem só a própria conta. No sistema real, essas mesmas regras ficam no banco de dados, não só na tela.
      </Aviso>
      <Painel>
        <div className="rolagem">
          <table className="matriz">
            <thead>
              <tr>
                <th>Ação</th>
                {papeis.map((p) => <th key={p} className={PAPEIS_CLIENTE.includes(p as never) ? 'col-cliente' : 'col-interno'}>{NOME_PAPEL[p]}</th>)}
              </tr>
            </thead>
            <tbody>
              {TODAS_ACOES.map((a) => (
                <tr key={a}>
                  <td>{NOME_ACAO[a]}</td>
                  {papeis.map((p) => <td key={p} className="centro">{pode(p, a) ? <span className="sim" aria-label="sim">✓</span> : <span className="nao" aria-label="não">·</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>
    </>
  )
}
