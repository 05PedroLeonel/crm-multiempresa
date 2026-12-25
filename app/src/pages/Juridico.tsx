import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, data } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, NOME_EMPRESA, dia } from '../data/seed'
import { UAI } from '../data/edicao'
import { DOCUMENTOS_UAI } from '../data/documentosUai'
import { isoLocal } from '../lib/datas'
import { irPara } from './Clientes'
import { EFEITOS_ASSINATURA, mudarContrato } from '../lib/vendas'
import type { Contrato, SolicitacaoLgpd } from '../types'

const DIA = 86400000
const diasAte = (d?: string) => (d ? Math.round((new Date(d + 'T12:00:00').getTime() - Date.now()) / DIA) : null)
const COR_STATUS = { rascunho: 'cinza', enviado: 'ambar', assinado: 'verde', encerrado: 'vermelho' } as const

function useContratos() {
  const { banco } = useDados()
  const acesso = useAcesso()
  return acesso.filtrar('contratos', banco.contratos)
}

// ---------------------------------------------------------------------
export function PainelJuridico() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const contratos = useContratos()
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const paraAssinar = contratos.filter((c) => c.status === 'enviado')
  const rascunhos = contratos.filter((c) => c.status === 'rascunho')
  const vencendo = contratos.filter((c) => c.status === 'assinado' && c.fim && (diasAte(c.fim) ?? 999) <= 60)
  const lgpd = acesso.pode('lgpd', 'ler') ? banco.lgpd.filter((l) => !['concluida', 'negada'].includes(l.status)) : []
  const lgpdUrgente = lgpd.filter((l) => (diasAte(l.prazo) ?? 99) <= 5)
  const semDpa = banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL && !banco.contratos.some((x) => x.contaId === c.id && x.tipo === 'mestre' && x.status === 'assinado'))

  const itens = [
    ...lgpdUrgente.map((l) => ({ k: l.id, t: `LGPD: pedido de ${l.tipo} de ${l.titular}`, d: `${nomeConta(l.contaId)} · prazo ${data(l.prazo)}`, tom: 'vermelho', ir: 'contratos/lgpd' })),
    ...vencendo.map((c) => ({ k: c.id, t: `Vence em ${diasAte(c.fim)} dias: ${c.titulo}`, d: `${nomeConta(c.contaId)} · ${c.renovacaoAutomatica ? 'renova sozinho' : 'precisa renovar'}`, tom: c.renovacaoAutomatica ? 'azul' : 'ambar', ir: 'contratos/renovacoes' })),
    ...paraAssinar.map((c) => ({ k: c.id, t: `Esperando assinatura: ${c.titulo}`, d: nomeConta(c.contaId), tom: 'ambar', ir: 'contratos/contratos' })),
    ...semDpa.map((c) => ({ k: c.id, t: `Sem contrato-mestre assinado: ${c.nome}`, d: 'cláusulas de LGPD ainda não valem para esta conta', tom: 'vermelho', ir: `contratos/contratos` })),
  ]

  return (
    <>
      <Cabecalho titulo="Painel jurídico" sub="Assinaturas, renovações e LGPD em um lugar" />
      <div className="grade-indicadores">
        <Indicador rotulo="Contratos assinados" valor={String(contratos.filter((c) => c.status === 'assinado').length)} />
        <Indicador rotulo="Esperando assinatura" valor={String(paraAssinar.length)} detalhe={`${rascunhos.length} em rascunho`} />
        <Indicador rotulo="Vencem em 60 dias" valor={String(vencendo.length)} tom={vencendo.some((c) => !c.renovacaoAutomatica) ? 'ruim' : undefined} />
        <Indicador rotulo="Pedidos LGPD abertos" valor={String(lgpd.length)} detalhe={lgpdUrgente.length ? `${lgpdUrgente.length} com prazo curto` : 'prazo legal: 15 dias'} tom={lgpdUrgente.length ? 'ruim' : undefined} />
      </div>
      <Painel titulo="Para resolver">
        {itens.length === 0 ? <Vazio>Nada pendente.</Vazio> : (
          <div className="lista-acoes">
            {itens.map((i) => (
              <button key={i.k + i.t} className="linha-acao" onClick={() => irPara(i.ir)}>
                <span className={`marca-tom ${i.tom}`} aria-hidden="true" />
                <span className="linha-principal"><strong>{i.t}</strong><span className="mini">{i.d}</span></span>
                <span className="seta">›</span>
              </button>
            ))}
          </div>
        )}
      </Painel>
    </>
  )
}

