// Barra do topo: o que espera pela pessoa (sino) e a busca que olha tudo.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { data, reais, NOME_STATUS_CHAMADO } from '../lib/formato'
import { dia } from '../lib/datas'
import type { AppId } from '../lib/acessos'
import { abrirChamado, abrirProblema, equipeDeAcesso, nomeEquipe } from '../lib/areas'
import { emAberto, passouDoPrazo, pertoDoPrazo, solicitanteRespondeu, NOME_STATUS_PROBLEMA } from '../lib/chamados'
import { verbaDoMes } from '../lib/marketing'
import { atrasada, esperaMin } from '../lib/operacao'
import { riscoDe } from '../lib/risco'
import { atrasado, quandoFala, semAta, veCombinado, veReuniao } from '../lib/gestao'
import { EMPRESA_PRINCIPAL, NOME_EMPRESA } from '../data/base'
import { UAI } from '../data/edicao'
import { irPara } from './Clientes'

const DIA = 86400000

export interface Pendencia {
  id: string
  titulo: string
  detalhe: string
  tom: 'vermelho' | 'ambar' | 'azul' | 'verde'
  ir: string
  chamado?: string // abre por cima da tela, sem trocar de aplicativo
  problema?: string
  app: AppId | 'ajuda'
}

const ir = (p: { ir: string; chamado?: string; problema?: string }) => (p.chamado ? abrirChamado(p.chamado) : p.problema ? abrirProblema(p.problema) : irPara(p.ir))

