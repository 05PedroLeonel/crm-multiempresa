import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar } from '../lib/acessos'
import { reais, data, numero, somaConsumo, receitaConta, precoCheioConta, custoConta, NOME_STATUS_CHAMADO, FLUXO_CHAMADO, NOME_PRIORIDADE, mesAno, COR_EQUIPE_HEX } from '../lib/formato'
import { Aviso, Barras, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, META, planoPorId, dia } from '../data/seed'
import { TagTipo } from './Vendas'
import type { Chamado, Canal, StatusChamado, Fatura } from '../types'

const NOME_CANAL: Record<Canal, string> = { whatsapp: 'WhatsApp', crm: 'Dentro do CRM', site: 'Site', 'crm+whatsapp': 'CRM + WhatsApp' }

// ======================= ATENDIMENTO =======================
export function FilaChamados() {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const chamados = acesso.filtrar('chamados', banco.chamados)
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const [visao, setVisao] = useState<'todos' | 'meus' | 'sem'>('todos')
  const [aberto, setAberto] = useState<Chamado | null>(null)
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id

  const lista = chamados.filter((c) => visao === 'todos' || (visao === 'meus' ? c.responsavelId === usuario?.id : !c.responsavelId))
  const atrasado = (c: Chamado) => !['entregue', 'recusado'].includes(c.status) && c.prazo < dia(0)

  function mudar(c: Chamado, mudanca: Partial<Chamado>, acao: string) {
    alterar((b) => {
      let nb = { ...b, chamados: b.chamados.map((x) => (x.id === c.id ? { ...x, ...mudanca } : x)) }
      // Sob medida entregue vira agente ativo na conta, com anexo de contrato
      if (mudanca.status === 'entregue' && c.tipo === 'sob_medida') {
        const contratoId = novoId('ct')
        const conta = b.contas.find((x) => x.id === c.contaId)
        nb = {
          ...nb,
          contratos: [...nb.contratos, { id: contratoId, contaId: c.contaId, tipo: 'anexo', planoId: 'sob-medida', titulo: `Anexo: ${c.titulo}`, status: 'assinado', inicio: dia(0), valorMensal: c.valorMensal ?? 497, desconto: conta?.desconto ?? 0 }],
          agentes: [...nb.agentes, { id: novoId('ag'), contaId: c.contaId, contratoId, planoId: 'sob-medida', nome: c.titulo, canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_live_' + Math.random().toString(16).slice(2, 12) }],
        }
      }
      return nb
    }, acao, `${c.titulo} — ${nomeConta(c.contaId)}`, c.contaId)
    setAberto((a) => (a && a.id === c.id ? { ...a, ...mudanca } : a))
  }

  return (
    <>
      <Cabecalho titulo="Fila de chamados" sub="Sob medida: triagem → proposta → aprovado → desenvolvimento → entregue (vira agente ativo)" />
      <div className="barra-filtros">
        <Segmentado rotulo="Visão" opcoes={[{ valor: 'todos', nome: 'Todos que vejo' }, { valor: 'meus', nome: 'Comigo' }, { valor: 'sem', nome: 'Sem responsável' }]} valor={visao} onChange={setVisao} />
        <span className="mini">Você vê: {['nenhum', 'só os seus', 'os das suas equipes', 'todos'][acesso.nivel('chamados', 'ler')]}</span>
      </div>
      <div className="quadro">
        {([...FLUXO_CHAMADO, 'recusado'] as StatusChamado[]).map((st) => {
          const col = lista.filter((c) => c.status === st)
          return (
            <div key={st} className="coluna">
              <h3>{NOME_STATUS_CHAMADO[st]} <span className="contagem">{col.length}</span></h3>
              {col.map((c) => {
                const eq = banco.equipes.find((e) => e.id === c.equipeId)
                return (
                  <button key={c.id} className={`ficha clicavel ${atrasado(c) ? 'atrasado' : ''}`} onClick={() => setAberto(c)}>
                    <strong>{c.titulo}</strong>
                    <span className="mini">{nomeConta(c.contaId)}</span>
                    <span className="linha-tags">
                      <Tag cor={c.tipo === 'sob_medida' ? 'roxo' : 'ambar'}>{c.tipo === 'sob_medida' ? 'Sob medida' : 'Suporte'}</Tag>
                      <Tag cor={c.prioridade === 'alta' ? 'vermelho' : c.prioridade === 'media' ? 'ambar' : 'cinza'}>{NOME_PRIORIDADE[c.prioridade]}</Tag>
                    </span>
                    <span className="mini">{eq ? <><span className="marca-cor pequena" style={{ background: COR_EQUIPE_HEX[eq.cor] }} /> {eq.nome}</> : 'Sem fila'} · {atrasado(c) ? <strong className="neg">atrasado</strong> : `prazo ${data(c.prazo)}`}</span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>

      <Gaveta aberta={!!aberto} titulo={aberto?.titulo ?? ''} sub={aberto ? nomeConta(aberto.contaId) : ''} onFechar={() => setAberto(null)}>
        {aberto && (() => {
          const podeEditar = acesso.pode('chamados', 'editar', aberto)
          const podeAtribuir = acesso.pode('chamados', 'atribuir', aberto)
          const i = FLUXO_CHAMADO.indexOf(aberto.status)
          const prox = i >= 0 && i < FLUXO_CHAMADO.length - 1 ? FLUXO_CHAMADO[i + 1] : null
          return (
            <>
              <p>{aberto.descricao}</p>
              <dl className="ficha-dados">
                <dt>Situação</dt><dd>{NOME_STATUS_CHAMADO[aberto.status]}</dd>
                <dt>Aberto em</dt><dd>{data(aberto.criadoEm)}</dd>
                <dt>Prazo</dt><dd className={atrasado(aberto) ? 'neg' : ''}>{data(aberto.prazo)}</dd>
                {aberto.valorProjeto !== undefined && <><dt>Proposta</dt><dd>{reais(aberto.valorProjeto)} + {reais(aberto.valorMensal ?? 0)}/mês</dd></>}
                <dt>Fila (equipe)</dt>
                <dd>{podeAtribuir ? (
                  <select value={aberto.equipeId ?? ''} onChange={(e) => mudar(aberto, { equipeId: e.target.value }, 'Chamado mudou de fila')} aria-label="Fila">
                    <option value="" disabled>Escolher…</option>
                    {banco.equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                  </select>
                ) : banco.equipes.find((e) => e.id === aberto.equipeId)?.nome ?? '—'}</dd>
                <dt>Responsável</dt>
                <dd>{podeAtribuir ? (
                  <select value={aberto.responsavelId ?? ''} onChange={(e) => mudar(aberto, { responsavelId: e.target.value }, 'Chamado atribuído')} aria-label="Responsável">
                    <option value="">Ninguém</option>
                    {internos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                ) : internos.find((m) => m.id === aberto.responsavelId)?.nome ?? '—'}</dd>
                <dt>Prioridade</dt>
                <dd>{podeEditar ? <Segmentado rotulo="Prioridade" opcoes={[{ valor: 'baixa', nome: 'Baixa' }, { valor: 'media', nome: 'Média' }, { valor: 'alta', nome: 'Alta' }]} valor={aberto.prioridade} onChange={(v) => mudar(aberto, { prioridade: v }, 'Prioridade alterada')} /> : NOME_PRIORIDADE[aberto.prioridade]}</dd>
              </dl>
              {podeEditar ? (
                <div className="form-linha">
                  {!aberto.responsavelId && <button className="secundario" onClick={() => mudar(aberto, { responsavelId: usuario?.id }, 'Pegou o chamado')}>Pegar para mim</button>}
                  {prox && <button onClick={() => mudar(aberto, { status: prox, ...(prox === 'proposta' && aberto.tipo === 'sob_medida' && aberto.valorProjeto === undefined ? { valorProjeto: 3000, valorMensal: 497 } : {}) }, `Chamado: ${NOME_STATUS_CHAMADO[prox]}`)}>→ {NOME_STATUS_CHAMADO[prox]}</button>}
                  {!['entregue', 'recusado'].includes(aberto.status) && <button className="perigo" onClick={() => mudar(aberto, { status: 'recusado' }, 'Chamado recusado')}>Recusar</button>}
                </div>
              ) : <Aviso tom="alerta">Você pode ver este chamado, mas não mexer nele.</Aviso>}
              {aberto.tipo === 'sob_medida' && aberto.status !== 'entregue' && <p className="mini">Quando chegar em “Entregue”, o agente aparece ativo na conta do cliente com anexo de contrato.</p>}
            </>
          )
        })()}
      </Gaveta>
    </>
  )
}

export function DadosClientes() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const tel = acesso.campo('dadosclientes.telefone')
  const [conta, setConta] = useState('')
  const contas = banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)
  const contatos = banco.contatos.filter((c) => !conta || c.contaId === conta)
  return (
    <>
      <Cabecalho titulo="Dados dos clientes" sub="Contatos e vendas que cada cliente guarda no próprio CRM" />
      <Aviso tom="alerta">Estes dados são dos clientes dos clientes (LGPD). A LN só olha quando precisa, por exemplo para resolver um chamado. Toda consulta deveria ficar registrada.</Aviso>
      <div className="barra-filtros">
        <select value={conta} onChange={(e) => setConta(e.target.value)} aria-label="Conta">
          <option value="">Todas as contas</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </div>
      <Painel>
        <table>
          <thead><tr><th>Conta</th><th>Contato</th><th>Telefone</th><th>Origem</th><th>Etapa</th></tr></thead>
          <tbody>
            {contatos.map((c) => (
              <tr key={c.id}><td>{banco.contas.find((x) => x.id === c.contaId)?.nome}</td><td>{c.nome}</td><td><Sensivel acesso={tel} mascara={mascarar(c.telefone.replace(/\D/g, ''))}>{c.telefone}</Sensivel></td><td>{c.origem}</td><td>{c.etapa}</td></tr>
            ))}
          </tbody>
        </table>
      </Painel>
    </>
  )
}

// ======================= CONTRATOS =======================
export function Contratos() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const contratos = acesso.filtrar('contratos', banco.contratos)
  const valor = acesso.campo('contratos.valor')
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState('')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = contratos.filter((c) => (c.titulo + nomeConta(c.contaId)).toLowerCase().includes(busca.toLowerCase()) && (!status || c.status === status))

  return (
    <>
      <Cabecalho titulo="Contratos" sub="Um contrato-mestre por conta e um anexo para cada plano ou agente" />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar contrato ou conta" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação">
          <option value="">Todas as situações</option>
          <option value="rascunho">Rascunho</option>
          <option value="enviado">Enviado</option>
          <option value="assinado">Assinado</option>
        </select>
      </div>
      <Painel>
        <table>
          <thead><tr><th>Conta</th><th>Documento</th><th>Início</th><th className="num">Valor/mês</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {lista.map((c) => {
              const prox = c.status === 'rascunho' ? 'enviado' : c.status === 'enviado' ? 'assinado' : null
              return (
                <tr key={c.id}>
                  <td>{nomeConta(c.contaId)}</td>
                  <td>{c.titulo}</td>
                  <td>{data(c.inicio)}</td>
                  <td className="num">{c.tipo === 'mestre' ? '—' : <Sensivel acesso={valor} mascara="R$ ••••">{reais(c.valorMensal * (1 - c.desconto))}{c.desconto ? <span className="mini"> (de {reais(c.valorMensal)})</span> : null}</Sensivel>}</td>
                  <td><Tag cor={c.status === 'assinado' ? 'verde' : c.status === 'enviado' ? 'ambar' : 'cinza'}>{c.status}</Tag></td>
                  <td>{prox && acesso.pode('contratos', 'editar', c) && (
                    <button className="secundario" onClick={() => alterar((b) => ({
                      ...b,
                      contratos: b.contratos.map((x) => (x.id === c.id ? { ...x, status: prox } : x)),
                      agentes: b.agentes.map((a) => (a.contratoId === c.id && prox === 'assinado' && a.status === 'ativando' ? { ...a, status: 'ativo' } : a)),
                      contas: b.contas.map((x) => (x.id === c.contaId && prox === 'assinado' && x.status === 'negociacao' ? { ...x, status: 'ativa' } : x)),
                    }), prox === 'enviado' ? 'Contrato enviado para assinatura' : 'Contrato assinado', `${c.titulo} — ${nomeConta(c.contaId)}`, c.contaId)}>
                      {prox === 'enviado' ? 'Enviar' : 'Marcar assinado'}
                    </button>
                  )}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {lista.length === 0 && <Vazio>Nenhum contrato visível.</Vazio>}
        <p className="mini">Na versão real, a assinatura vem de um serviço de assinatura eletrônica e o PDF fica guardado aqui.</p>
      </Painel>
    </>
  )
}

export function Modelos() {
  const modelos = [
    { nome: 'Contrato-mestre de prestação de serviços', desc: 'Assinado uma vez por cliente. Define serviço, pagamento, nível de serviço, propriedade do código (da LN) e dos dados (do cliente).' },
    { nome: 'Anexo de plano ou agente', desc: 'Um por plano contratado. Diz o que foi contratado, a franquia, o preço e o excedente.' },
    { nome: 'Termo de tratamento de dados (LGPD)', desc: 'O cliente é o controlador dos dados dos clientes dele; a LN é a operadora e só trata conforme instrução.' },
    { nome: 'Proposta de sob medida', desc: 'Escopo, prazo, valor do projeto e mensalidade de manutenção. Aprovada, vira anexo.' },
    { nome: 'Termos de uso do portal', desc: 'Regras para os membros do cliente que usam o portal.' },
  ]
  return (
    <>
      <Cabecalho titulo="Modelos de documento" sub="Base para o jurídico. Precisam passar por advogado antes do primeiro cliente pagante." />
      <div className="lista-linhas">
        {modelos.map((m) => (
          <div key={m.nome} className="linha-item estatica">
            <span className="doc-icone" aria-hidden="true">DOC</span>
            <span className="linha-principal"><strong>{m.nome}</strong><span className="mini">{m.desc}</span></span>
            <Tag cor="ambar">Rascunho</Tag>
          </div>
        ))}
      </div>
    </>
  )
}

// ======================= FINANCEIRO =======================
export function Resultado() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const contas = acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL))
  const vCusto = acesso.campo('consumo.custo')
  const vValor = acesso.campo('faturas.valor')
  const linhas = contas.map((c) => {
    const receita = receitaConta(banco, c.id)
    const custo = custoConta(banco, c)
    return { c, receita, cheio: precoCheioConta(banco, c.id), custo, margem: receita - custo.total }
  })
  const receita = linhas.reduce((s, l) => s + l.receita, 0)
  const custo = linhas.reduce((s, l) => s + l.custo.total, 0)
  const descontos = linhas.reduce((s, l) => s + (l.cheio - l.receita), 0)
  const dias = [...new Set(banco.consumo.map((c) => c.data))].sort()
  const custoDia = dias.map((d) => banco.consumo.filter((c) => c.data === d).reduce((s, c) => s + c.custoIA + c.custoWhats, 0))
  const v = (n: number, campo: 0 | 1 | 2 | 3) => <Sensivel acesso={campo} mascara="R$ ••••">{reais(n)}</Sensivel>

  return (
    <>
      <Cabecalho titulo="Resultado" sub="Receita, custo e margem de cada conta nos últimos 30 dias" />
      <div className="grade-indicadores">
        <Indicador rotulo="Receita mensal" valor={v(receita, vValor)} detalhe={`${reais(descontos)} em descontos`} />
        <Indicador rotulo="Custo (30 dias)" valor={v(custo, vCusto)} detalhe="IA + WhatsApp + plataforma + impostos" />
        <Indicador rotulo="Margem" valor={vCusto >= 2 && vValor >= 2 ? reais(receita - custo) : 'Restrito'} tom={receita - custo >= 0 ? 'bom' : 'ruim'} />
        <Indicador rotulo="Faturas em aberto" valor={String(banco.faturas.filter((f) => f.status !== 'paga').length)} detalhe={`${banco.faturas.filter((f) => f.status === 'vencida').length} vencidas`} tom={banco.faturas.some((f) => f.status === 'vencida') ? 'ruim' : undefined} />
      </div>
      {vCusto >= 2 && <Painel titulo="Custo por dia (IA + WhatsApp)"><Barras valores={custoDia} rotulos={dias.map(data)} formatar={reais} /></Painel>}
      <Painel titulo="Por conta">
        <table>
          <thead><tr><th>Conta</th><th>Tipo</th><th className="num">Preço cheio</th><th className="num">Cobrado</th><th className="num">Custo</th><th className="num">Margem</th></tr></thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.c.id}>
                <td>{l.c.nome}{l.c.desconto === 1 && <div className="mini">Parceiro fundador: não paga, mas o custo aparece aqui</div>}</td>
                <td><TagTipo tipo={l.c.tipo} /></td>
                <td className="num">{v(l.cheio, vValor)}</td>
                <td className="num">{v(l.receita, vValor)}</td>
                <td className="num">{v(l.custo.total, vCusto)}</td>
                <td className={`num ${l.margem < 0 ? 'neg' : 'pos'}`}>{vCusto >= 2 && vValor >= 2 ? reais(l.margem) : <span className="restrito">Restrito</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Painel>
    </>
  )
}

export function Faturas() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const faturas = acesso.filtrar('faturas', banco.faturas)
  const valor = acesso.campo('faturas.valor')
  const [status, setStatus] = useState<'todas' | Fatura['status']>('todas')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const compAtual = new Date().toISOString().slice(0, 7)

  function gerarMes() {
    const contas = banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL && c.status === 'ativa' && !banco.faturas.some((f) => f.contaId === c.id && f.competencia === compAtual))
    if (!contas.length) return
    alterar((b) => ({
      ...b,
      faturas: [...b.faturas, ...contas.map((c) => ({
        id: novoId('fat'), contaId: c.id, competencia: compAtual, valor: receitaConta(b, c.id), status: 'aberta' as const, vencimento: dia(-10),
        itens: b.contratos.filter((x) => x.contaId === c.id && x.status === 'assinado' && x.tipo === 'anexo').map((x) => x.titulo.replace('Anexo: ', '')),
      }))],
    }), 'Faturas geradas', `${contas.length} contas · ${mesAno(compAtual)}`, EMPRESA_PRINCIPAL)
  }

  const lista = faturas.filter((f) => status === 'todas' || f.status === status).sort((a, b) => b.competencia.localeCompare(a.competencia))
  return (
    <>
      <Cabecalho titulo="Faturas" sub="Uma fatura por conta por mês, a partir dos contratos assinados" acoes={acesso.pode('faturas', 'criar') && <button onClick={gerarMes}>Gerar faturas do mês</button>} />
      <div className="barra-filtros">
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todas', nome: 'Todas' }, { valor: 'aberta', nome: 'Abertas' }, { valor: 'vencida', nome: 'Vencidas' }, { valor: 'paga', nome: 'Pagas' }]} valor={status} onChange={setStatus} />
      </div>
      <Painel>
        <table>
          <thead><tr><th>Conta</th><th>Mês</th><th>Itens</th><th>Vencimento</th><th className="num">Valor</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {lista.map((f) => (
              <tr key={f.id}>
                <td>{nomeConta(f.contaId)}</td>
                <td className="nowrap">{mesAno(f.competencia)}</td>
                <td className="mini">{f.itens.join(', ')}</td>
                <td>{data(f.vencimento)}</td>
                <td className="num"><Sensivel acesso={valor} mascara="R$ ••••">{reais(f.valor)}</Sensivel></td>
                <td><Tag cor={f.status === 'paga' ? 'verde' : f.status === 'vencida' ? 'vermelho' : 'ambar'}>{f.status}</Tag></td>
                <td>{f.status !== 'paga' && acesso.pode('faturas', 'editar', f) && <button className="secundario" onClick={() => alterar((b) => ({ ...b, faturas: b.faturas.map((x) => (x.id === f.id ? { ...x, status: 'paga' } : x)) }), 'Fatura marcada como paga', `${nomeConta(f.contaId)} · ${mesAno(f.competencia)}`, f.contaId)}>Marcar paga</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {lista.length === 0 && <Vazio>Nenhuma fatura.</Vazio>}
        <p className="mini">Na versão real, a cobrança (Pix, boleto, cartão) vem de um serviço de pagamento e a baixa é automática.</p>
      </Painel>
    </>
  )
}

// ======================= OPERAÇÃO DE IA =======================
export function AgentesInterno() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const agentes = acesso.filtrar('agentes', banco.agentes)
  const chave = acesso.campo('agentes.chave')
  const [busca, setBusca] = useState('')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = agentes.filter((a) => (a.nome + nomeConta(a.contaId)).toLowerCase().includes(busca.toLowerCase()))
  return (
    <>
      <Cabecalho titulo="Agentes" sub="Todo agente nasce de um contrato e trabalha dentro de uma conta" />
      <Aviso>Cada agente tem uma chave própria que só lê e escreve no CRM da conta dele. O código do agente é da LN; os dados são do cliente.</Aviso>
      <div className="barra-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Buscar agente ou conta" /></div>
      <div className="lista-cartoes">
        {lista.map((a) => {
          const plano = planoPorId(a.planoId)
          const cons = somaConsumo(banco.consumo.filter((c) => c.agenteId === a.id))
          const franquia = plano?.respostas_incluidas ?? 0
          const uso = franquia ? Math.min(100, (cons.respostas / franquia) * 100) : 0
          return (
            <article key={a.id} className="cartao">
              <div className="cartao-topo estatico">
                <div>
                  <strong>{a.nome}</strong>
                  <div className="linha-tags">
                    <Tag cor="azul">{nomeConta(a.contaId)}</Tag>
                    <Tag>{plano?.nome}</Tag>
                    <Tag cor={a.canal.includes('whatsapp') ? 'verde' : 'cinza'}>{NOME_CANAL[a.canal]}</Tag>
                    <Tag cor={a.status === 'ativo' ? 'verde' : a.status === 'ativando' ? 'ambar' : 'cinza'}>{a.status}</Tag>
                  </div>
                </div>
                {acesso.pode('agentes', 'editar', a) && a.status !== 'ativando' && (
                  <button className="secundario" onClick={() => alterar((b) => ({ ...b, agentes: b.agentes.map((y) => (y.id === a.id ? { ...y, status: y.status === 'ativo' ? 'pausado' : 'ativo' } : y)) }), a.status === 'ativo' ? 'Agente pausado' : 'Agente reativado', `${a.nome} — ${nomeConta(a.contaId)}`, a.contaId)}>
                    {a.status === 'ativo' ? 'Pausar' : 'Reativar'}
                  </button>
                )}
              </div>
              <div className="cartao-corpo">
                <div className="uso">
                  <div className="uso-texto"><span>{numero(cons.respostas)} de {numero(franquia)} respostas (30 dias)</span><span className="mini">chave: <Sensivel acesso={chave} mascara={mascarar(a.chave)}><code>{a.chave}</code></Sensivel></span></div>
                  <div className="uso-barra"><div style={{ width: `${uso}%` }} className={uso > 90 ? 'alto' : ''} /></div>
                </div>
              </div>
            </article>
          )
        })}
        {lista.length === 0 && <Vazio>Nenhum agente visível.</Vazio>}
      </div>
      <p className="mini">Excedente cobrado acima da franquia: {reais(META.excedente.crm_site)} por resposta no CRM/site e {reais(META.excedente.whatsapp)} no WhatsApp.</p>
    </>
  )
}