// ---------------------------------------------------------------------
export function ContratosJuridico({ abrirId }: { abrirId?: string } = {}) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const contratos = useContratos()
  const valor = acesso.campo('contratos.valor')
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState<'todos' | Contrato['status']>('todos')
  const [tipo, setTipo] = useState<'todos' | 'mestre' | 'anexo'>('todos')
  const [aberto, setAberto] = useState<string | null>(abrirId ?? null)
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = contratos.filter((c) => (status === 'todos' || c.status === status) && (tipo === 'todos' || c.tipo === tipo) && (c.titulo + nomeConta(c.contaId)).toLowerCase().includes(busca.toLowerCase()))
  const contrato = banco.contratos.find((c) => c.id === aberto)

  return (
    <>
      <Cabecalho titulo="Contratos" sub="Contrato-mestre por conta e um anexo para cada plano ou agente" />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar contrato ou conta" />
        <Segmentado rotulo="Tipo" opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'mestre', nome: 'Mestres' }, { valor: 'anexo', nome: 'Anexos' }]} valor={tipo} onChange={setTipo} />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todos', nome: 'Todas' }, { valor: 'rascunho', nome: 'Rascunho' }, { valor: 'enviado', nome: 'Enviados' }, { valor: 'assinado', nome: 'Assinados' }, { valor: 'encerrado', nome: 'Encerrados' }]} valor={status} onChange={setStatus} />
      </div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhum contrato com esses filtros.</div> : (
          <table>
            <thead><tr><th>Conta</th><th>Documento</th><th>Vigência</th><th className="num">Valor/mês</th><th>Assinaturas</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className="clicavel" onClick={() => setAberto(c.id)}>
                  <td>{nomeConta(c.contaId)}</td>
                  <td><strong>{c.titulo}</strong><div className="mini">{c.tipo === 'mestre' ? 'Contrato-mestre' : 'Anexo'}</div></td>
                  <td className="nowrap">{data(c.inicio)}{c.fim ? ` → ${data(c.fim)}` : ''}</td>
                  <td className="num">{c.tipo === 'mestre' ? '—' : <Sensivel acesso={valor} mascara="R$ ••••">{reais(c.valorMensal * (1 - c.desconto))}</Sensivel>}</td>
                  <td className="mini">{c.assinaturas?.length ? `${c.assinaturas.length} de 2` : '0 de 2'}</td>
                  <td><Tag cor={COR_STATUS[c.status]}>{c.status}</Tag></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      {contrato && <DetalheContrato contrato={contrato} fechar={() => setAberto(null)} />}
    </>
  )
}

