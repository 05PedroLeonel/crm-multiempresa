import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, ETAPAS_OPORTUNIDADE, NOME_TIPO, data, receitaConta, custoConta } from '../lib/formato'
import { Avatar, Busca, Cabecalho, Gaveta, Indicador, Painel, Sensivel, Tag, Vazio, Aviso } from '../components/ui'
import { EMPRESA_PRINCIPAL, PLANOS, planoPorId, gerarCodigoConvite, dia } from '../data/seed'
import type { Conta, EtapaOportunidade, Oportunidade, TipoConta } from '../types'

function useInternos() {
  const { banco } = useDados()
  return banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
}

export function TagTipo({ tipo }: { tipo: TipoConta }) {
  const cor = tipo === 'parceiro' ? 'roxo' : tipo === 'cliente' ? 'azul' : tipo === 'direto' ? 'verde' : 'cinza'
  return <Tag cor={cor}>{NOME_TIPO[tipo]}</Tag>
}

export function ResumoVendas() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const ops = acesso.filtrar('oportunidades', banco.oportunidades)
  const valor = acesso.campo('oportunidades.valor')
  const abertas = ops.filter((o) => !['ganha', 'perdida'].includes(o.etapa))
  const previsto = abertas.reduce((s, o) => s + o.valorMensal * (ETAPAS_OPORTUNIDADE.find((e) => e.id === o.etapa)?.chance ?? 0), 0)
  const ganhas = ops.filter((o) => o.etapa === 'ganha')
  const fechadas = ops.filter((o) => ['ganha', 'perdida'].includes(o.etapa)).length
  const nivel = acesso.nivel('oportunidades', 'ler')
  return (
    <>
      <Cabecalho titulo="Resumo de vendas" sub={nivel === 3 ? 'Todo o funil da LN' : nivel === 2 ? 'Funil das suas equipes' : 'Seu funil'} />
      <div className="grade-indicadores">
        <Indicador rotulo="Oportunidades abertas" valor={String(abertas.length)} />
        <Indicador rotulo="Previsão (ponderada)" valor={<Sensivel acesso={valor} mascara="R$ ••••">{reais(previsto)}/mês</Sensivel>} detalhe="valor × chance da etapa" />
        <Indicador rotulo="Ganhas" valor={<Sensivel acesso={valor} mascara="R$ ••••">{reais(ganhas.reduce((s, o) => s + o.valorMensal, 0))}/mês</Sensivel>} detalhe={`${ganhas.length} negócios`} />
        <Indicador rotulo="Taxa de conversão" valor={fechadas ? `${Math.round((ganhas.length / fechadas) * 100)}%` : '—'} />
      </div>
      <Painel titulo="Funil por etapa">
        <div className="funil-barras">
          {ETAPAS_OPORTUNIDADE.map((e) => {
            const n = ops.filter((o) => o.etapa === e.id).length
            const max = Math.max(1, ...ETAPAS_OPORTUNIDADE.map((x) => ops.filter((o) => o.etapa === x.id).length))
            return (
              <div key={e.id} className="funil-linha">
                <span>{e.nome}</span>
                <div className="funil-trilho"><div className={`funil-cheio ${e.id}`} style={{ width: `${(n / max) * 100}%` }} /></div>
                <strong>{n}</strong>
              </div>
            )
          })}
        </div>
      </Painel>
    </>
  )
}

