import { useState, type ReactNode } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar } from '../lib/acessos'
import { NOME_PAPEL, PAPEIS_CLIENTE } from '../lib/permissoes'
import {
  assinaturaDe, plural, reais, data, dataHora, numero, receitaConta, custoConta, NOME_TIPO, NOME_PRIORIDADE, mesAno,
} from '../lib/formato'
import { Aviso, Avatar, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, TagFatura, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, planoPorId, gerarCodigoConvite, dia } from '../data/base'
import { TIPO_PADRAO, UAI } from '../data/edicao'
import { emAberto, novoChamado } from '../lib/chamados'
import { abrirChamado, nomeEquipe, EQUIPE_N1 } from '../lib/areas'
import { franquiaDe, resultadosDe } from '../lib/operacao'
import { COR_RISCO, NOME_RISCO, riscoDe } from '../lib/risco'
import { TagAgente } from './Agentes'
import { ListaConversas } from './Conversas'
import { AgendaDaConta } from './Agenda'
import { TagTipo } from './Vendas'
import { TagStatusChamado } from './Chamado'
import { LinkDeAcesso } from './MinhaConta'
import type { Conta, Membro, PapelCliente, TipoConta } from '../types'


export const irPara = (caminho: string) => { window.location.hash = `/${caminho}` }

function TagStatusConta({ status }: { status: Conta['status'] }) {
  return <Tag cor={status === 'ativa' ? 'verde' : status === 'negociacao' ? 'ambar' : 'cinza'}>{status === 'negociacao' ? 'Em negociação' : status === 'ativa' ? 'Ativa' : 'Pausada'}</Tag>
}

function TagStatusMembro({ status }: { status: Membro['status'] }) {
  return status === 'ativo' ? <Tag cor="verde">Ativo</Tag> : status === 'pendente' ? <Tag cor="ambar">Esperando aprovação</Tag> : <Tag cor="vermelho">Bloqueado</Tag>
}

// =====================================================================
// Lista de contas (Hub de Vendas e Atendimento) + visão 360 de cada uma
// =====================================================================
export function ListaContas({ base, abrirId, modo }: { base: string; abrirId?: string; modo: 'vendas' | 'atendimento' }) {
  const { banco, operar } = useDados()
  const acesso = useAcesso()
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'' | TipoConta>('')
  const [nova, setNova] = useState(false)
  const [nome, setNome] = useState('')
  const [novoTipo, setNovoTipo] = useState<TipoConta>(TIPO_PADRAO)
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const contas = acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL))

  if (abrirId && contas.some((c) => c.id === abrirId)) return <Cliente360 contaId={abrirId} voltar={() => irPara(base)} modo={modo} />

  const podeCriar = modo === 'vendas' && acesso.pode('contas', 'criar')
  function criar() {
    if (!nome.trim()) return
    const c: Conta = { id: novoId('conta'), nome: nome.trim(), tipo: novoTipo, status: 'negociacao', desconto: 0, criadaEm: dia(0), donoId: acesso.usuario?.id, codigoConvite: gerarCodigoConvite(nome) }
    const foi = operar('criarConta', { conta: c }, 'Conta criada', `${c.nome} (${NOME_TIPO[novoTipo]})`, c.id)
    if (!foi) return
    setNome('')
    setNova(false)
    irPara(`${base}/${c.id}`)
  }

  const lista = contas.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()) && (!tipo || c.tipo === tipo))
  return (
    <>
      <Cabecalho titulo={modo === 'vendas' ? 'Contas' : 'Clientes'} sub={modo === 'vendas' ? 'Cada cliente tem a própria conta, isolada das outras' : 'Abra um cliente para ver tudo dele num lugar só'} acoes={podeCriar && <button onClick={() => setNova(true)}>Nova conta</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar cliente" />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo de conta">
          <option value="">Todos os tipos</option>
          <option value="parceiro">Parceiros</option>
          <option value="cliente">Clientes</option>
          <option value="direto">{UAI ? 'Assinantes' : 'Usuários finais diretos'}</option>
        </select>
      </div>
      <div className="lista-linhas">
        {lista.map((c) => {
          const dono = internos.find((m) => m.id === c.donoId)
          const abertos = banco.chamados.filter((x) => x.contaId === c.id && emAberto(x)).length
          const pendentes = banco.membros.filter((m) => m.contaId === c.id && m.status === 'pendente').length
          const risco = modo === 'vendas' ? riscoDe(banco, c) : null
          return (
            <button key={c.id} className="linha-item" onClick={() => irPara(`${base}/${c.id}`)}>
              <Avatar nome={c.nome} cor="#185FA5" />
              <span className="linha-principal">
                <strong>{c.nome}</strong>
                <span className="linha-tags"><TagTipo tipo={c.tipo} /><TagStatusConta status={c.status} />{risco && <Tag cor={COR_RISCO[risco.nivel]}>{NOME_RISCO[risco.nivel]}</Tag>}{pendentes > 0 && <Tag cor="ambar">{pendentes} usuário{pendentes > 1 ? 's' : ''} esperando</Tag>}</span>
              </span>
              <span className="mini">{UAI ? assinaturaDe(banco, c.id) || 'Sem assinatura' : `${plural(banco.agentes.filter((a) => a.contaId === c.id).length, 'agente', 'agentes')} · ${plural(banco.membros.filter((m) => m.contaId === c.id && m.status === 'ativo').length, 'usuário', 'usuários')}`} · {plural(abertos, 'chamado aberto', 'chamados abertos')}</span>
              <span className="mini ultimo">Responsável: {dono?.nome ?? '—'}</span>
              <span className="seta" aria-hidden="true">›</span>
            </button>
          )
        })}
        {lista.length === 0 && <Vazio>Nenhuma conta visível para você.</Vazio>}
      </div>

      <Gaveta aberta={nova} titulo="Nova conta" onFechar={() => setNova(false)}>
        <div className="form-coluna">
          <label className="campo">Nome da empresa ou pessoa<input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus /></label>
          <label className="campo">Tipo<select value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as TipoConta)}>
            <option value="parceiro">Parceiro</option>
            <option value="cliente">Cliente</option>
            <option value="direto">{NOME_TIPO.direto}</option>
          </select></label>
          <p className="mini">A conta já nasce com contrato-mestre em rascunho e um código de convite para o cliente.</p>
          <button onClick={criar} disabled={!nome.trim()}>Criar conta</button>
        </div>
      </Gaveta>
    </>
  )
}

