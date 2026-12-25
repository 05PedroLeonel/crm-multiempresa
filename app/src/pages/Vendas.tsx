import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, ETAPAS_OPORTUNIDADE, NOME_TIPO, data } from '../lib/formato'
import { Busca, Cabecalho, Gaveta, Sensivel, Tag, Aviso } from '../components/ui'
import { EMPRESA_PRINCIPAL, PLANOS, planoPorId, gerarCodigoConvite, dia } from '../data/seed'
import { TIPO_PADRAO, TITULO_MESTRE } from '../data/edicao'
import type { EtapaOportunidade, Oportunidade, TipoConta } from '../types'

function useInternos() {
  const { banco } = useDados()
  return banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo')
}

export function TagTipo({ tipo }: { tipo: TipoConta }) {
  const cor = tipo === 'parceiro' ? 'roxo' : tipo === 'cliente' ? 'azul' : tipo === 'direto' ? 'verde' : 'cinza'
  return <Tag cor={cor}>{NOME_TIPO[tipo]}</Tag>
}

export function Oportunidades({ abrirId }: { abrirId?: string } = {}) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const internos = useInternos()
  const ops = acesso.filtrar('oportunidades', banco.oportunidades)
  const valor = acesso.campo('oportunidades.valor')
  const [abertaId, setAbertaId] = useState<string | null>(abrirId ?? null)
  const aberta = ops.find((o) => o.id === abertaId) ?? null
  const setAberta = (o: Oportunidade | null) => setAbertaId(o?.id ?? null)
  const [nova, setNova] = useState(false)
  const [f, setF] = useState({ titulo: '', empresa: '', contato: '', email: '', valor: '', planoId: '', modeloId: '' })
  const [busca, setBusca] = useState('')

  function criar() {
    if (!f.titulo.trim() || !f.empresa.trim() || !usuario) return
    const op: Oportunidade = { id: novoId('op'), titulo: f.titulo.trim(), empresa: f.empresa.trim(), contato: f.contato.trim(), email: f.email.trim(), etapa: 'lead', valorMensal: Number(f.valor.replace(',', '.')) || 0, planoId: f.planoId || undefined, modeloId: f.modeloId || undefined, origem: 'manual', donoId: usuario.id, criadaEm: dia(0) }
    if (!alterar((b) => ({ ...b, oportunidades: [op, ...b.oportunidades] }), 'Oportunidade criada', `${op.titulo} — ${op.empresa}`, EMPRESA_PRINCIPAL)) return
    setF({ titulo: '', empresa: '', contato: '', email: '', valor: '', planoId: '', modeloId: '' })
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
          contas: [...nb.contas, { id: contaId, nome: op.empresa, tipo: TIPO_PADRAO, status: 'negociacao', desconto: 0, criadaEm: dia(0), donoId: op.donoId, codigoConvite: gerarCodigoConvite(op.empresa) }],
          contratos: [...nb.contratos, { id: novoId('ct'), contaId, tipo: 'mestre', titulo: TITULO_MESTRE, status: 'rascunho', inicio: dia(0), valorMensal: 0, desconto: 0 }],
          oportunidades: nb.oportunidades.map((o) => (o.id === op.id ? { ...o, contaId } : o)),
        }
      }
      return nb
    }, `Oportunidade: ${ETAPAS_OPORTUNIDADE.find((e) => e.id === etapa)?.nome}`, op.titulo, EMPRESA_PRINCIPAL, 'dados', ['contas', 'contratos'])
    setAberta(null)
  }

  // Com proposta ou anúncio ligado, apagar deixaria buraco no histórico: o certo é marcar como perdida
  const presa = (op: Oportunidade) => banco.propostas.some((p) => p.oportunidadeId === op.id) || banco.leadsmkt.some((l) => l.oportunidadeId === op.id)
  function apagar(op: Oportunidade) {
    if (!confirm(`Apagar a oportunidade “${op.titulo}”?`)) return
    if (alterar((b) => ({ ...b, oportunidades: b.oportunidades.filter((o) => o.id !== op.id) }), 'Oportunidade apagada', `${op.titulo} — ${op.empresa}`, EMPRESA_PRINCIPAL)) setAberta(null)
  }

  function atribuir(op: Oportunidade, donoId: string) {
    const dono = internos.find((m) => m.id === donoId)
    alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, donoId } : o)) }), 'Oportunidade atribuída', `${op.titulo} → ${dono?.nome}`, EMPRESA_PRINCIPAL)
  }

  function ajustar(op: Oportunidade, m: Partial<Oportunidade>, detalhe: string) {
    alterar((b) => ({ ...b, oportunidades: b.oportunidades.map((o) => (o.id === op.id ? { ...o, ...m } : o)) }), 'Oportunidade atualizada', `${op.titulo}: ${detalhe}`, EMPRESA_PRINCIPAL)
  }

  const agentes = banco.modelosagente.filter((m) => !m.interno)
  const lead = aberta && banco.leadsmkt.find((l) => l.oportunidadeId === aberta.id)
  const visiveis = ops.filter((o) => (o.titulo + o.empresa + o.contato).toLowerCase().includes(busca.toLowerCase()))
  const nomeDono = (id?: string) => internos.find((m) => m.id === id)?.nome

  return (
    <>
      <Cabecalho titulo="Oportunidades" sub="Do primeiro contato até o contrato. Cadastro no portal e lead de anúncio entram aqui sozinhos." acoes={acesso.pode('oportunidades', 'criar') && <button onClick={() => setNova(true)}>Nova oportunidade</button>} />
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
                    {o.origem === 'anuncio' && <Tag cor="rosa">Anúncio</Tag>}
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
              <dt>Plano</dt><dd>{acesso.pode('oportunidades', 'editar', aberta) && valor >= 3 ? (
                <select value={aberta.planoId ?? ''} aria-label="Plano" onChange={(e) => { const p = planoPorId(e.target.value); ajustar(aberta, { planoId: p?.id, valorMensal: p?.preco_mensal ?? aberta.valorMensal }, `plano ${p?.nome ?? 'a definir'}`) }}>
                  <option value="">Ainda não sei</option>
                  {PLANOS.map((p) => <option key={p.id} value={p.id}>{p.nome} ({reais(p.preco_mensal)})</option>)}
                </select>
              ) : planoPorId(aberta.planoId ?? '')?.nome ?? '—'}</dd>
              {agentes.length > 0 && <><dt>Agente que quer</dt><dd>{acesso.pode('oportunidades', 'editar', aberta) ? (
                <select value={aberta.modeloId ?? ''} aria-label="Agente que a empresa quer" onChange={(e) => ajustar(aberta, { modeloId: e.target.value || undefined }, `quer ${banco.modelosagente.find((m) => m.id === e.target.value)?.nome ?? 'a definir'}`)}>
                  <option value="">Ainda não sei</option>
                  {agentes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              ) : banco.modelosagente.find((m) => m.id === aberta.modeloId)?.nome ?? '—'}</dd></>}
              <dt>Valor mensal</dt><dd><Sensivel acesso={valor} mascara="R$ ••••">{aberta.valorMensal ? reais(aberta.valorMensal) : 'a definir'}</Sensivel></dd>
              <dt>Origem</dt><dd>{{ cadastro: 'Cadastro no portal', indicacao: 'Indicação', site: 'Site', manual: 'Manual', anuncio: 'Anúncio no Meta' }[aberta.origem]}{aberta.campanhaId && ` · ${banco.campanhas.find((c) => c.id === aberta.campanhaId)?.nome ?? ''}`}</dd>
              {lead?.mensagem && <><dt>O que a pessoa disse</dt><dd>“{lead.mensagem}”</dd></>}
              <dt>Criada em</dt><dd>{data(aberta.criadaEm)}</dd>
              <dt>Responsável</dt>
              <dd>
                {acesso.pessoasPara('oportunidades', aberta).length > 0 ? (
                  <select value={aberta.donoId ?? ''} onChange={(e) => atribuir(aberta, e.target.value)} aria-label="Responsável">
                    <option value="" disabled>Escolher…</option>
                    {[...new Set([...acesso.pessoasPara('oportunidades', aberta), ...internos.filter((m) => m.id === aberta.donoId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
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
            {acesso.pode('oportunidades', 'apagar', aberta) && (presa(aberta) ? <p className="mini">Tem proposta ou anúncio ligado: em vez de apagar, marque como Perdida.</p> : <button className="texto" onClick={() => apagar(aberta)}>Apagar oportunidade</button>)}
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
          {agentes.length > 0 && <label className="campo">Agente que a empresa quer<select value={f.modeloId} onChange={(e) => { const m = banco.modelosagente.find((x) => x.id === e.target.value); setF({ ...f, modeloId: e.target.value, ...(m && !f.planoId ? { planoId: m.planoId, valor: String(planoPorId(m.planoId)?.preco_mensal ?? '') } : {}) }) }}><option value="">Ainda não sei</option>{agentes.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>}
          {valor >= 3 && <label className="campo">Valor mensal (R$)<input inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>}
          <button onClick={criar} disabled={!f.titulo.trim() || !f.empresa.trim()}>Criar oportunidade</button>
        </div>
      </Gaveta>
    </>
  )
}