export function Oportunidades() {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const internos = useInternos()
  const ops = acesso.filtrar('oportunidades', banco.oportunidades)
  const valor = acesso.campo('oportunidades.valor')
  const [aberta, setAberta] = useState<Oportunidade | null>(null)
  const [nova, setNova] = useState(false)
  const [f, setF] = useState({ titulo: '', empresa: '', contato: '', email: '', valor: '', planoId: '' })
  const [busca, setBusca] = useState('')

  function criar() {
    if (!f.titulo.trim() || !f.empresa.trim() || !usuario) return
    const op: Oportunidade = { id: novoId('op'), titulo: f.titulo.trim(), empresa: f.empresa.trim(), contato: f.contato.trim(), email: f.email.trim(), etapa: 'lead', valorMensal: Number(f.valor.replace(',', '.')) || 0, planoId: f.planoId || undefined, origem: 'manual', donoId: usuario.id, criadaEm: dia(0) }
    alterar((b) => ({ ...b, oportunidades: [op, ...b.oportunidades] }), 'Oportunidade criada', `${op.titulo} — ${op.empresa}`, EMPRESA_PRINCIPAL)
    setF({ titulo: '', empresa: '', contato: '', email: '', valor: '', planoId: '' })
    setNova(false)
  }

  function mover(op: Oportunidade, etapa: EtapaOportunidade) {
    alterar((b) => {
      let nb = { ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, etapa } : o)) }
      // Ganhou e ainda não tem conta: cria a conta do cliente na hora
      if (etapa === 'ganha' && !op.contaId) {
        const contaId = novoId('conta')
        nb = {
          ...nb,
          contas: [...nb.contas, { id: contaId, nome: op.empresa, tipo: 'cliente', status: 'negociacao', desconto: 0, criadaEm: dia(0), donoId: op.donoId, codigoConvite: gerarCodigoConvite(op.empresa) }],
          contratos: [...nb.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }],
          oportunidades: nb.oportunidades.map((o) => (o.id === op.id ? { ...o, contaId } : o)),
        }
      }
      return nb
    }, `Oportunidade: ${ETAPAS_OPORTUNIDADE.find((e) => e.id === etapa)?.nome}`, op.titulo, EMPRESA_PRINCIPAL)
    setAberta(null)
  }

  function atribuir(op: Oportunidade, donoId: string) {
    const dono = internos.find((m) => m.id === donoId)
    alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, donoId } : o)) }), 'Oportunidade atribuída', `${op.titulo} → ${dono?.nome}`, EMPRESA_PRINCIPAL)
    setAberta({ ...op, donoId })
  }

  const visiveis = ops.filter((o) => (o.titulo + o.empresa + o.contato).toLowerCase().includes(busca.toLowerCase()))
  const nomeDono = (id?: string) => internos.find((m) => m.id === id)?.nome

  return (
    <>
      <Cabecalho titulo="Oportunidades" sub="Do primeiro contato até o contrato. Cadastros pelo portal entram aqui como lead." acoes={acesso.pode('oportunidades', 'criar') && <button onClick={() => setNova(true)}>Nova oportunidade</button>} />
      <div className="barra-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Buscar oportunidade ou empresa" /></div>
      <div className="quadro">
        {ETAPAS_OPORTUNIDADE.map((e) => {
          const lista = visiveis.filter((o) => o.etapa === e.id)
          return (
            <div key={e.id} className="coluna">
              <h3>{e.nome} <span className="contagem">{lista.length}</span></h3>
              {lista.map((o) => (
                <button key={o.id} className="ficha clicavel" onClick={() => setAberta(o)}>
                  <strong>{o.titulo}</strong>
                  <span className="mini">{o.empresa}</span>
                  <span className="valor-ficha"><Sensivel acesso={valor} mascara="R$ ••••">{reais(o.valorMensal)}/mês</Sensivel></span>
                  <span className="linha-tags">
                    {o.origem === 'cadastro' && <Tag cor="teal">Portal</Tag>}
                    {nomeDono(o.donoId) ? <span className="mini">{nomeDono(o.donoId)}</span> : <Tag cor="ambar">Sem dono</Tag>}
                  </span>
                </button>
              ))}
            </div>
          )
        })}
      </div>

      <Gaveta aberta={!!aberta} titulo={aberta?.titulo ?? ''} sub={aberta?.empresa} onFechar={() => setAberta(null)}>
        {aberta && (
          <>
            <dl className="ficha-dados">
              <dt>Contato</dt><dd>{aberta.contato || '—'}</dd>
              <dt>E-mail</dt><dd>{aberta.email || '—'}</dd>
              <dt>Valor mensal</dt><dd><Sensivel acesso={valor} mascara="R$ ••••">{reais(aberta.valorMensal)}</Sensivel></dd>
              <dt>Plano</dt><dd>{planoPorId(aberta.planoId ?? '')?.nome ?? '—'}</dd>
              <dt>Origem</dt><dd>{{ cadastro: 'Cadastro no portal', indicacao: 'Indicação', site: 'Site', manual: 'Manual' }[aberta.origem]}</dd>
              <dt>Criada em</dt><dd>{data(aberta.criadaEm)}</dd>
              <dt>Responsável</dt>
              <dd>
                {acesso.pode('oportunidades', 'atribuir', aberta) || (!aberta.donoId && acesso.pode('oportunidades', 'atribuir')) ? (
                  <select value={aberta.donoId ?? ''} onChange={(e) => atribuir(aberta, e.target.value)} aria-label="Responsável">
                    <option value="" disabled>Escolher…</option>
                    {internos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                ) : nomeDono(aberta.donoId) ?? 'Sem dono'}
              </dd>
            </dl>
            {acesso.pode('oportunidades', 'editar', aberta) ? (
              <>
                <h3>Mover para</h3>
                <div className="linha-tags espaco">
                  {ETAPAS_OPORTUNIDADE.filter((e) => e.id !== aberta.etapa).map((e) => <button key={e.id} className="secundario" onClick={() => mover(aberta, e.id)}>{e.nome}</button>)}
                </div>
                {!aberta.contaId && <p className="mini">Ao marcar como Ganha, a conta do cliente é criada sozinha, com o contrato-mestre em rascunho.</p>}
              </>
            ) : <Aviso tom="alerta">Você pode ver, mas não editar esta oportunidade (ela é de outra pessoa).</Aviso>}
          </>
        )}
      </Gaveta>

      <Gaveta aberta={nova} titulo="Nova oportunidade" onFechar={() => setNova(false)}>
        <div className="form-coluna">
          <label className="campo">O que o cliente quer<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: atendimento no WhatsApp" /></label>
          <label className="campo">Empresa<input value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })} /></label>
          <label className="campo">Contato<input value={f.contato} onChange={(e) => setF({ ...f, contato: e.target.value })} /></label>
          <label className="campo">E-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="campo">Plano<select value={f.planoId} onChange={(e) => setF({ ...f, planoId: e.target.value, valor: e.target.value ? String(planoPorId(e.target.value)?.preco_mensal ?? '') : f.valor })}>
            <option value="">Ainda não sei</option>
            {PLANOS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select></label>
          {valor >= 3 && <label className="campo">Valor mensal (R$)<input inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>}
          <button onClick={criar} disabled={!f.titulo.trim() || !f.empresa.trim()}>Criar oportunidade</button>
        </div>
      </Gaveta>
    </>
  )
}