// Tudo que espera alguma ação desta pessoa, respeitando o que ela pode ver.
export function usePendencias(): Pendencia[] {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  return useMemo(() => {
    if (!usuario) return []
    const p: Pendencia[] = []
    const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Interno' : banco.contas.find((c) => c.id === id)?.nome ?? '')

    // Quem está na equipe que entrega acesso já vê estes pedidos na fila dela, logo abaixo
    const entrega = equipeDeAcesso(banco)
    if (acesso.temApp('acessos') && acesso.pode('usuarios', 'criar') && !(entrega && usuario.equipes.includes(entrega.id))) {
      const n = banco.membros.filter((m) => m.tipo === 'interno' && m.status === 'pendente')
      if (n.length) p.push({ id: 'pedidos', titulo: `${n.length} cadastro${n.length > 1 ? 's' : ''} esperando liberação`, detalhe: `${n.map((m) => m.nome).join(', ')} · na fila de ${entrega?.nome ?? 'ninguém'}`, tom: 'ambar', ir: 'acessos/solicitacoes', app: 'acessos' })
    }
    if (acesso.pode('chamados', 'ler')) {
      const chamados = acesso.filtrar('chamados', banco.chamados).filter(emAberto)
      for (const c of chamados.filter((c) => c.responsavelId === usuario.id && c.status !== 'aguardando')) {
        const prazo = passouDoPrazo(c, banco.config) ? 'estourado' : pertoDoPrazo(c, banco.config) ? 'risco' : 'ok'
        const situacao = [solicitanteRespondeu(banco, c) && 'a pessoa respondeu', prazo === 'estourado' ? 'prazo estourado' : prazo === 'risco' ? 'prazo perto de vencer' : 'com você'].filter(Boolean).join(', ')
        p.push({ id: c.id, titulo: c.titulo, detalhe: `${c.numero} · ${nomeConta(c.contaId)} · ${situacao}`, tom: prazo === 'estourado' ? 'vermelho' : prazo === 'risco' ? 'ambar' : 'azul', ir: '', chamado: c.id, app: 'atendimento' })
      }
      // Na fila de uma equipe minha e ninguém pegou: leva para o painel do aplicativo daquela equipe
      for (const eq of banco.equipes.filter((e) => usuario.equipes.includes(e.id))) {
        const semDono = chamados.filter((c) => !c.responsavelId && c.equipeId === eq.id)
        const app = eq.fila?.app
        if (semDono.length && app && acesso.temApp(app)) p.push({ id: `semdono-${eq.id}`, titulo: `${semDono.length} para assumir na fila ${eq.nome}`, detalhe: semDono.map((c) => c.titulo).slice(0, 3).join(' · '), tom: 'ambar', ir: `${app}/paineis`, app })
      }
    }
    if (acesso.pode('atividades', 'ler')) {
      const minhas = banco.atividades.filter((a) => a.donoId === usuario.id && !a.concluida && a.quando <= dia(0))
      const atrasadas = minhas.filter((a) => a.quando < dia(0))
      if (minhas.length) p.push({ id: 'atividades', titulo: `${minhas.length} atividade${minhas.length > 1 ? 's' : ''} para hoje`, detalhe: atrasadas.length ? `${atrasadas.length} atrasada${atrasadas.length > 1 ? 's' : ''}` : minhas.map((a) => a.titulo).slice(0, 2).join(' · '), tom: atrasadas.length ? 'vermelho' : 'azul', ir: 'vendas/atividades', app: 'vendas' })
    }
    // Quem cuida da conta fica sabendo antes de virar cancelamento
    if (acesso.temApp('vendas') && acesso.pode('contas', 'ler')) for (const c of banco.contas.filter((x) => x.donoId === usuario.id)) {
      const r = riscoDe(banco, c)
      if (r?.nivel === 'alto') p.push({ id: `risco-${c.id}`, titulo: `${c.nome} pode sair`, detalhe: r.sinais.join(', '), tom: 'vermelho', ir: `vendas/contas/${c.id}`, app: 'vendas' })
    }
    if (acesso.pode('propostas', 'ler')) {
      const vencendo = acesso.filtrar('propostas', banco.propostas).filter((x) => x.status === 'enviada' && x.validade <= dia(-3))
      for (const x of vencendo) p.push({ id: x.id, titulo: `Proposta ${x.numero} ${x.validade < dia(0) ? 'venceu' : 'vence em breve'}`, detalhe: `${x.empresa} · validade ${data(x.validade)}`, tom: 'ambar', ir: `vendas/propostas/${x.id}`, app: 'vendas' })
    }
    if (acesso.pode('lgpd', 'ler')) {
      for (const l of banco.lgpd.filter((l) => !['concluida', 'negada'].includes(l.status) && new Date(l.prazo + 'T12:00:00').getTime() - Date.now() < 5 * DIA)) p.push({ id: l.id, titulo: `LGPD: pedido de ${l.titular}`, detalhe: `${nomeConta(l.contaId)} · prazo ${data(l.prazo)}`, tom: 'vermelho', ir: 'contratos/lgpd', app: 'contratos' })
    }
    if (acesso.pode('contratos', 'editar')) {
      const assinar = acesso.filtrar('contratos', banco.contratos).filter((c) => c.status === 'enviado' && !(c.assinaturas ?? []).some((a) => a.papel === NOME_EMPRESA))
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
    // Operação dos agentes. Conversa de cliente é a empresa dele que responde; aqui só o que passou de meia hora.
    // Na uAIInvest quem responde é o próprio Atendimento.
    if ((acesso.temApp('ia') || (UAI && acesso.temApp('atendimento'))) && acesso.pode('conversas', 'editar') && !usuario.admin) {
      const cv = banco.conversas.filter((c) => c.situacao === 'esperando' && esperaMin(c) > 30)
      if (cv.length) p.push({ id: 'conversas', titulo: `${cv.length} ${cv.length === 1 ? 'conversa espera' : 'conversas esperam'} gente há mais de meia hora`, detalhe: [...new Set(cv.map((c) => (UAI ? c.pessoa : nomeConta(c.contaId))))].join(', '), tom: 'ambar', ir: acesso.temApp('ia') ? 'ia/conversas' : 'atendimento/conversas', app: acesso.temApp('ia') ? 'ia' : 'atendimento' })
    }
    if (acesso.temApp('ia') && acesso.pode('execucoes', 'editar')) {
      const ev = banco.eventos.filter((e) => e.situacao === 'parado')
      if (ev.length) p.push({ id: 'erros', titulo: `${ev.length} erro${ev.length > 1 ? 's' : ''} parado${ev.length > 1 ? 's' : ''} na fila`, detalhe: ev.map((e) => e.detalhe).slice(0, 2).join(' · '), tom: 'vermelho', ir: 'ia/execucoes', app: 'ia' })
    }
    if (acesso.temApp('ia') && acesso.pode('avaliacoes', 'editar')) {
      const av = banco.avaliacoes.filter((a) => a.situacao === 'nova' && a.sugestao)
      if (av.length) p.push({ id: 'auditor', titulo: `${av.length} ${av.length === 1 ? 'sugestão' : 'sugestões'} do auditor para revisar`, detalhe: av.map((a) => a.sugestao!.titulo).slice(0, 2).join(' · '), tom: 'azul', ir: 'ia/auditor', app: 'ia' })
    }
    if (acesso.pode('implantacoes', 'editar')) {
      const minhas = banco.implantacoes.filter((i) => i.etapa !== 'publicado' && (i.responsavelId === usuario.id || !i.responsavelId))
      for (const i of minhas) p.push({ id: i.id, titulo: i.titulo, detalhe: i.homologacao?.situacao === 'aprovada' ? 'o cliente aprovou: falta colocar no ar' : i.homologacao?.situacao === 'ajustes' ? 'o cliente pediu ajustes' : `${i.responsavelId ? 'com você' : 'sem responsável'} · ${i.checklist.filter((c) => c.feito).length}/${i.checklist.length} itens${atrasada(i) ? ' · passou do prazo' : ''}`, tom: atrasada(i) || i.homologacao?.situacao === 'ajustes' ? 'vermelho' : i.responsavelId && i.homologacao?.situacao !== 'aprovada' ? 'azul' : 'ambar', ir: `ia/implantacoes/${i.id}`, app: 'ia' })
    }
    // Marketing: verba para aprovar, criativo para aprovar, contato esperando, teto do mês
    if (acesso.temApp('marketing')) {
      if (acesso.pode('verbamkt', 'editar')) for (const c of banco.campanhas.filter((c) => c.status === 'aprovacao')) p.push({ id: c.id, titulo: `Aprovar a verba de “${c.nome}”`, detalhe: `${reais(c.orcamentoDiario)} por dia`, tom: 'ambar', ir: `marketing/campanhas/${c.id}`, app: 'marketing' })
      if (acesso.pode('verbamkt', 'ler')) {
        const v = verbaDoMes(banco)
        if (v.pct >= banco.config.marketing.alertaPct || v.estoura) p.push({ id: 'verba', titulo: v.estoura ? 'A verba de anúncios vai passar do teto' : 'A verba de anúncios está perto do teto', detalhe: `${reais(v.m.gasto)} de ${reais(v.teto)}, previsto ${reais(v.previsto)}`, tom: v.estoura ? 'vermelho' : 'ambar', ir: 'marketing/verba', app: 'marketing' })
      }
      if (acesso.pode('leadsmkt', 'editar') && !usuario.admin) {
        const novos = banco.leadsmkt.filter((l) => l.status === 'novo')
        if (novos.length) p.push({ id: 'leads', titulo: `${novos.length} contato${novos.length > 1 ? 's' : ''} de anúncio esperando resposta`, detalhe: novos.map((l) => l.nome).slice(0, 3).join(', '), tom: 'ambar', ir: 'marketing/leads', app: 'marketing' })
      }
      for (const c of banco.criativos.filter((c) => c.responsavelId === usuario.id && c.status === 'reprovado')) p.push({ id: c.id, titulo: `Refazer o criativo “${c.nome}”`, detalhe: c.comentario ?? 'devolvido na aprovação', tom: 'ambar', ir: `marketing/criativos/${c.id}`, app: 'marketing' })
    }
    for (const c of banco.chamados.filter((c) => c.origem === 'interno' && c.solicitanteId === usuario.id && c.status === 'aguardando')) p.push({ id: 'resp-' + c.id, titulo: 'Falta a sua resposta', detalhe: `${c.titulo} · ${nomeEquipe(banco, c.equipeId)}`, tom: 'ambar', ir: 'ajuda', app: 'ajuda' })
    const ajuda = banco.chamados.filter((c) => c.origem === 'interno' && c.solicitanteId === usuario.id && c.status === 'entregue' && !c.avaliacao)
    for (const c of ajuda) p.push({ id: 'av-' + c.id, titulo: `Seu pedido foi resolvido: avalie`, detalhe: c.titulo, tom: 'verde', ir: 'ajuda', app: 'ajuda' })
    if (acesso.temApp('gestao')) {
      const meus = banco.combinados.filter((c) => c.donoId === usuario.id && c.situacao === 'aberto' && c.prazo && c.prazo <= dia(0)), tarde = meus.filter(atrasado)
      if (meus.length) p.push({ id: 'combinados', titulo: tarde.length ? `${tarde.length} ${tarde.length === 1 ? 'combinado seu passou' : 'combinados seus passaram'} do prazo` : `${meus.length} ${meus.length === 1 ? 'combinado' : 'combinados'} para hoje`, detalhe: meus.map((c) => c.texto).slice(0, 2).join(', '), tom: tarde.length ? 'vermelho' : 'ambar', ir: 'gestao/combinados', app: 'gestao' })
      for (const r of banco.reunioes.filter((x) => x.donoId === usuario.id && semAta(x))) p.push({ id: r.id, titulo: `Falta a ata: ${r.titulo}`, detalhe: quandoFala(r), tom: 'ambar', ir: `gestao/reunioes/${r.id}`, app: 'gestao' })
    }
    const ordem = { vermelho: 0, ambar: 1, azul: 2, verde: 3 }
    return p.sort((a, b) => ordem[a.tom] - ordem[b.tom])
  }, [banco, usuario, acesso])
}

// ---------------------------------------------------------------------
// Busca global (barra do topo)
// ---------------------------------------------------------------------
interface Resultado { tipo: string; titulo: string; detalhe: string; ir: string; chamado?: string; problema?: string }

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
    if (acesso.temApp('vendas')) for (const o of acesso.filtrar('oportunidades', banco.oportunidades).filter((o) => tem(o.titulo, o.empresa))) r.push({ tipo: 'Oportunidade', titulo: o.titulo, detalhe: o.empresa, ir: `vendas/oportunidades/${o.id}` })
    if (acesso.temApp('vendas') && acesso.pode('propostas', 'ler')) for (const p of acesso.filtrar('propostas', banco.propostas).filter((p) => tem(p.numero, p.empresa))) r.push({ tipo: 'Proposta', titulo: p.numero, detalhe: p.empresa, ir: `vendas/propostas/${p.id}` })
    // Acha também o que a pessoa só acompanha: o que ela pediu, o que a equipe passou adiante e os clientes da carteira
    for (const c of banco.chamados.filter((c) => tem(c.numero, c.titulo, c.descricao, c.categoria) && acesso.porqueAcompanha(c))) r.push({ tipo: c.origem === 'interno' ? 'Ocorrência' : 'Chamado', titulo: c.titulo, detalhe: `${c.numero} · ${c.origem === 'interno' ? nomeEquipe(banco, c.equipeId) : banco.contas.find((x) => x.id === c.contaId)?.nome} · ${NOME_STATUS_CHAMADO[c.status]}`, ir: '', chamado: c.id })
    if (acesso.pode('problemas', 'ler')) for (const x of acesso.filtrar('problemas', banco.problemas).filter((x) => tem(x.numero, x.titulo, x.causa))) r.push({ tipo: 'Problema', titulo: x.titulo, detalhe: `${x.numero} · ${nomeEquipe(banco, x.equipeId)} · ${NOME_STATUS_PROBLEMA[x.status]}`, ir: '', problema: x.id })
    if (acesso.temApp('atendimento') && acesso.pode('membrosclientes', 'ler')) for (const m of banco.membros.filter((m) => m.tipo === 'cliente' && tem(m.nome, acesso.campo('membrosclientes.email') >= 2 ? m.email : ''))) r.push({ tipo: 'Usuário de cliente', titulo: m.nome, detalhe: banco.contas.find((c) => c.id === m.contaId)?.nome ?? '', ir: `atendimento/clientes/${m.contaId}` })
    if (acesso.temApp('acessos')) for (const m of banco.membros.filter((m) => m.tipo === 'interno' && tem(m.nome, m.email, m.cargo))) r.push({ tipo: 'Pessoa da LN', titulo: m.nome, detalhe: m.cargo ?? '', ir: m.status === 'pendente' ? 'acessos/solicitacoes' : `acessos/usuarios/${m.id}` })
    if (acesso.temApp('ia')) for (const a of acesso.filtrar('agentes', banco.agentes).filter((a) => tem(a.nome))) r.push({ tipo: 'Agente', titulo: a.nome, detalhe: banco.contas.find((c) => c.id === a.contaId)?.nome ?? '', ir: `ia/agentes/${a.id}` })
    if (acesso.pode('modelos', 'ler')) for (const m of banco.modelosagente.filter((m) => tem(m.nome, m.resumo))) r.push({ tipo: 'Modelo de agente', titulo: m.nome, detalhe: m.resumo, ir: `${acesso.temApp('ia') ? 'ia' : 'vendas'}/modelos/${m.id}` })
    if (acesso.temApp('ia') || acesso.temApp('atendimento')) for (const c of acesso.filtrar('conversas', banco.conversas).filter((c) => tem(c.pessoa))) r.push({ tipo: 'Conversa', titulo: c.pessoa, detalhe: banco.contas.find((x) => x.id === c.contaId)?.nome ?? '', ir: `${acesso.temApp('ia') ? 'ia' : 'atendimento'}/conversas/${c.id}` })
    if (acesso.temApp('contratos')) for (const c of acesso.filtrar('contratos', banco.contratos).filter((c) => tem(c.titulo))) r.push({ tipo: 'Contrato', titulo: c.titulo, detalhe: banco.contas.find((x) => x.id === c.contaId)?.nome ?? '', ir: `contratos/contratos/${c.id}` })
    if (acesso.temApp('marketing')) {
      for (const c of banco.campanhas.filter((c) => tem(c.nome))) r.push({ tipo: 'Campanha', titulo: c.nome, detalhe: banco.projetos.find((p) => p.id === c.projetoId)?.nome ?? '', ir: `marketing/campanhas/${c.id}` })
      for (const l of acesso.filtrar('leadsmkt', banco.leadsmkt).filter((l) => tem(l.nome))) r.push({ tipo: 'Lead', titulo: l.nome, detalhe: banco.campanhas.find((c) => c.id === l.campanhaId)?.nome ?? '', ir: `marketing/leads/${l.id}` })
    }
    if (acesso.temApp('gestao') && acesso.quem) {
      for (const x of banco.reunioes.filter((x) => tem(x.titulo) && veReuniao(acesso.quem!, x)).slice(0, 4)) r.push({ tipo: 'Reunião', titulo: x.titulo, detalhe: quandoFala(x), ir: `gestao/reunioes/${x.id}` })
      for (const x of banco.combinados.filter((x) => x.situacao === 'aberto' && tem(x.texto) && veCombinado(acesso.quem!, x)).slice(0, 4)) r.push({ tipo: 'Combinado', titulo: x.texto, detalhe: x.prazo ? `até ${data(x.prazo)}` : 'sem prazo', ir: 'gestao/combinados' })
    }
    for (const a of banco.artigos.filter((a) => tem(a.titulo, a.categoria))) r.push({ tipo: 'Artigo de ajuda', titulo: a.titulo, detalhe: a.categoria, ir: acesso.temApp('atendimento') ? 'atendimento/conhecimento' : 'ajuda' })
    return r.slice(0, 12)
  }, [q, banco, acesso])

  const escolher = (r: Resultado) => { ir(r); setQ(''); setAberta(false); ref.current?.blur() }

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
          if (e.key === 'Enter' && resultados[sel]) escolher(resultados[sel])
          if (e.key === 'Escape') { setQ(''); ref.current?.blur() }
        }}
      />
      {aberta && q.trim().length >= 2 && (
        <div className="busca-resultados" role="listbox">
          {resultados.length === 0 ? <span className="mini">Nada encontrado no que você pode ver.</span> : resultados.map((r, i) => (
            <button key={r.tipo + r.titulo + i} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''} onMouseDown={() => escolher(r)}>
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
              <button key={p.id} className="linha-acao" onClick={() => { ir(p); setAberto(false) }}>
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

