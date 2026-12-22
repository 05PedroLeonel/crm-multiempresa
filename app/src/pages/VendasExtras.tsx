import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, data, ETAPAS_OPORTUNIDADE, mesAno } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, Vazio, Avatar } from '../components/ui'
import { EMPRESA_PRINCIPAL, PLANOS, planoPorId, gerarCodigoConvite, dia } from '../data/seed'
import { mes } from '../lib/datas'
import type { Atividade, Banco, Proposta } from '../types'

const NOME_ATIVIDADE: Record<Atividade['tipo'], string> = { tarefa: 'Tarefa', ligacao: 'Ligação', reuniao: 'Reunião', email: 'E-mail' }
const ICONE_ATIVIDADE: Record<Atividade['tipo'], string> = { tarefa: '✓', ligacao: '☎', reuniao: '◷', email: '✉' }

export const totalProposta = (p: Proposta) => p.itens.reduce((s, i) => s + (planoPorId(i.planoId)?.preco_mensal ?? 0) * i.qtd, 0) * (1 - p.desconto)

function mesDe(d: string) { return d.slice(0, 7) }
const MES = mes(0)

export function realizadoNoMes(b: Banco, donoId: string, mes = MES) {
  return b.oportunidades.filter((o) => o.donoId === donoId && o.etapa === 'ganha' && mesDe(o.criadaEm) <= mes).filter((o) => b.propostas.some((p) => p.oportunidadeId === o.id && p.status === 'aceita') || mesDe(o.criadaEm) === mes).reduce((s, o) => s + o.valorMensal, 0)
}

// ---------------------------------------------------------------------
// Resumo de vendas
// ---------------------------------------------------------------------
export function ResumoVendas() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const ops = acesso.filtrar('oportunidades', banco.oportunidades)
  const valor = acesso.campo('oportunidades.valor')
  const abertas = ops.filter((o) => !['ganha', 'perdida'].includes(o.etapa))
  const previsto = abertas.reduce((s, o) => s + o.valorMensal * (ETAPAS_OPORTUNIDADE.find((e) => e.id === o.etapa)?.chance ?? 0), 0)
  const ganhas = ops.filter((o) => o.etapa === 'ganha')
  const fechadas = ops.filter((o) => ['ganha', 'perdida'].includes(o.etapa)).length
  const atividades = acesso.filtrar('atividades', banco.atividades.map((a) => ({ ...a }))).filter((a) => !a.concluida && a.donoId === usuario?.id)
  const hoje = atividades.filter((a) => a.quando <= dia(0))
  const propostas = acesso.filtrar('propostas', banco.propostas).filter((p) => p.status === 'enviada' || p.status === 'rascunho')
  const metas = acesso.filtrar('metas', banco.metas).filter((m) => m.mes === MES)
  const v = (n: number) => <Sensivel acesso={valor} mascara="R$ ••••">{reais(n)}</Sensivel>
  const nivel = acesso.nivel('oportunidades', 'ler')

  return (
    <>
      <Cabecalho titulo="Resumo de vendas" sub={nivel === 3 ? 'Todo o funil da LN' : nivel === 2 ? 'Funil das suas equipes' : 'Seu funil'} />
      <div className="grade-indicadores">
        <Indicador rotulo="Em aberto" valor={String(abertas.length)} detalhe="oportunidades" />
        <Indicador rotulo="Previsão ponderada" valor={<>{v(previsto)}<small>/mês</small></>} detalhe="valor × chance da etapa" />
        <Indicador rotulo="Ganhas" valor={<>{v(ganhas.reduce((s, o) => s + o.valorMensal, 0))}<small>/mês</small></>} detalhe={`${ganhas.length} negócios`} />
        <Indicador rotulo="Conversão" valor={fechadas ? `${Math.round((ganhas.length / fechadas) * 100)}%` : '—'} detalhe="ganhas ÷ fechadas" />
        <Indicador rotulo="Propostas na rua" valor={String(propostas.filter((p) => p.status === 'enviada').length)} detalhe={`${propostas.filter((p) => p.status === 'rascunho').length} em rascunho`} />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel titulo="Funil por etapa">
          <div className="funil-barras">
            {ETAPAS_OPORTUNIDADE.map((e) => {
              const daEtapa = ops.filter((o) => o.etapa === e.id)
              const max = Math.max(1, ...ETAPAS_OPORTUNIDADE.map((x) => ops.filter((o) => o.etapa === x.id).length))
              return (
                <div key={e.id} className="funil-linha largo">
                  <span>{e.nome}</span>
                  <div className="funil-trilho"><div className={`funil-cheio ${e.id}`} style={{ width: `${(daEtapa.length / max) * 100}%` }} /></div>
                  <strong>{daEtapa.length}</strong>
                  <span className="mini num">{v(daEtapa.reduce((s, o) => s + o.valorMensal, 0))}</span>
                </div>
              )
            })}
          </div>
        </Painel>
        <Painel titulo="Suas atividades para hoje" acoes={<a className="link" href="#/vendas/atividades">Ver todas</a>}>
          {hoje.length === 0 ? <Vazio>Nada para hoje.</Vazio> : (
            <ul className="lista-atividades">
              {hoje.map((a) => <li key={a.id}><span className={`icone-atividade ${a.tipo}`}>{ICONE_ATIVIDADE[a.tipo]}</span><span className="linha-principal"><strong>{a.titulo}</strong><span className={`mini ${a.quando < dia(0) ? 'neg' : ''}`}>{a.quando < dia(0) ? `atrasada desde ${data(a.quando)}` : 'hoje'}</span></span></li>)}
            </ul>
          )}
        </Painel>
      </div>
      {metas.length > 0 && (
        <Painel titulo={`Metas de ${mesAno(MES)}`} acoes={<a className="link" href="#/vendas/metas">Detalhes</a>}>
          <div className="grade-metas">{metas.map((m) => <BarraMeta key={m.id} donoId={m.donoId} meta={m.valor} realizado={realizadoNoMes(banco, m.donoId)} mostrarValor={valor >= 2} />)}</div>
        </Painel>
      )}
    </>
  )
}

