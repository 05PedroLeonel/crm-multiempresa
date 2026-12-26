// Conversar com um agente da própria empresa, de dentro do CRM. A conversa fica guardada e só quem conversou (ou quem cuida das conversas) vê.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useDados } from '../lib/store'
import { usePedido } from '../lib/pedido'
import { falasDe, rascunhoDe, versaoNoAr } from '../lib/operacao'
import { mexeNoCaixa, quemE } from '../lib/regras'
import { podePortal } from '../lib/permissoes'
import { Baloes, TesteConversa } from './conversa'
import { Aviso, Gaveta, Segmentado, Vazio } from './ui'
import type { Agente, Banco, FerramentaId, Membro } from '../types'

/** Quem não lê o cadastro do agente ainda sabe o que ele faz, pelo modelo de onde ele veio. */
export const ferramentasDe = (b: Banco, a: Agente): FerramentaId[] => (versaoNoAr(b, a) ?? rascunhoDe(b, a))?.ferramentas ?? b.modelosagente.find((m) => m.id === a.modeloId)?.ferramentas ?? []
export const cuidaDoCaixa = (b: Banco, a: Agente) => ferramentasDe(b, a).includes('lancar_financeiro')

/** Os agentes da própria empresa com quem esta pessoa pode conversar. O servidor confere de novo. */
export function agentesParaMim(b: Banco, u: Membro | null): Agente[] {
  if (!u) return []
  return b.agentes.filter((a) => a.contaId === u.contaId && !a.externo && (a.status === 'teste' || (a.versao > 0 && a.status !== 'rascunho'))
    && (u.tipo === 'cliente' ? podePortal(u.papel, cuidaDoCaixa(b, a) ? 'ver_caixa' : 'ver_agentes') : !cuidaDoCaixa(b, a) || mexeNoCaixa(quemE(b, u), a.contaId)))
}

const COMECOS: [FerramentaId, string[]][] = [
  ['lancar_financeiro', ['gastei 45 no mercado hoje, no pix', 'recebi 800 de um cliente ontem, no pix', 'mostra o extrato do mês', 'apaga o último']],
  ['pesquisar_fontes', ['o que saiu de novo esta semana?', 'teve novidade sobre inteligência artificial?']],
  ['marcar_horario', ['quais horários vocês têm amanhã?', 'quero marcar um horário']],
]
const comecosDe = (b: Banco, a: Agente) => COMECOS.find(([f]) => ferramentasDe(b, a).includes(f))?.[1] ?? ['O que vocês fazem?', 'Quanto custa?', 'Quero falar com uma pessoa']

export function Papo({ agente }: { agente: Agente }) {
  const { banco, visivel, modo, usuario } = useDados()
  const { fazer, ocupado, erro } = usePedido()
  const [texto, setTexto] = useState('')
  const [indo, setIndo] = useState('')
  const [nova, setNova] = useState(false)
  const [id, setId] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  const atual = useMemo(() => {
    if (nova) return undefined
    const minhas = visivel.conversas.filter((c) => c.agenteId === agente.id && c.quemId === usuario?.id)
    return minhas.find((c) => c.id === id) ?? minhas.filter((c) => c.situacao !== 'encerrada').sort((a, b) => b.ultimaEm.localeCompare(a.ultimaEm))[0]
  }, [visivel.conversas, agente.id, usuario?.id, id, nova])
  const falas = atual ? falasDe(visivel, atual.id).filter((f) => f.de !== 'nota' && (f.de !== 'sistema' || !f.texto.startsWith('Resumo para'))) : []
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [falas.length, indo])

  // Na demonstração não há servidor: o simulador responde e nada fica guardado
  if (modo === 'exemplo') {
    const v = versaoNoAr(banco, agente) ?? rascunhoDe(banco, agente)
    return v ? <TesteConversa key={agente.id} agente={agente} cfg={v} sugestoes={comecosDe(banco, agente)} /> : <Vazio>Este agente ainda não tem versão.</Vazio>
  }
  async function enviar(t: string) {
    if (!t.trim() || ocupado) return
    setTexto(''); setIndo(t.trim())
    const r = await fazer<{ conversaId: string }>(`/api/agentes/${agente.id}/conversar`, { texto: t.trim(), conversaId: nova ? undefined : atual?.id })
    if (r) { setId(r.conversaId); setNova(false) } else setTexto(t)
    setTimeout(() => setIndo(''), r ? 400 : 0) // o balão provisório sai quando a resposta já chegou na tela
  }
  const espera = atual && ['esperando', 'pessoa'].includes(atual.situacao), jaChegou = !!indo && falas.some((f) => f.de === 'cliente' && f.texto === indo && Date.now() - +new Date(f.quando) < 120_000)
  return (
    <div className="papo">
      <div className="papo-tela">
        {falas.length === 0 && !indo && <p className="mini">Escreva do seu jeito, como em uma mensagem. A conversa fica guardada aqui.</p>}
        <Baloes falas={falas} />
        {indo && !jaChegou && <div className="msg cliente"><p>{indo}</p></div>}
        {ocupado && !espera && <div className="msg resposta digitando" aria-label="Respondendo"><span /><span /><span /></div>}
        <div ref={fim} />
      </div>
      {!banco.config.agentes.iaLigada && <Aviso tom="alerta">A IA ainda não está ligada, então o agente só chama uma pessoa. Para ligar: Painel de Acessos, Conexões.</Aviso>}
      {espera && <Aviso>{atual.situacao === 'pessoa' ? 'Uma pessoa da equipe está nesta conversa.' : 'O agente chamou uma pessoa da equipe. A resposta chega aqui.'}</Aviso>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {falas.length === 0 && !indo && <div className="chips-escolha">{comecosDe(banco, agente).map((s) => <button key={s} type="button" className="chip" onClick={() => enviar(s)}>{s}</button>)}</div>}
      <form className="form-linha" onSubmit={(e) => { e.preventDefault(); void enviar(texto) }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={`Mensagem para ${agente.nome}`} aria-label={`Mensagem para ${agente.nome}`} />
        <button disabled={!texto.trim() || ocupado}>Enviar</button>
        {falas.length > 0 && <button type="button" className="secundario" onClick={() => { setNova(true); setId(null) }}>Nova conversa</button>}
      </form>
    </div>
  )
}

/** O botão do topo: escolhe um agente da casa e conversa, sem sair da tela em que está. */
export function FalarComAgente({ fechar, comecarEm }: { fechar: () => void; comecarEm?: string }) {
  const { banco, usuario } = useDados()
  const lista = agentesParaMim(banco, usuario)
  const [qual, setQual] = useState(comecarEm ?? lista[0]?.id ?? '')
  const agente = lista.find((a) => a.id === qual) ?? lista[0]
  const m = agente && banco.modelosagente.find((x) => x.id === agente.modeloId)
  return (
    <Gaveta aberta titulo="Falar com um agente" sub="Os agentes que trabalham para a sua empresa" onFechar={fechar} largura={560}>
      {!agente ? <Vazio>Nenhum agente da sua empresa está no ar para você.</Vazio> : (
        <>
          {lista.length > 1 && <div className="espaco"><Segmentado rotulo="Agente" opcoes={lista.map((a) => ({ valor: a.id, nome: a.nome }))} valor={agente.id} onChange={setQual} /></div>}
          {m && <p className="mini">{m.resumo}</p>}
          <Papo key={agente.id} agente={agente} />
        </>
      )}
    </Gaveta>
  )
}