type Aba = 'resumo' | 'usuarios' | 'agentes' | 'conversas' | 'agenda' | 'financeiro' | 'chamados' | 'crm'

export function Cliente360({ contaId, voltar, modo }: { contaId: string; voltar: () => void; modo: 'vendas' | 'atendimento' }) {
  const { banco, alterar, verComo } = useDados()
  const acesso = useAcesso()
  const [aba, setAba] = useState<Aba>('resumo')
  const [abrindo, setNovoChamado] = useState(false)
  const conta = banco.contas.find((c) => c.id === contaId)!
  const reg = { id: conta.id, contaId: conta.id, donoId: conta.donoId }
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const membros = banco.membros.filter((m) => m.contaId === conta.id)
  const agentes = banco.agentes.filter((a) => a.contaId === conta.id)
  const chamados = banco.chamados.filter((c) => c.contaId === conta.id)
  const contratos = banco.contratos.filter((c) => c.contaId === conta.id)
  const faturas = banco.faturas.filter((f) => f.contaId === conta.id).sort((a, b) => b.competencia.localeCompare(a.competencia))
  const uso = agentes.filter((a) => a.versao > 0).map((a) => franquiaDe(banco, a))
  const usadas = uso.reduce((s, f) => s + f.usadas, 0), franquia = uso.reduce((s, f) => s + f.incluidas, 0)

  const vUsuarios = acesso.pode('membrosclientes', 'ler', reg)
  const vAgentes = acesso.pode('agentes', 'ler', reg)
  const vFinanceiro = acesso.pode('contratos', 'ler', reg) || acesso.pode('faturas', 'ler', reg)
  const vChamados = acesso.pode('chamados', 'ler')
  // Aqui entra também o que a equipe já passou adiante: quem atende o cliente precisa saber como está
  const chamadosVisiveis = chamados.filter((c) => acesso.porqueAcompanha(c))
  const escondidos = chamados.filter((c) => emAberto(c) && !chamadosVisiveis.includes(c)).length
  const donosPossiveis = acesso.pessoasPara('contas', reg)
  const vCrm = acesso.pode('dadosclientes', 'ler', reg)
  const podeVerComo = acesso.pode('vercomo', 'ler', reg)
  // Na uAIInvest o agente é da empresa, e a conversa é achada pela pessoa que assina
  const conversas = acesso.pode('conversas', 'ler', reg) ? banco.conversas.filter((c) => (UAI ? membros.some((m) => m.nome === c.pessoa) : c.contaId === conta.id)) : []
  const agenda = acesso.pode('agendas', 'ler', reg) ? banco.agendas.find((a) => a.contaId === conta.id) : undefined
  const r = resultadosDe(banco, conta.id)
  const risco = modo === 'vendas' ? riscoDe(banco, conta) : null

  const abas: { id: Aba; nome: string; n?: number; mostrar: boolean }[] = [
    { id: 'resumo', nome: 'Resumo', mostrar: true },
    { id: 'usuarios', nome: 'Usuários', n: membros.length, mostrar: vUsuarios },
    { id: 'agentes', nome: 'Agentes', n: agentes.length, mostrar: vAgentes && !UAI },
    { id: 'conversas', nome: 'Conversas', n: conversas.length, mostrar: conversas.length > 0 },
    { id: 'agenda', nome: 'Agenda', mostrar: !!agenda },
    { id: 'financeiro', nome: 'Contratos e faturas', mostrar: vFinanceiro },
    { id: 'chamados', nome: 'Chamados', n: chamadosVisiveis.length, mostrar: vChamados },
    { id: 'crm', nome: 'Dados do CRM', mostrar: vCrm },
  ]

  return (
    <>
      <button className="voltar" onClick={voltar}>‹ {modo === 'vendas' ? 'Contas' : 'Clientes'}</button>
      <div className="cabecalho-pessoa">
        <Avatar nome={conta.nome} cor="#185FA5" />
        <div>
          <h1>{conta.nome}</h1>
          <div className="linha-tags"><TagTipo tipo={conta.tipo} /><TagStatusConta status={conta.status} /><span className="mini">cliente desde {data(conta.criadaEm)}</span></div>
        </div>
        <div className="acoes">
          {acesso.equipesParaCliente().length > 0 && <button className="secundario" onClick={() => setNovoChamado(true)}>Abrir chamado</button>}
          {conta.outroCrm && <a className="botao-link secundario" href={conta.outroCrm}>Abrir o CRM dela</a>}
          {podeVerComo && <button onClick={() => verComo(conta.id)} title="Abre o portal deste cliente só para olhar. Fica registrado.">Ver como o cliente</button>}
        </div>
      </div>
      {conta.observacao && <Aviso>{conta.observacao}</Aviso>}
      {risco && <Aviso tom="alerta"><strong>{NOME_RISCO[risco.nivel]}:</strong> {risco.sinais.join('; ')}. Vale uma conversa antes que vire cancelamento.</Aviso>}

      <div className="abas grandes" role="tablist">
        {abas.filter((a) => a.mostrar).map((a) => (
          <button key={a.id} role="tab" aria-selected={aba === a.id} className={aba === a.id ? 'ativa' : ''} onClick={() => setAba(a.id)}>
            {a.nome}{a.n !== undefined && <span className="contagem">{a.n}</span>}
          </button>
        ))}
      </div>

      {aba === 'resumo' && (
        <>
          <div className="grade-indicadores">
            <Indicador rotulo="Usuários no portal" valor={String(membros.filter((m) => m.status === 'ativo').length)} detalhe={membros.some((m) => m.status === 'pendente') ? `${membros.filter((m) => m.status === 'pendente').length} esperando aprovação` : undefined} />
            {UAI ? <Indicador rotulo="Assinatura" valor={assinaturaDe(banco, conta.id) || '—'} /> : <Indicador rotulo="Agentes ativos" valor={String(agentes.filter((a) => a.status === 'ativo').length)} detalhe={`${agentes.length} no total`} />}
            {vAgentes && r.conversas > 0 && <Indicador rotulo="Resolvido sem pessoa" valor={`${Math.round(r.pctResolvidas)}%`} detalhe={`${numero(r.conversas)} conversas em 30 dias`} />}
            {!UAI && <Indicador rotulo="Uso da franquia" valor={franquia ? `${Math.round((usadas / franquia) * 100)}%` : '—'} detalhe={`${numero(usadas)} respostas neste mês`} tom={franquia && usadas / franquia > 0.9 ? 'ruim' : undefined} />}
            <Indicador rotulo="Chamados abertos" valor={String(chamados.filter(emAberto).length)} />
            <Indicador rotulo="Faturas" valor={faturas.some((f) => f.status === 'vencida') ? 'Em atraso' : 'Em dia'} tom={faturas.some((f) => f.status === 'vencida') ? 'ruim' : 'bom'} />
          </div>
          <div className="duas-colunas alinhar-topo">
            <Painel titulo="Dados da conta">
              <dl className="ficha-dados">
                <dt>Tipo</dt><dd>{NOME_TIPO[conta.tipo]}</dd>
                <dt>Desconto</dt><dd><Sensivel acesso={acesso.campo('contas.desconto')}>{Math.round(conta.desconto * 100)}%</Sensivel></dd>
                <dt>Cobrado por mês</dt><dd><Sensivel acesso={acesso.campo('contratos.valor')} mascara="R$ ••••">{reais(receitaConta(banco, conta.id))}</Sensivel></dd>
                {acesso.campo('consumo.custo') >= 2 && <><dt>Custo (30 dias)</dt><dd>{reais(custoConta(banco, conta).total)}</dd></>}
                <dt>Código de convite</dt><dd><code>{conta.codigoConvite}</code></dd>
                <dt>Responsável na LN</dt>
                <dd>
                  {donosPossiveis.length > 0 ? (
                    <select value={conta.donoId ?? ''} aria-label="Responsável" onChange={(e) => alterar((b) => ({ ...b, contas: b.contas.map((x) => (x.id === conta.id ? { ...x, donoId: e.target.value } : x)) }), 'Responsável da conta alterado', `${conta.nome} → ${internos.find((m) => m.id === e.target.value)?.nome}`, conta.id)}>
                      <option value="" disabled>Escolher…</option>
                      {[...donosPossiveis, ...internos.filter((m) => m.id === conta.donoId && !donosPossiveis.includes(m))].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  ) : internos.find((m) => m.id === conta.donoId)?.nome ?? '—'}
                </dd>
                {acesso.campo('contas.desconto') >= 3 && acesso.pode('contas', 'editar', reg) && (
                  <>
                    <dt>Mudar desconto</dt>
                    <dd>
                      <select value={conta.desconto} aria-label="Desconto" onChange={(e) => alterar((b) => ({ ...b, contas: b.contas.map((x) => (x.id === conta.id ? { ...x, desconto: Number(e.target.value) } : x)) }), 'Desconto alterado', `${conta.nome}: ${Math.round(Number(e.target.value) * 100)}%`, conta.id)}>
                        {[0, 0.05, 0.1, 0.15, 0.2, 0.5, 1].map((d) => <option key={d} value={d}>{Math.round(d * 100)}%</option>)}
                      </select>
                    </dd>
                  </>
                )}
              </dl>
            </Painel>
            <Painel titulo="Últimos acontecimentos">
              <Linha itens={banco.auditoria.filter((a) => a.contaId === conta.id).slice(0, 7).map((a) => ({ quando: a.quando, titulo: a.acao, detalhe: `${a.quem} · ${a.detalhe}` }))} />
            </Painel>
          </div>
        </>
      )}

      {aba === 'usuarios' && <UsuariosDaConta contaId={conta.id} />}

      {aba === 'agentes' && (
        <div className="lista-cartoes">
          {agentes.length === 0 && <Vazio>Este cliente ainda não tem agentes.</Vazio>}
          {agentes.map((a) => {
            const plano = planoPorId(a.planoId)
            const f = franquiaDe(banco, a)
            return (
              <article key={a.id} className="cartao">
                <div className="cartao-topo estatico">
                  <div>
                    <strong>{a.nome}</strong>
                    <div className="linha-tags"><Tag>{plano?.nome}</Tag><TagAgente a={a} /></div>
                  </div>
                  {acesso.pode('agentes', 'editar', reg) && ['ativo', 'pausado'].includes(a.status) && (
                    <button className="secundario" onClick={() => alterar((b) => ({ ...b, agentes: b.agentes.map((y) => (y.id === a.id ? { ...y, status: y.status === 'ativo' ? 'pausado' : 'ativo', pausadoPor: y.status === 'ativo' ? 'ln' : undefined } : y)) }), a.status === 'ativo' ? 'Agente pausado' : 'Agente reativado', `${a.nome} — ${conta.nome}`, conta.id)}>{a.status === 'ativo' ? 'Pausar' : 'Reativar'}</button>
                  )}
                </div>
                <div className="cartao-corpo">
                  <div className="uso-texto"><span>{numero(f.usadas)} de {numero(f.incluidas)} respostas neste mês</span><span className="mini">chave: <Sensivel acesso={acesso.campo('agentes.chave')} mascara={mascarar(a.chave)}><code>{a.chave}</code></Sensivel></span></div>
                  <div className="uso-barra"><div style={{ width: `${Math.min(100, f.pct)}%` }} className={f.pct >= 100 ? 'estourado' : f.pct >= 80 ? 'alto' : ''} /></div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {aba === 'conversas' && <><Aviso tom="alerta">Conversas dos clientes deste cliente (LGPD). Abra só para resolver um problema.</Aviso><ListaConversas banco={banco} lista={conversas} podeAtender={acesso.pode('conversas', 'editar', reg)} telefone={acesso.campo('dadosclientes.telefone')} /></>}
      {aba === 'agenda' && agenda && <AgendaDaConta ag={agenda} podeMarcar={acesso.pode('agendas', 'editar', reg)} podeConfigurar={acesso.pode('agendas', 'editar', reg)} daLN telefone={acesso.campo('dadosclientes.telefone')} />}

      {aba === 'financeiro' && (
        <>
          {acesso.pode('contratos', 'ler', reg) && (
            <Painel titulo="Contratos">
              <table>
                <thead><tr><th>Documento</th><th>Início</th><th className="num">Valor/mês</th><th>Situação</th></tr></thead>
                <tbody>{contratos.map((c) => <tr key={c.id}><td>{c.titulo}</td><td>{data(c.inicio)}</td><td className="num">{c.tipo === 'mestre' ? '—' : <Sensivel acesso={acesso.campo('contratos.valor')} mascara="R$ ••••">{reais(c.valorMensal * (1 - c.desconto))}</Sensivel>}</td><td><Tag cor={c.status === 'assinado' ? 'verde' : c.status === 'enviado' ? 'ambar' : 'cinza'}>{c.status}</Tag></td></tr>)}</tbody>
              </table>
            </Painel>
          )}
          {acesso.pode('faturas', 'ler', reg) && (
            <Painel titulo="Faturas">
              {faturas.length === 0 ? <Vazio>Nenhuma fatura ainda.</Vazio> : (
                <table>
                  <thead><tr><th>Mês</th><th>Itens</th><th>Vencimento</th><th className="num">Valor</th><th>Situação</th></tr></thead>
                  <tbody>{faturas.map((f) => <tr key={f.id}><td className="nowrap">{mesAno(f.competencia)}</td><td className="mini">{f.itens.map((i) => i.nome).join(', ')}</td><td>{data(f.vencimento)}</td><td className="num"><Sensivel acesso={acesso.campo('faturas.valor')} mascara="R$ ••••">{reais(f.valor)}</Sensivel></td><td><TagFatura f={f} semValor={acesso.campo('faturas.valor') < 2} /></td></tr>)}</tbody>
                </table>
              )}
            </Painel>
          )}
        </>
      )}

      {aba === 'chamados' && (
        <Painel>
          {chamadosVisiveis.length === 0 ? <Vazio>Nenhum chamado que você possa ver.</Vazio> : (
            <table>
              <thead><tr><th>Aberto</th><th>Chamado</th><th>Situação</th><th>Prioridade</th><th>Com quem</th></tr></thead>
              <tbody>
                {chamadosVisiveis.map((c) => (
                  <tr key={c.id} className="clicavel" onClick={() => abrirChamado(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && abrirChamado(c.id)}>
                    <td className="nowrap">{data(c.criadoEm)}</td>
                    <td><strong>{c.titulo}</strong><div className="mini">{c.numero} · {c.descricao}</div></td>
                    <td><TagStatusChamado c={c} /></td>
                    <td>{NOME_PRIORIDADE[c.prioridade]}</td>
                    <td>{internos.find((m) => m.id === c.responsavelId)?.nome ?? banco.equipes.find((e) => e.id === c.equipeId)?.nome ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {escondidos > 0 && <p className="mini">Há mais {escondidos} {escondidos === 1 ? 'chamado em aberto' : 'chamados em aberto'} com outra equipe.</p>}
        </Painel>
      )}

      {aba === 'crm' && (
        <>
          <Aviso tom="alerta">Dados dos clientes deste cliente (LGPD). Use só para resolver o que o cliente pediu.</Aviso>
          <Painel titulo="Contatos">
            <table>
              <thead><tr><th>Nome</th><th>Telefone</th><th>Origem</th><th>Etapa</th><th>Atualizado</th></tr></thead>
              <tbody>{banco.contatos.filter((c) => c.contaId === conta.id).map((c) => <tr key={c.id}><td>{c.nome}</td><td><Sensivel acesso={acesso.campo('dadosclientes.telefone')} mascara={mascarar(c.telefone.replace(/\D/g, ''))}>{c.telefone}</Sensivel></td><td>{c.origem}</td><td>{c.etapa}</td><td>{data(c.atualizadoEm)}</td></tr>)}</tbody>
            </table>
          </Painel>
          <Painel titulo="Vendas registradas">
            <table>
              <thead><tr><th>Data</th><th>Descrição</th><th>Registrada por</th><th className="num">Valor</th></tr></thead>
              <tbody>{banco.vendas.filter((v) => v.contaId === conta.id).map((v) => <tr key={v.id}><td>{data(v.data)}</td><td>{v.descricao}</td><td>{v.registradaPor}</td><td className="num">{reais(v.valor)}</td></tr>)}</tbody>
            </table>
          </Painel>
        </>
      )}

      {abrindo && <NovoChamadoCliente fechar={() => setNovoChamado(false)} contaId={conta.id} contaNome={conta.nome} />}
    </>
  )
}

function NovoChamadoCliente({ fechar, contaId, contaNome }: { fechar: () => void; contaId: string; contaNome: string }) {
  const { banco, alterar, usuario } = useDados()
  const filas = useAcesso().equipesParaCliente()
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<'suporte' | 'sob_medida'>('suporte')
  const [prioridade, setPrioridade] = useState<'baixa' | 'media' | 'alta'>('media')
  const [equipe, setEquipe] = useState((filas.find((e) => usuario?.equipes.includes(e.id)) ?? filas.find((e) => e.id === EQUIPE_N1) ?? filas[0])?.id ?? '')
  const comigo = !!usuario?.equipes.includes(equipe) // só fica com quem é da equipe que atende
  function criar() {
    if (!titulo.trim() || !equipe) return
    const foi = alterar((b) => ({ ...b, chamados: [novoChamado(b, { contaId, titulo: titulo.trim(), descricao: descricao.trim(), tipo, origem: 'externo', canal: 'telefone', categoria: tipo === 'sob_medida' ? 'Novo agente' : 'Dúvida', prioridade, equipeId: equipe, solicitanteId: b.membros.find((m) => m.contaId === contaId && m.papel === 'admin_cliente')?.id, responsavelId: comigo ? usuario?.id : undefined }), ...b.chamados] }), 'Chamado aberto pela LN', `${titulo} — ${contaNome} · para ${nomeEquipe(banco, equipe)}`, contaId)
    if (foi) fechar()
  }
  return (
    <Gaveta aberta titulo="Abrir chamado" sub={contaNome} onFechar={fechar}>
      <div className="form-coluna">
        <label className="campo">Assunto<input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: cliente não consegue entrar no portal" autoFocus /></label>
        <label className="campo">Detalhes<textarea rows={4} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></label>
        <div className="campo">Tipo<Segmentado rotulo="Tipo" opcoes={[{ valor: 'suporte', nome: 'Suporte' }, { valor: 'sob_medida', nome: 'Sob medida' }]} valor={tipo} onChange={setTipo} /></div>
        <div className="campo">Prioridade<Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={prioridade} onChange={setPrioridade} /></div>
        <label className="campo">Equipe que vai atender<select value={equipe} onChange={(e) => setEquipe(e.target.value)}>{filas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
        <p className="mini">{comigo ? 'O chamado já fica com você. Dá para passar para outra pessoa na fila.' : `Vai para a fila de ${nomeEquipe(banco, equipe)}. Você acompanha por aqui.`}</p>
        <button onClick={criar} disabled={!titulo.trim() || !equipe}>Abrir chamado</button>
      </div>
    </Gaveta>
  )
}

function Linha({ itens }: { itens: { quando: string; titulo: string; detalhe: string }[] }) {
  if (!itens.length) return <Vazio>Nada registrado ainda.</Vazio>
  return (
    <ol className="linha-tempo">
      {itens.map((i, n) => (
        <li key={n}>
          <span className="linha-tempo-ponto" aria-hidden="true" />
          <div><strong>{i.titulo}</strong><div className="mini">{i.detalhe}</div><div className="mini">{dataHora(i.quando)}</div></div>
        </li>
      ))}
    </ol>
  )
}

// Usuários (membros) de uma conta, com as ações de suporte
function UsuariosDaConta({ contaId }: { contaId: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const conta = banco.contas.find((c) => c.id === contaId)!
  const reg = { id: conta.id, contaId: conta.id, donoId: conta.donoId }
  const [convidar, setConvidar] = useState(false)
  const membros = banco.membros.filter((m) => m.contaId === contaId).sort((a, b) => (a.status === 'pendente' ? -1 : 0) - (b.status === 'pendente' ? -1 : 0))
  return (
    <Painel titulo="Quem entra no portal deste cliente" acoes={acesso.pode('membrosclientes', 'criar', reg) && <button className="secundario" onClick={() => setConvidar(true)}>Convidar usuário</button>}>
      <ul className="lista-pessoas">
        {membros.map((m) => <LinhaUsuarioCliente key={m.id} m={m} />)}
      </ul>
      <ConvidarUsuario aberto={convidar} fechar={() => setConvidar(false)} contaId={contaId} />
    </Painel>
  )
}

function LinhaUsuarioCliente({ m, mostrarConta, extra }: { m: Membro; mostrarConta?: boolean; extra?: ReactNode }) {
  const { banco, alterar, modo } = useDados()
  const acesso = useAcesso()
  const conta = banco.contas.find((c) => c.id === m.contaId)
  const reg = { id: m.id, contaId: m.contaId }
  const podeEditar = acesso.pode('membrosclientes', 'editar', reg)
  const email = acesso.campo('membrosclientes.email')
  const mudar = (mud: Partial<Membro>, acao: string, detalhe = '') =>
    alterar((b) => ({ ...b, membros: b.membros.map((x) => (x.id === m.id ? { ...x, ...mud } : x)) }), acao, `${m.nome} · ${conta?.nome}${detalhe ? ' · ' + detalhe : ''}`, m.contaId, 'acesso')
  return (
    <li>
      <Avatar nome={m.nome} cor="#0F6E56" />
      <span className="linha-principal">
        <strong>{m.nome} <TagStatusMembro status={m.status} /></strong>
        <span className="mini">
          <Sensivel acesso={email} mascara={mascarar(m.email)}>{m.email}</Sensivel>
          {mostrarConta && <> · <button className="link" onClick={() => irPara(`atendimento/clientes/${m.contaId}`)}>{conta?.nome}</button></>}
          {' · '}{m.ultimoAcesso ? `entrou ${dataHora(m.ultimoAcesso)}` : 'nunca entrou'}
        </span>
      </span>
      {extra}
      {podeEditar ? (
        <span className="acoes-linha">
          <select value={m.papel} onChange={(e) => mudar({ papel: e.target.value as PapelCliente }, 'Perfil do usuário alterado pela LN', NOME_PAPEL[e.target.value as PapelCliente])} aria-label={`Perfil de ${m.nome}`}>
            {PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
          </select>
          {m.status === 'pendente' && <button onClick={() => mudar({ status: 'ativo' }, 'Usuário aprovado pela LN')}>Aprovar</button>}
          {m.status === 'ativo' && modo === 'exemplo' && <button className="secundario" onClick={() => mudar({}, 'Novo link de acesso enviado', m.email)}>Reenviar acesso</button>}
          {m.status !== 'pendente' && <button className={m.status === 'ativo' ? 'perigo' : 'secundario'} onClick={() => mudar({ status: m.status === 'ativo' ? 'bloqueado' : 'ativo' }, m.status === 'ativo' ? 'Usuário bloqueado pela LN' : 'Usuário desbloqueado pela LN')}>{m.status === 'ativo' ? 'Bloquear' : 'Desbloquear'}</button>}
        </span>
      ) : <Tag>{m.papel ? NOME_PAPEL[m.papel] : ''}</Tag>}
      {podeEditar && <LinkDeAcesso m={m} />}
    </li>
  )
}

function ConvidarUsuario({ aberto, fechar, contaId }: { aberto: boolean; fechar: () => void; contaId: string }) {
  const { banco, alterar, modo } = useDados()
  const [f, setF] = useState({ nome: '', email: '', papel: 'operador' as PapelCliente })
  const [erro, setErro] = useState('')
  const conta = banco.contas.find((c) => c.id === contaId)
  function criar() {
    if (!f.nome.trim() || !f.email.includes('@')) return setErro('Preencha nome e e-mail.')
    if (banco.membros.some((m) => m.email.toLowerCase() === f.email.trim().toLowerCase())) return setErro('Já existe alguém com esse e-mail.')
    const foi = alterar((b) => ({ ...b, membros: [...b.membros, { id: novoId('m'), contaId, tipo: 'cliente', nome: f.nome.trim(), email: f.email.trim().toLowerCase(), papel: f.papel, status: 'ativo', equipes: [], acessos: { apps: [], tabelas: {}, campos: {} }, criadoEm: new Date().toISOString() }] }), 'Usuário convidado pela LN', `${f.nome} · ${conta?.nome} · ${NOME_PAPEL[f.papel]}`, contaId, 'acesso')
    if (!foi) return
    setF({ nome: '', email: '', papel: 'operador' })
    setErro('')
    fechar()
  }
  return (
    <Gaveta aberta={aberto} titulo="Convidar usuário" sub={conta?.nome} onFechar={fechar}>
      <div className="form-coluna">
        <label className="campo">Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoFocus /></label>
        <label className="campo">E-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="campo">Perfil<select value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value as PapelCliente })}>{PAPEIS_CLIENTE.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}</select></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <p className="mini">{modo === 'real' ? 'Depois de convidar, abra a pessoa e clique em Gerar link de acesso. Mande o link só para ela: com ele, a pessoa cria a própria senha.' : 'No CRM instalado, a pessoa recebe um link para criar a própria senha.'}</p>
        <button onClick={criar}>Convidar</button>
      </div>
    </Gaveta>
  )
}

// =====================================================================
// Todos os usuários de todos os clientes (para o suporte achar rápido)
// =====================================================================
export function UsuariosClientes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState<'todos' | Membro['status']>('todos')
  const lista = acesso
    .filtrar('membrosclientes', banco.membros.filter((m) => m.tipo === 'cliente').map((m) => ({ ...m, donoId: undefined })))
    .filter((m) => status === 'todos' || m.status === status)
    .filter((m) => (m.nome + m.email + (banco.contas.find((c) => c.id === m.contaId)?.nome ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => (a.status === 'pendente' ? -1 : 1) - (b.status === 'pendente' ? -1 : 1))
  const pendentes = lista.filter((m) => m.status === 'pendente').length
  return (
    <>
      <Cabecalho titulo="Usuários dos clientes" sub="Quem entra no portal de cada cliente. Aprove, bloqueie, troque o perfil ou reenvie o acesso." />
      {pendentes > 0 && <Aviso tom="alerta">{pendentes} {pendentes === 1 ? 'pessoa está esperando' : 'pessoas estão esperando'} aprovação. Normalmente quem aprova é o administrador da empresa cliente, mas o atendimento pode ajudar.</Aviso>}
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar por nome, e-mail ou empresa" />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'pendente', nome: 'Esperando' }, { valor: 'ativo', nome: 'Ativos' }, { valor: 'bloqueado', nome: 'Bloqueados' }]} valor={status} onChange={setStatus} />
      </div>
      <Painel>
        {lista.length === 0 ? <Vazio>Ninguém encontrado.</Vazio> : <ul className="lista-pessoas">{lista.map((m) => <LinhaUsuarioCliente key={m.id} m={m} mostrarConta />)}</ul>}
      </Painel>
    </>
  )
}