function BarraMeta({ donoId, meta, realizado, mostrarValor }: { donoId: string; meta: number; realizado: number; mostrarValor: boolean }) {
  const { banco } = useDados()
  const pct = meta ? Math.min(100, (realizado / meta) * 100) : 0
  const nome = banco.membros.find((m) => m.id === donoId)?.nome ?? '—'
  return (
    <div className="meta">
      <div className="meta-topo"><span className="linha-pessoa"><Avatar nome={nome} />{nome}</span><strong>{Math.round(pct)}%</strong></div>
      <div className="uso-barra grossa"><div style={{ width: `${pct}%` }} className={pct >= 100 ? 'completo' : ''} /></div>
      {mostrarValor && <span className="mini">{reais(realizado)} de {reais(meta)} em receita mensal nova</span>}
    </div>
  )
}

// ---------------------------------------------------------------------
// Atividades
// ---------------------------------------------------------------------
export function Atividades() {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [visao, setVisao] = useState<'pendentes' | 'concluidas'>('pendentes')
  const [nova, setNova] = useState(false)
  const [f, setF] = useState({ tipo: 'ligacao' as Atividade['tipo'], titulo: '', quando: dia(0), oportunidadeId: '', notas: '' })
  const todas = acesso.filtrar('atividades', banco.atividades.map((a) => ({ ...a })))
  const ops = acesso.filtrar('oportunidades', banco.oportunidades)
  const lista = todas.filter((a) => (visao === 'pendentes' ? !a.concluida : a.concluida))
  const grupos: { nome: string; itens: typeof lista; tom?: string }[] = visao === 'pendentes'
    ? [
      { nome: 'Atrasadas', itens: lista.filter((a) => a.quando < dia(0)), tom: 'neg' },
      { nome: 'Hoje', itens: lista.filter((a) => a.quando === dia(0)) },
      { nome: 'Próximas', itens: lista.filter((a) => a.quando > dia(0)).sort((a, b) => a.quando.localeCompare(b.quando)) },
    ]
    : [{ nome: 'Concluídas', itens: lista }]
  const nomeDono = (id: string) => banco.membros.find((m) => m.id === id)?.nome ?? ''
  const vinculo = (a: Atividade) => ops.find((o) => o.id === a.oportunidadeId)?.empresa ?? banco.contas.find((c) => c.id === a.contaId)?.nome ?? ''

  function criar() {
    if (!f.titulo.trim() || !usuario) return
    const op = banco.oportunidades.find((o) => o.id === f.oportunidadeId)
    const at: Atividade = { id: novoId('at'), tipo: f.tipo, titulo: f.titulo.trim(), quando: f.quando, oportunidadeId: f.oportunidadeId || undefined, contaId: op?.contaId, donoId: usuario.id, concluida: false, notas: f.notas.trim() || undefined }
    if (!alterar((b) => ({ ...b, atividades: [at, ...b.atividades] }), 'Atividade criada', `${NOME_ATIVIDADE[at.tipo]}: ${at.titulo}`, EMPRESA_PRINCIPAL)) return
    setF({ ...f, titulo: '', notas: '' })
    setNova(false)
  }

  return (
    <>
      <Cabecalho titulo="Atividades" sub="Ligações, reuniões, e-mails e tarefas. O que não está aqui, ninguém lembra." acoes={<>{<Segmentado rotulo="Visão" opcoes={[{ valor: 'pendentes', nome: 'A fazer' }, { valor: 'concluidas', nome: 'Feitas' }]} valor={visao} onChange={setVisao} />}{acesso.pode('atividades', 'criar') && <button onClick={() => setNova(true)}>Nova atividade</button>}</>} />
      {grupos.map((g) => (
        <Painel key={g.nome} titulo={<span className={g.tom}>{g.nome} <span className="contagem">{g.itens.length}</span></span>}>
          {g.itens.length === 0 ? <Vazio>Nada aqui.</Vazio> : (
            <ul className="lista-atividades">
              {g.itens.map((a) => (
                <li key={a.id}>
                  <input type="checkbox" className="check-redondo" checked={a.concluida} disabled={!acesso.pode('atividades', 'editar', a)} onChange={() => alterar((b) => ({ ...b, atividades: b.atividades.map((x) => (x.id === a.id ? { ...x, concluida: !x.concluida } : x)) }), a.concluida ? 'Atividade reaberta' : 'Atividade concluída', a.titulo, EMPRESA_PRINCIPAL)} aria-label={`Concluir ${a.titulo}`} />
                  <span className={`icone-atividade ${a.tipo}`} title={NOME_ATIVIDADE[a.tipo]}>{ICONE_ATIVIDADE[a.tipo]}</span>
                  <span className="linha-principal">
                    <strong className={a.concluida ? 'riscado' : ''}>{a.titulo}</strong>
                    <span className="mini">{NOME_ATIVIDADE[a.tipo]} · {data(a.quando)}{vinculo(a) ? ` · ${vinculo(a)}` : ''}{a.donoId !== usuario?.id ? ` · ${nomeDono(a.donoId)}` : ''}</span>
                    {a.notas && <span className="mini">{a.notas}</span>}
                  </span>
                  {acesso.pode('atividades', 'apagar', a) && <button className="texto" onClick={() => confirm(`Apagar “${a.titulo}”?`) && alterar((b) => ({ ...b, atividades: b.atividades.filter((x) => x.id !== a.id) }), 'Atividade apagada', a.titulo, EMPRESA_PRINCIPAL)}>Apagar</button>}
                </li>
              ))}
            </ul>
          )}
        </Painel>
      ))}
      <Gaveta aberta={nova} titulo="Nova atividade" onFechar={() => setNova(false)}>
        <div className="form-coluna">
          <div className="campo">Tipo<Segmentado rotulo="Tipo" opcoes={(Object.keys(NOME_ATIVIDADE) as Atividade['tipo'][]).map((t) => ({ valor: t, nome: NOME_ATIVIDADE[t] }))} valor={f.tipo} onChange={(v) => setF({ ...f, tipo: v })} /></div>
          <label className="campo">O que fazer<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} autoFocus /></label>
          <label className="campo">Quando<input type="date" value={f.quando} onChange={(e) => setF({ ...f, quando: e.target.value })} /></label>
          <label className="campo">Oportunidade<select value={f.oportunidadeId} onChange={(e) => setF({ ...f, oportunidadeId: e.target.value })}><option value="">Nenhuma</option>{ops.filter((o) => !['ganha', 'perdida'].includes(o.etapa)).map((o) => <option key={o.id} value={o.id}>{o.empresa} — {o.titulo}</option>)}</select></label>
          <label className="campo">Anotações<textarea rows={3} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></label>
          <button onClick={criar} disabled={!f.titulo.trim()}>Criar atividade</button>
        </div>
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Propostas
// ---------------------------------------------------------------------
const NOME_STATUS_PROPOSTA: Record<Proposta['status'], string> = { rascunho: 'Rascunho', enviada: 'Enviada', aceita: 'Aceita', recusada: 'Recusada' }
const COR_STATUS_PROPOSTA = { rascunho: 'cinza', enviada: 'ambar', aceita: 'verde', recusada: 'vermelho' } as const

export function Propostas({ abrirId }: { abrirId?: string } = {}) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const propostas = acesso.filtrar('propostas', banco.propostas)
  // A proposta muda o valor e a etapa da oportunidade: só dá para propor nas que a pessoa pode editar
  const ops = acesso.filtrar('oportunidades', banco.oportunidades, 'editar').filter((o) => !['ganha', 'perdida'].includes(o.etapa))
  const valor = acesso.campo('oportunidades.valor')
  const maxDesconto = acesso.campo('contas.desconto') >= 3 ? 1 : 0.1
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState<'todas' | Proposta['status']>('todas')
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const [nova, setNova] = useState(false)
  const [f, setF] = useState({ oportunidadeId: '', itens: [{ planoId: 'crm-start', qtd: 1 }] as Proposta['itens'], desconto: 0, validade: dia(-15) })
  const lista = propostas.filter((p) => (status === 'todas' || p.status === status) && (p.numero + p.empresa).toLowerCase().includes(busca.toLowerCase())).sort((a, b) => b.numero.localeCompare(a.numero))
  const proposta = banco.propostas.find((p) => p.id === aberta)
  const v = (n: number) => <Sensivel acesso={valor} mascara="R$ ••••">{reais(n)}</Sensivel>

  function criar() {
    const op = banco.oportunidades.find((o) => o.id === f.oportunidadeId)
    if (!op || !usuario || f.itens.length === 0) return
    const numero = `PRO-${String(banco.propostas.length + 1).padStart(4, '0')}`
    const p: Proposta = { id: novoId('pr'), numero, oportunidadeId: op.id, empresa: op.empresa, itens: f.itens, desconto: Math.min(f.desconto, maxDesconto), validade: f.validade, status: 'rascunho', donoId: usuario.id, criadaEm: dia(0) }
    const foi = alterar((b) => ({ ...b, propostas: [p, ...b.propostas], oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, valorMensal: totalProposta(p), etapa: o.etapa === 'lead' || o.etapa === 'qualificacao' ? 'proposta' : o.etapa } : o)) }), 'Proposta criada', `${numero} · ${op.empresa}`, op.contaId ?? EMPRESA_PRINCIPAL)
    if (!foi) return
    setNova(false)
    setAberta(p.id)
  }

  function aceitar(p: Proposta) {
    const op = banco.oportunidades.find((o) => o.id === p.oportunidadeId)
    if (!op) return
    alterar((b) => {
      let contaId = op.contaId
      let nb: Banco = { ...b }
      if (!contaId) {
        contaId = novoId('conta')
        nb = { ...nb, contas: [...nb.contas, { id: contaId, nome: op.empresa, tipo: 'cliente', status: 'negociacao', desconto: p.desconto, criadaEm: dia(0), donoId: op.donoId, codigoConvite: gerarCodigoConvite(op.empresa) }] }
        nb = { ...nb, contratos: [...nb.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'enviado', inicio: dia(0), valorMensal: 0, desconto: p.desconto }] }
      }
      const novosContratos = p.itens.flatMap((i) => Array.from({ length: i.qtd }, () => ({ id: novoId('ct'), contaId: contaId!, tipo: 'anexo' as const, planoId: i.planoId, titulo: `Anexo: ${planoPorId(i.planoId)?.nome}`, status: 'enviado' as const, inicio: dia(0), valorMensal: planoPorId(i.planoId)?.preco_mensal ?? 0, desconto: p.desconto })))
      const novosAgentes = novosContratos.filter((c) => c.planoId && !c.planoId.startsWith('crm') && c.planoId !== 'sob-medida').map((c) => ({ id: novoId('ag'), contaId: contaId!, contratoId: c.id, planoId: c.planoId!, nome: planoPorId(c.planoId!)?.nome ?? 'Agente', canal: (planoPorId(c.planoId!)?.whatsapp ? 'whatsapp' : 'crm') as 'whatsapp' | 'crm', status: 'ativando' as const, chave: 'agt_live_' + Math.random().toString(16).slice(2, 12), modelo: 'Claude Haiku 5.5', promptVersao: 1 }))
      return {
        ...nb,
        contratos: [...nb.contratos, ...novosContratos],
        agentes: [...nb.agentes, ...novosAgentes],
        implantacoes: novosContratos.some((c) => c.planoId && !c.planoId.startsWith('crm')) ? [...nb.implantacoes, { id: novoId('im'), contaId: contaId!, agenteId: novosAgentes[0]?.id, titulo: `Implantação — ${op.empresa}`, etapa: 'configurar' as const, criadaEm: dia(0), checklist: [{ item: 'Contrato e anexo assinados', feito: false }, { item: 'Canal conectado', feito: false }, { item: 'Prompt e tom de voz aprovados', feito: false }, { item: '20 conversas de teste sem erro', feito: false }, { item: 'Cliente homologou', feito: false }] }] : nb.implantacoes,
        propostas: nb.propostas.map((x) => (x.id === p.id ? { ...x, status: 'aceita' } : x)),
        oportunidades: nb.oportunidades.map((o) => (o.id === op.id ? { ...o, etapa: 'ganha', contaId, valorMensal: totalProposta(p) } : o)),
      }
    }, 'Proposta aceita', `${p.numero} · ${p.empresa}: contratos enviados para assinatura e implantação criada`, op.contaId ?? EMPRESA_PRINCIPAL, 'dados', ['contas', 'contratos', 'agentes', 'implantacoes', 'oportunidades'])
  }

  const mudar = (p: Proposta, st: Proposta['status'], acao: string) => alterar((b) => ({ ...b, propostas: b.propostas.map((x) => (x.id === p.id ? { ...x, status: st } : x)), oportunidades: st === 'recusada' ? b.oportunidades.map((o) => (o.id === p.oportunidadeId ? { ...o, etapa: 'perdida' } : o)) : st === 'enviada' ? b.oportunidades.map((o) => (o.id === p.oportunidadeId && ['lead', 'qualificacao'].includes(o.etapa) ? { ...o, etapa: 'proposta' } : o)) : b.oportunidades }), acao, `${p.numero} · ${p.empresa}`, EMPRESA_PRINCIPAL, 'dados', ['oportunidades'])

  return (
    <>
      <Cabecalho titulo="Propostas" sub="Monte a proposta com os planos do catálogo. Aceita, ela vira contrato e implantação sozinha." acoes={acesso.pode('propostas', 'criar') && <button onClick={() => { setF({ ...f, oportunidadeId: ops[0]?.id ?? '' }); setNova(true) }}>Nova proposta</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar número ou empresa" />
        <Segmentado rotulo="Situação" opcoes={[{ valor: 'todas', nome: 'Todas' }, { valor: 'rascunho', nome: 'Rascunho' }, { valor: 'enviada', nome: 'Enviadas' }, { valor: 'aceita', nome: 'Aceitas' }, { valor: 'recusada', nome: 'Recusadas' }]} valor={status} onChange={setStatus} />
      </div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhuma proposta.</div> : (
          <table>
            <thead><tr><th>Número</th><th>Empresa</th><th>Itens</th><th className="num">Total/mês</th><th>Validade</th><th>Situação</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className="clicavel" onClick={() => setAberta(p.id)}>
                  <td><strong>{p.numero}</strong></td>
                  <td>{p.empresa}</td>
                  <td className="mini">{p.itens.map((i) => `${i.qtd}× ${planoPorId(i.planoId)?.nome}`).join(', ')}</td>
                  <td className="num">{v(totalProposta(p))}</td>
                  <td className={p.validade < dia(0) && p.status === 'enviada' ? 'neg' : ''}>{data(p.validade)}</td>
                  <td><Tag cor={COR_STATUS_PROPOSTA[p.status]}>{NOME_STATUS_PROPOSTA[p.status]}</Tag></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>

      <Gaveta aberta={!!proposta} titulo={proposta ? `Proposta ${proposta.numero}` : ''} sub={proposta?.empresa} onFechar={() => setAberta(null)} largura={600}>
        {proposta && (
          <>
            <div className="documento">
              <div className="doc-cabecalho"><strong>LN</strong><span>Proposta comercial {proposta.numero}</span></div>
              <p>Para <strong>{proposta.empresa}</strong> · emitida em {data(proposta.criadaEm)} · válida até {data(proposta.validade)}</p>
              <table>
                <thead><tr><th>Item</th><th className="num">Qtd</th><th className="num">Valor/mês</th></tr></thead>
                <tbody>
                  {proposta.itens.map((i) => { const pl = planoPorId(i.planoId); return <tr key={i.planoId}><td><strong>{pl?.nome}</strong><div className="mini">{pl?.inclui}</div></td><td className="num">{i.qtd}</td><td className="num">{v((pl?.preco_mensal ?? 0) * i.qtd)}</td></tr> })}
                  {proposta.desconto > 0 && <tr><td>Desconto</td><td /><td className="num">−{Math.round(proposta.desconto * 100)}%</td></tr>}
                  <tr className="total"><td>Total mensal</td><td /><td className="num">{v(totalProposta(proposta))}</td></tr>
                </tbody>
              </table>
              <p className="mini">Excedente acima da franquia: R$ 0,05 por resposta no CRM/site e R$ 0,15 no WhatsApp. O código dos agentes é da LN; os dados são do cliente. Condições completas no contrato-mestre.</p>
            </div>
            {acesso.pode('propostas', 'editar', proposta) && (
              <div className="form-linha">
                {proposta.status === 'rascunho' && <button onClick={() => mudar(proposta, 'enviada', 'Proposta enviada')}>Enviar ao cliente</button>}
                {proposta.status === 'enviada' && <button onClick={() => aceitar(proposta)}>Cliente aceitou</button>}
                {proposta.status === 'enviada' && <button className="perigo" onClick={() => mudar(proposta, 'recusada', 'Proposta recusada')}>Cliente recusou</button>}
              </div>
            )}
            {proposta.status === 'enviada' && <p className="mini">Ao marcar como aceita: a oportunidade vira Ganha, a conta é criada se ainda não existir, os anexos de contrato vão para assinatura e uma implantação é aberta para o Técnico de IA.</p>}
          </>
        )}
      </Gaveta>

      <Gaveta aberta={nova} titulo="Nova proposta" onFechar={() => setNova(false)} largura={560}>
        <div className="form-coluna">
          <label className="campo">Oportunidade<select value={f.oportunidadeId} onChange={(e) => setF({ ...f, oportunidadeId: e.target.value })}>{ops.length === 0 && <option value="">Nenhuma oportunidade em aberto</option>}{ops.map((o) => <option key={o.id} value={o.id}>{o.empresa} — {o.titulo}</option>)}</select></label>
          <div className="campo">Itens
            {f.itens.map((it, i) => (
              <div key={i} className="form-linha">
                <select value={it.planoId} onChange={(e) => setF({ ...f, itens: f.itens.map((x, j) => (j === i ? { ...x, planoId: e.target.value } : x)) })} aria-label="Plano">{PLANOS.map((p) => <option key={p.id} value={p.id}>{p.nome} — {reais(p.preco_mensal)}</option>)}</select>
                <input type="number" min={1} value={it.qtd} onChange={(e) => setF({ ...f, itens: f.itens.map((x, j) => (j === i ? { ...x, qtd: Math.max(1, Number(e.target.value)) } : x)) })} aria-label="Quantidade" className="curto" />
                <button className="texto" onClick={() => setF({ ...f, itens: f.itens.filter((_, j) => j !== i) })}>Tirar</button>
              </div>
            ))}
            <button className="secundario" onClick={() => setF({ ...f, itens: [...f.itens, { planoId: 'agente-whatsapp', qtd: 1 }] })}>+ Adicionar item</button>
          </div>
          <label className="campo">Desconto ({Math.round(maxDesconto * 100)}% no máximo para você)
            <select value={f.desconto} onChange={(e) => setF({ ...f, desconto: Number(e.target.value) })}>{[0, 0.05, 0.1, 0.15, 0.2].filter((d) => d <= maxDesconto).map((d) => <option key={d} value={d}>{Math.round(d * 100)}%</option>)}</select>
          </label>
          <label className="campo">Válida até<input type="date" value={f.validade} onChange={(e) => setF({ ...f, validade: e.target.value })} /></label>
          <Aviso>Total: <strong>{reais(totalProposta({ itens: f.itens, desconto: f.desconto } as Proposta))}</strong> por mês</Aviso>
          <button onClick={criar} disabled={!f.oportunidadeId || f.itens.length === 0}>Criar proposta</button>
        </div>
      </Gaveta>
    </>
  )
}

// ---------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------
export function Metas() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const comercial = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo' && m.equipes.includes('eq-comercial'))
  const visiveis = acesso.filtrar('metas', comercial.map((m) => ({ id: m.id, donoId: m.id })))
  const podeEditar = acesso.pode('metas', 'editar')
  const valor = acesso.campo('oportunidades.valor')
  const metaDe = (id: string) => banco.metas.find((m) => m.donoId === id && m.mes === MES)
  const total = visiveis.reduce((s, x) => s + (metaDe(x.id)?.valor ?? 0), 0)
  const feito = visiveis.reduce((s, x) => s + realizadoNoMes(banco, x.id), 0)

  function definir(donoId: string, v: number) {
    const atual = metaDe(donoId)
    alterar((b) => ({ ...b, metas: atual ? b.metas.map((m) => (m.id === atual.id ? { ...m, valor: v } : m)) : [...b.metas, { id: novoId('mt'), donoId, mes: MES, valor: v }] }), 'Meta definida', `${banco.membros.find((m) => m.id === donoId)?.nome}: ${reais(v)} em ${mesAno(MES)}`, EMPRESA_PRINCIPAL)
  }

  return (
    <>
      <Cabecalho titulo={`Metas de ${mesAno(MES)}`} sub="Receita mensal nova fechada por vendedor" />
      {valor >= 2 && (
        <div className="grade-indicadores">
          <Indicador rotulo="Meta do time" valor={reais(total)} />
          <Indicador rotulo="Realizado" valor={reais(feito)} tom={feito >= total && total > 0 ? 'bom' : undefined} />
          <Indicador rotulo="Falta" valor={reais(Math.max(0, total - feito))} />
        </div>
      )}
      <Painel>
        {visiveis.length === 0 ? <Vazio>Nenhuma meta visível para você.</Vazio> : (
          <div className="lista-metas">
            {visiveis.map((x) => (
              <div key={x.id} className="linha-meta">
                <BarraMeta donoId={x.id} meta={metaDe(x.id)?.valor ?? 0} realizado={realizadoNoMes(banco, x.id)} mostrarValor={valor >= 2} />
                {podeEditar && <label className="campo curto">Meta (R$)<input type="number" min={0} step={100} defaultValue={metaDe(x.id)?.valor ?? 0} onBlur={(e) => Number(e.target.value) !== (metaDe(x.id)?.valor ?? 0) && definir(x.id, Number(e.target.value))} /></label>}
              </div>
            ))}
          </div>
        )}
      </Painel>
    </>
  )
}