function DetalheContrato({ contrato: c, fechar }: { contrato: Contrato; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const conta = banco.contas.find((x) => x.id === c.contaId)
  const podeEditar = acesso.pode('contratos', 'editar', c)
  const valor = acesso.campo('contratos.valor')
  const ass = c.assinaturas ?? []
  const assinouLN = ass.some((a) => a.papel === NOME_EMPRESA)
  const assinouCliente = ass.some((a) => a.papel !== NOME_EMPRESA)
  const admCliente = banco.membros.find((m) => m.contaId === c.contaId && m.papel === 'admin_cliente')

  const mudar = (m: Partial<Contrato>, acao: string) => alterar((b) => mudarContrato(b, c, m), acao, `${c.titulo} — ${conta?.nome}`, c.contaId, 'dados', EFEITOS_ASSINATURA)

  return (
    <Gaveta aberta titulo={c.titulo} sub={conta?.nome} onFechar={fechar} largura={580}>
      <div className="linha-tags espaco"><Tag cor={COR_STATUS[c.status]}>{c.status}</Tag><Tag>{c.tipo === 'mestre' ? 'Contrato-mestre' : 'Anexo'}</Tag>{c.renovacaoAutomatica && <Tag cor="azul">Renova sozinho</Tag>}</div>
      <dl className="ficha-dados">
        <dt>Início</dt><dd>{data(c.inicio)}</dd>
        <dt>Fim</dt><dd>{c.fim ? `${data(c.fim)} (${diasAte(c.fim)} dias)` : 'Sem prazo'}</dd>
        {c.tipo === 'anexo' && <><dt>Valor mensal</dt><dd><Sensivel acesso={valor} mascara="R$ ••••">{reais(c.valorMensal)}{c.desconto ? ` − ${Math.round(c.desconto * 100)}% = ${reais(c.valorMensal * (1 - c.desconto))}` : ''}</Sensivel></dd></>}
        <dt>Renovação automática</dt>
        <dd>{podeEditar ? <input type="checkbox" className="chave" checked={!!c.renovacaoAutomatica} onChange={(e) => mudar({ renovacaoAutomatica: e.target.checked }, e.target.checked ? 'Renovação automática ligada' : 'Renovação automática desligada')} aria-label="Renovação automática" /> : c.renovacaoAutomatica ? 'Sim' : 'Não'}</dd>
      </dl>
      <h3>Assinaturas</h3>
      <ol className="linha-tempo">
        <li><span className={`linha-tempo-ponto ${assinouLN ? 'ok' : ''}`} /><div><strong>{NOME_EMPRESA}</strong><div className="mini">{assinouLN ? `assinado por ${ass.find((a) => a.papel === NOME_EMPRESA)?.nome} em ${data(ass.find((a) => a.papel === NOME_EMPRESA)!.quando)}` : 'falta assinar'}</div></div></li>
        <li><span className={`linha-tempo-ponto ${assinouCliente ? 'ok' : ''}`} /><div><strong>{conta?.nome}</strong><div className="mini">{assinouCliente ? `assinado por ${ass.find((a) => a.papel !== NOME_EMPRESA)?.nome} em ${data(ass.find((a) => a.papel !== NOME_EMPRESA)!.quando)}` : `falta assinar${admCliente ? ` (${admCliente.nome})` : ''}`}</div></div></li>
      </ol>
      {podeEditar && c.status !== 'encerrado' && (
        <div className="form-linha">
          {c.status === 'rascunho' && <button onClick={() => mudar({ status: 'enviado' }, 'Contrato enviado para assinatura')}>Enviar para assinatura</button>}
          {c.status !== 'rascunho' && !assinouLN && <button onClick={() => mudar({ assinaturas: [...ass, { nome: acesso.usuario?.nome ?? NOME_EMPRESA, papel: NOME_EMPRESA, quando: dia(0) }] }, 'LN assinou o contrato')}>Assinar pela LN</button>}
          {c.status !== 'rascunho' && !assinouCliente && <button className="secundario" onClick={() => mudar({ assinaturas: [...ass, { nome: admCliente?.nome ?? 'Cliente', papel: conta?.nome ?? 'Cliente', quando: dia(0) }] }, 'Cliente assinou o contrato')}>Registrar assinatura do cliente</button>}
          {c.status === 'assinado' && <button className="perigo" onClick={() => mudar({ status: 'encerrado' }, 'Contrato encerrado')}>Encerrar</button>}
        </div>
      )}
      <p className="mini">Na versão real, o envio e as assinaturas vêm de um serviço de assinatura eletrônica, e o PDF assinado fica guardado aqui.</p>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
export function Renovacoes() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const contratos = useContratos().filter((c) => c.status === 'assinado' && c.fim)
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const faixas = [
    { nome: 'Vencidos', filtro: (d: number) => d < 0, tom: 'vermelho' },
    { nome: 'Próximos 30 dias', filtro: (d: number) => d >= 0 && d <= 30, tom: 'vermelho' },
    { nome: '31 a 60 dias', filtro: (d: number) => d > 30 && d <= 60, tom: 'ambar' },
    { nome: '61 a 90 dias', filtro: (d: number) => d > 60 && d <= 90, tom: 'azul' },
    { nome: 'Mais de 90 dias', filtro: (d: number) => d > 90, tom: 'verde' },
  ]
  function renovar(c: Contrato) {
    const fim = new Date(c.fim! + 'T12:00:00')
    fim.setFullYear(fim.getFullYear() + 1)
    alterar((b) => ({ ...b, contratos: b.contratos.map((x) => (x.id === c.id ? { ...x, fim: isoLocal(fim) } : x)) }), 'Contrato renovado por 12 meses', `${c.titulo} — ${nomeConta(c.contaId)}`, c.contaId)
  }
  return (
    <>
      <Cabecalho titulo="Renovações" sub="Contratos assinados pela data de fim. Os sem renovação automática precisam de ação." />
      {faixas.map((f) => {
        const itens = contratos.filter((c) => f.filtro(diasAte(c.fim) ?? 999)).sort((a, b) => (a.fim ?? '').localeCompare(b.fim ?? ''))
        if (!itens.length) return null
        return (
          <Painel key={f.nome} titulo={<><span className={`marca-tom inline ${f.tom}`} /> {f.nome} <span className="contagem">{itens.length}</span></>}>
            <ul className="lista-pessoas">
              {itens.map((c) => (
                <li key={c.id}>
                  <span className="linha-principal"><strong>{c.titulo}</strong><span className="mini">{nomeConta(c.contaId)} · vence {data(c.fim!)} ({diasAte(c.fim)} dias)</span></span>
                  {c.renovacaoAutomatica ? <Tag cor="azul">Renova sozinho</Tag> : <Tag cor="ambar">Renovação manual</Tag>}
                  {!c.renovacaoAutomatica && acesso.pode('contratos', 'editar', c) && <button className="secundario" onClick={() => renovar(c)}>Renovar 12 meses</button>}
                </li>
              ))}
            </ul>
          </Painel>
        )
      })}
      {contratos.length === 0 && <Vazio>Nenhum contrato assinado com data de fim.</Vazio>}
    </>
  )
}

// ---------------------------------------------------------------------
const NOME_LGPD: Record<SolicitacaoLgpd['tipo'], string> = { acesso: 'Acesso aos dados', correcao: 'Correção', exclusao: 'Exclusão', portabilidade: 'Portabilidade' }
const NOME_STATUS_LGPD: Record<SolicitacaoLgpd['status'], string> = { aberta: 'Aberto', em_analise: 'Em análise', concluida: 'Concluído', negada: 'Negado' }

export function Lgpd() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const internos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState({ contaId: '', titular: '', email: '', tipo: 'acesso' as SolicitacaoLgpd['tipo'] })
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const lista = [...banco.lgpd].sort((a, b) => a.prazo.localeCompare(b.prazo))
  const podeEditar = acesso.pode('lgpd', 'editar')

  function criar() {
    if (!f.contaId || !f.titular.trim()) return
    const foi = alterar((b) => ({ ...b, lgpd: [{ id: novoId('lg'), contaId: f.contaId, titular: f.titular.trim(), email: f.email.trim(), tipo: f.tipo, status: 'aberta', abertaEm: dia(0), prazo: dia(-15) }, ...b.lgpd] }), 'Pedido LGPD registrado', `${NOME_LGPD[f.tipo]} · ${f.titular} · ${nomeConta(f.contaId)}`, f.contaId)
    if (!foi) return
    setF({ contaId: '', titular: '', email: '', tipo: 'acesso' })
    setNovo(false)
  }
  const mudar = (l: SolicitacaoLgpd, m: Partial<SolicitacaoLgpd>, acao: string) => alterar((b) => ({ ...b, lgpd: b.lgpd.map((x) => (x.id === l.id ? { ...x, ...m } : x)) }), acao, `${NOME_LGPD[l.tipo]} · ${l.titular}`, l.contaId)

  return (
    <>
      <Cabecalho titulo="LGPD: pedidos de titulares" sub="Quando uma pessoa pede para ver, corrigir, levar ou apagar os dados dela" acoes={acesso.pode('lgpd', 'criar') && <button onClick={() => setNovo(true)}>Registrar pedido</button>} />
      <Aviso>A LGPD dá ao titular o direito de pedir acesso, correção, portabilidade e exclusão. {UAI ? 'Nos dados dos assinantes, quem decide é a LN (controladora).' : 'Nos dados dos clientes dos clientes, quem decide é o cliente (controlador); a LN executa (operadora).'} Registre tudo aqui e responda dentro do prazo. O jurídico confirma antes de apagar qualquer coisa.</Aviso>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhum pedido.</div> : (
          <table>
            <thead><tr><th>Titular</th><th>Pedido</th><th>Dados de</th><th>Prazo</th><th>Responsável</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((l) => {
                const d = diasAte(l.prazo) ?? 0
                const fechado = ['concluida', 'negada'].includes(l.status)
                return (
                  <tr key={l.id}>
                    <td><strong>{l.titular}</strong><div className="mini">{l.email}</div></td>
                    <td>{NOME_LGPD[l.tipo]}</td>
                    <td>{nomeConta(l.contaId)}</td>
                    <td className={!fechado && d <= 5 ? 'neg' : ''}>{data(l.prazo)}{!fechado && <div className="mini">{d >= 0 ? `faltam ${d} dias` : `atrasado ${-d} dias`}</div>}</td>
                    <td>{acesso.pessoasPara('lgpd', l).length > 0 ? <select value={l.responsavelId ?? ''} onChange={(e) => mudar(l, { responsavelId: e.target.value || undefined }, 'Responsável do pedido LGPD')} aria-label="Responsável"><option value="">Ninguém</option>{[...new Set([...acesso.pessoasPara('lgpd', l), ...internos.filter((m) => m.id === l.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select> : internos.find((m) => m.id === l.responsavelId)?.nome ?? '—'}</td>
                    <td>{podeEditar && !fechado ? <select value={l.status} onChange={(e) => mudar(l, { status: e.target.value as SolicitacaoLgpd['status'] }, `Pedido LGPD: ${NOME_STATUS_LGPD[e.target.value as SolicitacaoLgpd['status']]}`)} aria-label="Situação">{(Object.keys(NOME_STATUS_LGPD) as SolicitacaoLgpd['status'][]).map((s) => <option key={s} value={s}>{NOME_STATUS_LGPD[s]}</option>)}</select> : <Tag cor={l.status === 'concluida' ? 'verde' : l.status === 'negada' ? 'cinza' : 'ambar'}>{NOME_STATUS_LGPD[l.status]}</Tag>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Painel>
      <Gaveta aberta={novo} titulo="Registrar pedido do titular" onFechar={() => setNovo(false)}>
        <div className="form-coluna">
          <label className="campo">Os dados estão com qual cliente?<select value={f.contaId} onChange={(e) => setF({ ...f, contaId: e.target.value })}><option value="">Escolher…</option><option value={EMPRESA_PRINCIPAL}>A própria LN</option>{banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label className="campo">Nome do titular<input value={f.titular} onChange={(e) => setF({ ...f, titular: e.target.value })} /></label>
          <label className="campo">E-mail do titular<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="campo">O que ele pediu<select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as SolicitacaoLgpd['tipo'] })}>{(Object.keys(NOME_LGPD) as SolicitacaoLgpd['tipo'][]).map((t) => <option key={t} value={t}>{NOME_LGPD[t]}</option>)}</select></label>
          <p className="mini">O prazo de resposta é calculado em 15 dias.</p>
          <button onClick={criar} disabled={!f.contaId || !f.titular.trim()}>Registrar</button>
        </div>
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
const MODELOS = UAI ? DOCUMENTOS_UAI : [
  { nome: 'Contrato-mestre de prestação de serviços', uso: 'Assinado uma vez por cliente', texto: [
    `CONTRATANTE: {{cliente.nome}}, inscrito sob {{cliente.documento}}.`,
    `CONTRATADA: ${NOME_EMPRESA}.`,
    '1. OBJETO. Prestação de serviços de agentes de inteligência artificial, automações e CRM, conforme os Anexos assinados.',
    '2. PROPRIEDADE INTELECTUAL. O código, os prompts e a estrutura dos agentes pertencem à CONTRATADA. O CONTRATANTE recebe licença de uso enquanto houver contrato.',
    '3. DADOS. Os dados inseridos pelo CONTRATANTE ou por seus clientes pertencem ao CONTRATANTE, que poderá exportá-los ao fim do contrato.',
    '4. PROTEÇÃO DE DADOS. O CONTRATANTE é controlador e a CONTRATADA é operadora, nos termos da LGPD (ver Termo de Tratamento de Dados).',
    '5. NÍVEL DE SERVIÇO. Prazos de resposta e solução conforme a prioridade do chamado: alta {{sla.alta}}, média {{sla.media}}, baixa {{sla.baixa}}.',
    '6. AGENTES. O agente se apresenta como assistente virtual e sempre oferece uma pessoa. Ele não dá diagnóstico, parecer jurídico nem recomendação de investimento.',
    '7. PAUSA. O CONTRATANTE pode pausar o agente a qualquer momento pelo portal. A CONTRATADA pausa em caso de falha ou de limite de gasto.',
    '8. VIGÊNCIA. 12 meses a partir da assinatura, com renovação automática se nenhuma parte se manifestar com 30 dias de antecedência.',
  ] },
  { nome: 'Anexo de plano ou agente', uso: 'Um por plano contratado', texto: [
    'ANEXO {{anexo.numero}} ao Contrato-mestre de {{cliente.nome}}.',
    'PLANO: {{plano.nome}} — {{plano.inclui}}.',
    'VALOR MENSAL: {{plano.preco}}, com desconto de {{conta.desconto}}.',
    'FRANQUIA: {{plano.respostas}} respostas por mês. Excedente: R$ 0,05 por resposta no CRM/site e R$ 0,15 no WhatsApp.',
    'IMPLANTAÇÃO: {{anexo.implantacao}}, paga uma vez. O agente só entra no ar depois que o CONTRATANTE experimentar e aprovar no portal.',
    'AVISOS: o CONTRATANTE é avisado ao chegar em 80% e em 100% da franquia.',
    'PILOTO: {{anexo.piloto}}, quando houver, com meta e prazo definidos.',
    'CANAL: {{agente.canal}}.',
  ] },
  { nome: 'Termo de tratamento de dados (LGPD)', uso: 'Junto com o contrato-mestre', texto: [
    'A OPERADORA tratará dados pessoais somente conforme instruções documentadas do CONTROLADOR.',
    'Finalidade: atendimento, vendas e relacionamento do CONTROLADOR com os clientes dele.',
    'Suboperadores: {{fornecedores}}. A lista atualizada fica no portal, em Dados e privacidade.',
    'Guarda: conversas e registros por {{conta.guarda}} dias. Depois disso, são apagados.',
    'As conversas não são usadas para treinar modelos de inteligência artificial.',
    'Mensagem iniciada pelo CONTROLADOR só vai para quem autorizou. Pedido de parar é respeitado na hora.',
    'Incidentes de segurança serão comunicados ao CONTROLADOR em até 48 horas.',
    'Pedidos de titulares recebidos pela OPERADORA serão repassados ao CONTROLADOR.',
  ] },
  { nome: 'Proposta de sob medida', uso: 'Para agentes e automações fora do catálogo', texto: [
    'ESCOPO: {{chamado.descricao}}.',
    'ENTREGA: {{prazo}} a partir do aceite.',
    'INVESTIMENTO: {{projeto.valor}} (pago uma vez) + {{projeto.mensal}} por mês de manutenção e consumo incluído.',
    'Aceita a proposta, ela vira Anexo do Contrato-mestre.',
  ] },
  { nome: 'Termos de uso do portal', uso: 'Aceito no cadastro', texto: [
    'O acesso é pessoal. Cada pessoa tem o próprio login; não compartilhe.',
    'O administrador da empresa responde pelos acessos que aprova.',
    'Tudo que é feito no portal fica registrado.',
  ] },
]

export function Modelos() {
  const [aberto, setAberto] = useState<number | null>(null)
  const m = aberto !== null ? MODELOS[aberto] : null
  return (
    <>
      <Cabecalho titulo="Modelos de documento" sub="Base para o jurídico. Os campos entre chaves são preenchidos sozinhos com os dados da conta." />
      <Aviso tom="alerta">Rascunhos para discussão. Precisam passar por advogado antes do primeiro cliente pagante.</Aviso>
      <div className="lista-linhas">
        {MODELOS.map((x, i) => (
          <button key={x.nome} className="linha-item" onClick={() => setAberto(i)}>
            <span className="doc-icone" aria-hidden="true">DOC</span>
            <span className="linha-principal"><strong>{x.nome}</strong><span className="mini">{x.uso} · {x.texto.length} cláusulas</span></span>
            <Tag cor="ambar">Rascunho</Tag>
            <span className="seta">›</span>
          </button>
        ))}
      </div>
      <Gaveta aberta={!!m} titulo={m?.nome ?? ''} sub={m?.uso} onFechar={() => setAberto(null)} largura={640}>
        {m && <div className="documento">{m.texto.map((t, i) => <p key={i} dangerouslySetInnerHTML={{ __html: t.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!).replace(/\{\{([^}]+)\}\}/g, '<span class="variavel">$1</span>') }} />)}</div>}
      </Gaveta>
    </>
  )
}
