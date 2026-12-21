import { useEffect, useMemo, useRef, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { reais, numero, data, dataHora, receitaConta, somaConsumo, ETAPAS_OPORTUNIDADE } from '../lib/formato'
import { type AppId } from '../lib/acessos'
import { Avatar, Tag } from '../components/ui'
import { EMPRESA_PRINCIPAL, dia } from '../data/seed'
import { sla } from './Atendimento'
import { irPara } from './Clientes'

const DIA = 86400000

function piorSla(c: Parameters<typeof sla>[0], cfg: Parameters<typeof sla>[1]) {
  const s = sla(c, cfg)
  if (s.resposta === 'estourado' || s.solucao === 'estourado') return 'estourado'
  if (s.resposta === 'risco' || s.solucao === 'risco') return 'risco'
  return 'ok'
}

export interface Pendencia {
  id: string
  titulo: string
  detalhe: string
  tom: 'vermelho' | 'ambar' | 'azul' | 'verde'
  ir: string
  app: AppId | 'ajuda'
}

// Tudo que espera alguma ação desta pessoa, respeitando o que ela pode ver.
export function usePendencias(): Pendencia[] {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  return useMemo(() => {
    if (!usuario) return []
    const p: Pendencia[] = []
    const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno' : banco.contas.find((c) => c.id === id)?.nome ?? '')

    if (acesso.pode('usuarios', 'editar')) {
      const n = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente')
      if (n.length) p.push({ id: 'pedidos', titulo: `${n.length} pedido${n.length > 1 ? 's' : ''} de acesso esperando liberação`, detalhe: n.map((m) => m.nome).join(', '), tom: 'ambar', ir: 'acessos/solicitacoes', app: 'acessos' })
    }
    if (acesso.temApp('atendimento')) {
      const chamados = acesso.filtrar('chamados', banco.chamados).filter((c) => !['entregue', 'recusado'].includes(c.status))
      for (const c of chamados.filter((c) => c.responsavelId === usuario.id)) {
        const s = piorSla(c, banco.config)
        p.push({ id: c.id, titulo: c.titulo, detalhe: `${nomeConta(c.contaId)} · ${s === 'estourado' ? 'prazo estourado' : s === 'risco' ? 'prazo perto de vencer' : 'com você'}`, tom: s === 'estourado' ? 'vermelho' : s === 'risco' ? 'ambar' : 'azul', ir: `atendimento/fila/${c.id}`, app: 'atendimento' })
      }
      const semDono = chamados.filter((c) => !c.responsavelId && c.equipeId && usuario.equipes.includes(c.equipeId))
      if (semDono.length) p.push({ id: 'semdono', titulo: `${semDono.length} chamado${semDono.length > 1 ? 's' : ''} sem responsável na sua fila`, detalhe: semDono.map((c) => c.titulo).slice(0, 3).join(' · '), tom: 'ambar', ir: 'atendimento/fila', app: 'atendimento' })
    }
    if (acesso.pode('atividades', 'ler')) {
      const minhas = banco.atividades.filter((a) => a.donoId === usuario.id && !a.concluida && a.quando <= dia(0))
      const atrasadas = minhas.filter((a) => a.quando < dia(0))
      if (minhas.length) p.push({ id: 'atividades', titulo: `${minhas.length} atividade${minhas.length > 1 ? 's' : ''} para hoje`, detalhe: atrasadas.length ? `${atrasadas.length} atrasada${atrasadas.length > 1 ? 's' : ''}` : minhas.map((a) => a.titulo).slice(0, 2).join(' · '), tom: atrasadas.length ? 'vermelho' : 'azul', ir: 'vendas/atividades', app: 'vendas' })
    }
    if (acesso.pode('propostas', 'ler')) {
      const vencendo = acesso.filtrar('propostas', banco.propostas).filter((x) => x.status === 'enviada' && x.validade <= dia(-3))
      for (const x of vencendo) p.push({ id: x.id, titulo: `Proposta ${x.numero} ${x.validade < dia(0) ? 'venceu' : 'vence em breve'}`, detalhe: `${x.empresa} · validade ${data(x.validade)}`, tom: 'ambar', ir: 'vendas/propostas', app: 'vendas' })
    }
    if (acesso.pode('lgpd', 'ler')) {
      for (const l of banco.lgpd.filter((l) => !['concluida', 'negada'].includes(l.status) && new Date(l.prazo + 'T12:00:00').getTime() - Date.now() < 5 * DIA)) p.push({ id: l.id, titulo: `LGPD: pedido de ${l.titular}`, detalhe: `${nomeConta(l.contaId)} · prazo ${data(l.prazo)}`, tom: 'vermelho', ir: 'contratos/lgpd', app: 'contratos' })
    }
    if (acesso.pode('contratos', 'editar')) {
      const assinar = acesso.filtrar('contratos', banco.contratos).filter((c) => c.status === 'enviado' && !(c.assinaturas ?? []).some((a) => a.papel === 'LN'))
      if (assinar.length) p.push({ id: 'assinar', titulo: `${assinar.length} contrato${assinar.length > 1 ? 's' : ''} esperando assinatura da LN`, detalhe: [...new Set(assinar.map((c) => nomeConta(c.contaId)))].join(', '), tom: 'ambar', ir: 'contratos/contratos', app: 'contratos' })
    }
    if (acesso.pode('faturas', 'editar')) {
      const vencidas = acesso.filtrar('faturas', banco.faturas).filter((f) => f.status === 'vencida')
      if (vencidas.length) p.push({ id: 'vencidas', titulo: `${vencidas.length} fatura${vencidas.length > 1 ? 's' : ''} vencida${vencidas.length > 1 ? 's' : ''}`, detalhe: [...new Set(vencidas.map((f) => nomeConta(f.contaId)))].join(', '), tom: 'vermelho', ir: 'financeiro/inadimplencia', app: 'financeiro' })
    }
    if (acesso.pode('incidentes', 'editar')) {
      const inc = banco.incidentes.filter((i) => !i.resolvido)
      if (inc.length) p.push({ id: 'incidentes', titulo: `${inc.length} incidente${inc.length > 1 ? 's' : ''} aberto${inc.length > 1 ? 's' : ''} em agentes`, detalhe: inc.map((i) => i.descricao).slice(0, 2).join(' · '), tom: 'vermelho', ir: 'ia/incidentes', app: 'ia' })
    }
    if (acesso.pode('implantacoes', 'editar')) {
      const minhas = banco.implantacoes.filter((i) => i.etapa !== 'publicado' && (i.responsavelId === usuario.id || !i.responsavelId))
      for (const i of minhas) p.push({ id: i.id, titulo: i.titulo, detalhe: `${i.responsavelId ? 'com você' : 'sem responsável'} · ${i.checklist.filter((c) => c.feito).length}/${i.checklist.length} itens`, tom: i.responsavelId ? 'azul' : 'ambar', ir: 'ia/implantacoes', app: 'ia' })
    }
    const ajuda = banco.chamados.filter((c) => c.origem === 'interno' && c.solicitanteId === usuario.id && c.status === 'entregue' && !c.avaliacao)
    for (const c of ajuda) p.push({ id: 'av-' + c.id, titulo: `Seu pedido foi resolvido: avalie`, detalhe: c.titulo, tom: 'verde', ir: 'ajuda', app: 'ajuda' })
    const ordem = { vermelho: 0, ambar: 1, azul: 2, verde: 3 }
    return p.sort((a, b) => ordem[a.tom] - ordem[b.tom])
  }, [banco, usuario, acesso])
}

// ---------------------------------------------------------------------
// Tela inicial
// ---------------------------------------------------------------------
export function Inicio({ aviso }: { aviso?: string }) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const u = acesso.usuario!
  const apps = acesso.appsDisponiveis()
  const pendencias = usePendencias()
  const hora = new Date().getHours()
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const hojeTxt = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const hoje = hojeTxt.charAt(0).toUpperCase() + hojeTxt.slice(1)
  const equipes = u.equipes.map((id) => banco.equipes.find((e) => e.id === id)).filter(Boolean)
  const historico = (acesso.pode('auditoria', 'ler') ? banco.auditoria : banco.auditoria.filter((a) => a.quem === u.nome)).slice(0, 6)
  const kpis = useKpis()

  return (
    <div className="inicio">
      {aviso && <div className="aviso alerta">{aviso}</div>}
      <section className="boas-vindas">
        <div>
          <span className="data-hoje">{hoje}</span>
          <h1>{saudacao}, {u.nome.split(' ')[0]}</h1>
          <div className="linha-tags">
            {u.admin && <Tag cor="coral">Administrador · acesso total</Tag>}
            {equipes.map((e) => <Tag key={e!.id} cor={e!.cor}>{e!.nome}</Tag>)}
            {!u.admin && equipes.length === 0 && <Tag>Sem equipe</Tag>}
          </div>
        </div>
        <div className="atalhos">
          {acesso.pode('atividades', 'criar') && <a className="atalho" href="#/vendas/atividades">+ Atividade</a>}
          {acesso.pode('oportunidades', 'criar') && <a className="atalho" href="#/vendas/oportunidades">+ Oportunidade</a>}
          {acesso.pode('chamados', 'criar') && <a className="atalho" href="#/atendimento/fila">+ Chamado</a>}
          <a className="atalho" href="#/ajuda">Preciso de ajuda</a>
        </div>
      </section>

      {kpis.length > 0 && (
        <div className="grade-indicadores inicio-kpis">
          {kpis.map((k) => (
            <a key={k.rotulo} className="indicador clicavel" href={`#/${k.ir}`}>
              <span className="rotulo">{k.rotulo}</span>
              <strong className="valor">{k.valor}</strong>
              {k.detalhe && <span className="detalhe">{k.detalhe}</span>}
            </a>
          ))}
        </div>
      )}

      <div className="inicio-colunas">
        <section className="painel">
          <div className="painel-topo"><h2>Para você agora</h2>{pendencias.length > 0 && <span className="contagem">{pendencias.length}</span>}</div>
          {pendencias.length === 0 ? (
            <div className="tudo-em-dia"><span aria-hidden="true">✓</span><strong>Tudo em dia</strong><span className="mini">Nada esperando por você.</span></div>
          ) : (
            <div className="lista-acoes">
              {pendencias.slice(0, 9).map((p) => (
                <button key={p.id} className="linha-acao" onClick={() => irPara(p.ir)}>
                  <span className={`marca-tom ${p.tom}`} aria-hidden="true" />
                  <span className="linha-principal"><strong>{p.titulo}</strong><span className="mini">{p.detalhe}</span></span>
                  <span className="seta">›</span>
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="painel">
          <div className="painel-topo"><h2>{acesso.pode('auditoria', 'ler') ? 'Movimento recente' : 'O que você fez'}</h2>{acesso.pode('auditoria', 'ler') && <a className="link" href="#/acessos/auditoria">Auditoria</a>}</div>
          {historico.length === 0 ? <p className="mini">Nada ainda.</p> : (
            <ol className="feed">
              {historico.map((a) => (
                <li key={a.id}>
                  <Avatar nome={a.quem} />
                  <div><span><strong>{a.quem}</strong> · {a.acao}</span><span className="mini">{a.detalhe}</span><span className="mini">{dataHora(a.quando)}</span></div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <h2 className="titulo-secao">Seus aplicativos</h2>
      {apps.length === 0 ? <p className="vazio">Você ainda não tem acesso a nenhum aplicativo. Fale com um administrador.</p> : (
        <div className="grade-apps">
          {apps.map((a) => {
            const areas = acesso.areasDe(a.id)
            const conta = pendencias.filter((p) => p.app === a.id).length
            return (
              <div key={a.id} className="cartao-app" style={{ ['--cor-app' as string]: a.cor }}>
                <a className="cartao-app-topo" href={`#/${a.id}/${areas[0].id}`}>
                  <span className="app-sigla grande" style={{ background: a.cor }}>{a.sigla}</span>
                  <span className="linha-principal"><strong>{a.nome}</strong><span className="mini">{a.descricao}</span></span>
                  {conta > 0 && <span className="bolinha">{conta}</span>}
                </a>
                <div className="cartao-app-areas">
                  {areas.map((ar) => <a key={ar.id} href={`#/${a.id}/${ar.id}`}>{ar.nome}</a>)}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function useKpis() {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  const k: { rotulo: string; valor: string; detalhe?: string; ir: string }[] = []
  if (!usuario) return k
  if (acesso.temApp('atendimento')) {
    const ch = acesso.filtrar('chamados', banco.chamados).filter((c) => !['entregue', 'recusado'].includes(c.status))
    const estourados = ch.filter((c) => piorSla(c, banco.config) === 'estourado').length
    k.push({ rotulo: 'Chamados abertos', valor: String(ch.length), detalhe: estourados ? `${estourados} fora do prazo` : 'todos no prazo', ir: 'atendimento/painel' })
  }
  if (acesso.temApp('vendas')) {
    const ops = acesso.filtrar('oportunidades', banco.oportunidades).filter((o) => !['ganha', 'perdida'].includes(o.etapa))
    const prev = ops.reduce((s, o) => s + o.valorMensal * (ETAPAS_OPORTUNIDADE.find((e) => e.id === o.etapa)?.chance ?? 0), 0)
    k.push({ rotulo: 'Oportunidades em aberto', valor: String(ops.length), detalhe: acesso.campo('oportunidades.valor') >= 2 ? `${reais(prev)}/mês previstos` : undefined, ir: 'vendas/oportunidades' })
  }
  if (acesso.temApp('financeiro') && acesso.campo('faturas.valor') >= 2) {
    const mrr = banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL).reduce((s, c) => s + receitaConta(banco, c.id), 0)
    k.push({ rotulo: 'Receita mensal', valor: reais(mrr), detalhe: 'contratos assinados', ir: 'financeiro/recorrente' })
  }
  if (acesso.temApp('ia')) {
    const ag = acesso.filtrar('agentes', banco.agentes)
    const r = somaConsumo(banco.consumo.filter((c) => ag.some((a) => a.id === c.agenteId)))
    k.push({ rotulo: 'Agentes no ar', valor: String(ag.filter((a) => a.status === 'ativo').length), detalhe: `${numero(r.respostas)} respostas em 30 dias`, ir: 'ia/saude' })
  }
  if (acesso.temApp('contratos')) {
    const c = acesso.filtrar('contratos', banco.contratos)
    k.push({ rotulo: 'Contratos assinados', valor: String(c.filter((x) => x.status === 'assinado').length), detalhe: `${c.filter((x) => x.status === 'enviado').length} esperando assinatura`, ir: 'contratos/painel' })
  }
  if (acesso.temApp('acessos')) {
    const ativos = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'ativo').length
    k.push({ rotulo: 'Pessoas na LN', valor: String(ativos), detalhe: `${banco.equipes.length} equipes`, ir: 'acessos/usuarios' })
  }
  return k
}

// ---------------------------------------------------------------------
// Busca global (barra do topo)
// ---------------------------------------------------------------------
interface Resultado { tipo: string; titulo: string; detalhe: string; ir: string }

export function BuscaGlobal() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [q, setQ] = useState('')
  const [aberta, setAberta] = useState(false)
  const [sel, setSel] = useState(0)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)) { e.preventDefault(); ref.current?.focus() }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  const resultados = useMemo<Resultado[]>(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const tem = (...s: (string | undefined)[]) => s.some((x) => x?.toLowerCase().includes(t))
    const r: Resultado[] = []
    const baseContas = acesso.temApp('atendimento') ? 'atendimento/clientes' : 'vendas/contas'
    if (acesso.temApp('atendimento') || acesso.temApp('vendas')) for (const c of acesso.filtrar('contas', banco.contas.filter((c) => c.id !== EMPRESA_PRINCIPAL)).filter((c) => tem(c.nome, c.codigoConvite))) r.push({ tipo: 'Cliente', titulo: c.nome, detalhe: c.status, ir: `${baseContas}/${c.id}` })
    if (acesso.temApp('vendas')) for (const o of acesso.filtrar('oportunidades', banco.oportunidades).filter((o) => tem(o.titulo, o.empresa))) r.push({ tipo: 'Oportunidade', titulo: o.titulo, detalhe: o.empresa, ir: 'vendas/oportunidades' })
    if (acesso.temApp('vendas') && acesso.pode('propostas', 'ler')) for (const p of acesso.filtrar('propostas', banco.propostas).filter((p) => tem(p.numero, p.empresa))) r.push({ tipo: 'Proposta', titulo: p.numero, detalhe: p.empresa, ir: 'vendas/propostas' })
    if (acesso.temApp('atendimento')) for (const c of acesso.filtrar('chamados', banco.chamados).filter((c) => tem(c.titulo, c.descricao, c.categoria))) r.push({ tipo: 'Chamado', titulo: c.titulo, detalhe: `${c.origem === 'interno' ? 'Interno' : banco.contas.find((x) => x.id === c.contaId)?.nome} · ${c.status}`, ir: `atendimento/fila/${c.id}` })
    if (acesso.temApp('atendimento') && acesso.pode('membrosclientes', 'ler')) for (const m of banco.membros.filter((m) => m.tipo === 'cliente' && tem(m.nome, acesso.campo('membrosclientes.email') >= 2 ? m.email : ''))) r.push({ tipo: 'Usuário de cliente', titulo: m.nome, detalhe: banco.contas.find((c) => c.id === m.contaId)?.nome ?? '', ir: `atendimento/clientes/${m.contaId}` })
    if (acesso.temApp('acessos')) for (const m of banco.membros.filter((m) => m.tipo === 'interno' && tem(m.nome, m.email, m.cargo))) r.push({ tipo: 'Pessoa da LN', titulo: m.nome, detalhe: m.cargo ?? '', ir: 'acessos/usuarios' })
    if (acesso.temApp('ia')) for (const a of acesso.filtrar('agentes', banco.agentes).filter((a) => tem(a.nome))) r.push({ tipo: 'Agente', titulo: a.nome, detalhe: banco.contas.find((c) => c.id === a.contaId)?.nome ?? '', ir: `ia/agentes/${a.id}` })
    if (acesso.temApp('contratos')) for (const c of acesso.filtrar('contratos', banco.contratos).filter((c) => tem(c.titulo))) r.push({ tipo: 'Contrato', titulo: c.titulo, detalhe: banco.contas.find((x) => x.id === c.contaId)?.nome ?? '', ir: 'contratos/contratos' })
    for (const a of banco.artigos.filter((a) => tem(a.titulo, a.categoria))) r.push({ tipo: 'Artigo de ajuda', titulo: a.titulo, detalhe: a.categoria, ir: acesso.temApp('atendimento') ? 'atendimento/conhecimento' : 'ajuda' })
    return r.slice(0, 12)
  }, [q, banco, acesso])

  const ir = (r: Resultado) => { irPara(r.ir); setQ(''); setAberta(false); ref.current?.blur() }

  return (
    <div className="busca-global">
      <input
        ref={ref}
        type="search"
        value={q}
        placeholder="Buscar clientes, chamados, pessoas…  ( / )"
        aria-label="Busca global"
        onChange={(e) => { setQ(e.target.value); setAberta(true); setSel(0) }}
        onFocus={() => setAberta(true)}
        onBlur={() => setTimeout(() => setAberta(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, resultados.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
          if (e.key === 'Enter' && resultados[sel]) ir(resultados[sel])
          if (e.key === 'Escape') { setQ(''); ref.current?.blur() }
        }}
      />
      {aberta && q.trim().length >= 2 && (
        <div className="busca-resultados" role="listbox">
          {resultados.length === 0 ? <span className="mini">Nada encontrado no que você pode ver.</span> : resultados.map((r, i) => (
            <button key={r.tipo + r.titulo + i} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''} onMouseDown={() => ir(r)}>
              <span className="tipo-resultado">{r.tipo}</span>
              <span className="linha-principal"><strong>{r.titulo}</strong><span className="mini">{r.detalhe}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Sino de avisos
// ---------------------------------------------------------------------
export function Sino() {
  const pendencias = usePendencias()
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    const fechar = () => setAberto(false)
    window.addEventListener('hashchange', fechar)
    return () => window.removeEventListener('hashchange', fechar)
  }, [])
  const urgentes = pendencias.filter((p) => p.tom === 'vermelho').length
  return (
    <div className="sino">
      <button className="botao-icone" onClick={() => setAberto(!aberto)} aria-label={`Avisos: ${pendencias.length}`} aria-expanded={aberto}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {pendencias.length > 0 && <span className={`bolinha ${urgentes ? 'urgente' : ''}`}>{pendencias.length}</span>}
      </button>
      {aberto && (
        <>
          <div className="fundo-invisivel" onClick={() => setAberto(false)} />
          <div className="menu-avisos">
            <strong>Avisos</strong>
            {pendencias.length === 0 ? <span className="mini">Tudo em dia.</span> : pendencias.map((p) => (
              <button key={p.id} className="linha-acao" onClick={() => { irPara(p.ir); setAberto(false) }}>
                <span className={`marca-tom ${p.tom}`} aria-hidden="true" />
                <span className="linha-principal"><strong>{p.titulo}</strong><span className="mini">{p.detalhe}</span></span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