export function Contas({ somenteLeitura }: { somenteLeitura?: boolean }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const internos = useInternos()
  const contas = acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL))
  const desconto = acesso.campo('contas.desconto')
  const custoCampo = acesso.campo('consumo.custo')
  const [aberta, setAberta] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'' | TipoConta>('')
  const [nova, setNova] = useState(false)
  const [nome, setNome] = useState('')
  const [novoTipo, setNovoTipo] = useState<TipoConta>('cliente')
  const conta = banco.contas.find((c) => c.id === aberta)
  const podeCriar = !somenteLeitura && acesso.pode('contas', 'criar')

  function criar() {
    if (!nome.trim()) return
    const c: Conta = { id: novoId('conta'), nome: nome.trim(), tipo: novoTipo, status: 'negociacao', desconto: 0, criadaEm: dia(0), donoId: acesso.usuario?.id, codigoConvite: gerarCodigoConvite(nome) }
    alterar((b) => ({ ...b, contas: [...b.contas, c], contratos: [...b.contratos, { id: novoId('ct'), contaId: c.id, tipo: 'mestre', titulo: 'Contrato-mestre (serviço, LGPD, nível de serviço)', status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }] }), 'Conta criada', `${c.nome} (${NOME_TIPO[novoTipo]})`, c.id)
    setNome('')
    setNova(false)
  }

  const lista = contas.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()) && (!tipo || c.tipo === tipo))
  return (
    <>
      <Cabecalho titulo={somenteLeitura ? 'Clientes' : 'Contas'} sub="Cada cliente tem a própria conta, isolada das outras" acoes={podeCriar && <button onClick={() => setNova(true)}>Nova conta</button>} />
      <div className="barra-filtros">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar conta" />
        <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} aria-label="Tipo de conta">
          <option value="">Todos os tipos</option>
          <option value="parceiro">Parceiros</option>
          <option value="cliente">Clientes</option>
          <option value="direto">Usuários finais diretos</option>
        </select>
      </div>
      <div className="lista-linhas">
        {lista.map((c) => {
          const dono = internos.find((m) => m.id === c.donoId)
          return (
            <button key={c.id} className="linha-item" onClick={() => setAberta(c.id)}>
              <Avatar nome={c.nome} cor="#185FA5" />
              <span className="linha-principal">
                <strong>{c.nome}</strong>
                <span className="linha-tags"><TagTipo tipo={c.tipo} /><Tag cor={c.status === 'ativa' ? 'verde' : c.status === 'negociacao' ? 'ambar' : 'cinza'}>{c.status === 'negociacao' ? 'Em negociação' : c.status === 'ativa' ? 'Ativa' : 'Pausada'}</Tag></span>
              </span>
              <span className="mini">{banco.agentes.filter((a) => a.contaId === c.id).length} agentes · {banco.membros.filter((m) => m.contaId === c.id).length} membros</span>
              <span className="mini">Responsável: {dono?.nome ?? '—'}</span>
              <span className="seta" aria-hidden="true">›</span>
            </button>
          )
        })}
        {lista.length === 0 && <Vazio>Nenhuma conta visível para você.</Vazio>}
      </div>

      <Gaveta aberta={!!conta} titulo={conta?.nome ?? ''} sub={conta ? NOME_TIPO[conta.tipo] : ''} onFechar={() => setAberta(null)} largura={560}>
        {conta && (
          <>
            {conta.observacao && <Aviso>{conta.observacao}</Aviso>}
            <dl className="ficha-dados">
              <dt>Desde</dt><dd>{data(conta.criadaEm)}</dd>
              <dt>Desconto</dt><dd><Sensivel acesso={desconto}>{Math.round(conta.desconto * 100)}%</Sensivel></dd>
              <dt>Cobrado por mês</dt><dd><Sensivel acesso={acesso.campo('contratos.valor')} mascara="R$ ••••">{reais(receitaConta(banco, conta.id))}</Sensivel></dd>
              <dt>Custo (30 dias)</dt><dd><Sensivel acesso={custoCampo} mascara="R$ ••••">{reais(custoConta(banco, conta).total)}</Sensivel></dd>
              <dt>Código de convite</dt><dd><code>{conta.codigoConvite}</code></dd>
              <dt>Responsável</dt>
              <dd>
                {!somenteLeitura && acesso.pode('contas', 'atribuir', conta) ? (
                  <select value={conta.donoId ?? ''} onChange={(e) => alterar((b) => ({ ...b, contas: b.contas.map((x) => (x.id === conta.id ? { ...x, donoId: e.target.value } : x)) }), 'Responsável da conta alterado', `${conta.nome} → ${internos.find((m) => m.id === e.target.value)?.nome}`, conta.id)} aria-label="Responsável da conta">
                    <option value="" disabled>Escolher…</option>
                    {internos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                ) : internos.find((m) => m.id === conta.donoId)?.nome ?? '—'}
              </dd>
            </dl>
            {!somenteLeitura && desconto >= 3 && acesso.pode('contas', 'editar', conta) && (
              <label className="campo">Alterar desconto
                <select value={conta.desconto} onChange={(e) => alterar((b) => ({ ...b, contas: b.contas.map((x) => (x.id === conta.id ? { ...x, desconto: Number(e.target.value) } : x)) }), 'Desconto alterado', `${conta.nome}: ${Math.round(Number(e.target.value) * 100)}%`, conta.id)}>
                  {[0, 0.05, 0.1, 0.15, 0.2, 0.5, 1].map((d) => <option key={d} value={d}>{Math.round(d * 100)}%</option>)}
                </select>
              </label>
            )}
            <h3>Membros (fazem login no portal)</h3>
            <ul className="simples">{banco.membros.filter((m) => m.contaId === conta.id).map((m) => <li key={m.id}>{m.nome} {m.status === 'pendente' && <Tag cor="ambar">Pendente</Tag>}</li>)}</ul>
            <h3>Agentes</h3>
            {banco.agentes.filter((a) => a.contaId === conta.id).length ? (
              <ul className="simples">{banco.agentes.filter((a) => a.contaId === conta.id).map((a) => <li key={a.id}>{a.nome} <Tag>{planoPorId(a.planoId)?.nome}</Tag> <Tag cor={a.status === 'ativo' ? 'verde' : 'ambar'}>{a.status}</Tag></li>)}</ul>
            ) : <Vazio>Nenhum agente.</Vazio>}
          </>
        )}
      </Gaveta>

      <Gaveta aberta={nova} titulo="Nova conta" onFechar={() => setNova(false)}>
        <div className="form-coluna">
          <label className="campo">Nome da empresa ou pessoa<input value={nome} onChange={(e) => setNome(e.target.value)} autoFocus /></label>
          <label className="campo">Tipo<select value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as TipoConta)}>
            <option value="parceiro">Parceiro</option>
            <option value="cliente">Cliente</option>
            <option value="direto">Usuário final direto</option>
          </select></label>
          <p className="mini">A conta já nasce com contrato-mestre em rascunho e um código de convite para o cliente.</p>
          <button onClick={criar} disabled={!nome.trim()}>Criar conta</button>
        </div>
      </Gaveta>
    </>
  )
}
