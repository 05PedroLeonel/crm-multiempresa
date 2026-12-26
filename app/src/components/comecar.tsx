// Início do administrador, só no CRM instalado: o que falta para deixar de ser teste. Some quando tudo está feito ou quando a pessoa fecha.
import { useEffect, useState } from 'react'
import { useDados } from '../lib/store'
import { pedir } from '../lib/servidor'
import { EMPRESA_PRINCIPAL } from '../data/base'
import { UAI } from '../data/edicao'
import { MinhaConta } from '../pages/MinhaConta'

const lembrado = (id: string) => { try { return localStorage.getItem(`crm-comecar-${id}`) === 'fechado' } catch { return false } }

export function PrimeirosPassos() {
  const { banco, modo, usuario } = useDados()
  const eu = usuario!, ativo = modo === 'real' && eu.admin
  const [fechado, setFechado] = useState(() => lembrado(eu.id))
  const [duasEtapas, setDuasEtapas] = useState<boolean | null>(null)
  const [conta, setConta] = useState(false)
  useEffect(() => { if (ativo && !fechado && !conta) pedir<{ doisFatores: boolean }>('/api/conta').then((c) => setDuasEtapas(c.doisFatores), () => {}) }, [ativo, fechado, conta])
  if (!ativo || fechado || duasEtapas === null) return null

  const casa = banco.agentes.filter((a) => a.contaId === EMPRESA_PRINCIPAL && !a.externo)
  const deFora = banco.agentes.filter((a) => a.externo && a.status === 'ativo')
  const passos: { nome: string; texto: string; feito: boolean; onde?: string; botao: string }[] = [
    // Na uAIInvest, os agentes já respondem no aplicativo dela: aqui o passo é eles avisarem o CRM
    ...(UAI ? [{ nome: 'Ligar os agentes do aplicativo', texto: 'Cada resposta passa a aparecer aqui, com custo e resultado.', feito: deFora.length > 0 && deFora.every((a) => !!a.ultimoSinal), onde: '#/ia/agentes', botao: 'Ver os agentes' }] : [
    { nome: 'Ligar a IA', texto: 'Com a chave da Anthropic, os agentes passam a responder de verdade.', feito: !!banco.config.agentes.iaLigada, onde: '#/acessos/conexoes', botao: 'Ligar' }]),
    { nome: 'Proteger a sua conta', texto: 'Um código no celular, além da senha. Você é administrador e abre tudo.', feito: duasEtapas, botao: 'Ligar as duas etapas' },
    ...(casa.length && !UAI ? [{ nome: 'Pôr um agente numa página', texto: 'Você manda o endereço para alguém e a conversa cai no CRM.', feito: banco.agentes.some((a) => a.codigoPublico), onde: `#/ia/agentes/${casa[0].id}`, botao: 'Escolher o agente' }] : []),
    { nome: 'Trazer a equipe', texto: 'Cada pessoa entra com a própria senha e vê só o que a equipe dela libera.', feito: banco.membros.some((m) => m.tipo === 'interno' && m.id !== eu.id && m.status === 'ativo' && !m.email.endsWith('.exemplo')), onde: '#/acessos/usuarios', botao: 'Incluir gente' },
    { nome: 'Trocar os exemplos pelos dados da empresa', texto: 'As empresas e pessoas de exemplo saem. As equipes, os acessos e os modelos ficam.', feito: !banco.membros.some((m) => m.email.endsWith('.exemplo')), onde: '#/acessos/conexoes', botao: 'Ver como' },
  ]
  const falta = passos.filter((p) => !p.feito).length
  if (!falta && !conta) return null
  const fechar = () => { try { localStorage.setItem(`crm-comecar-${eu.id}`, 'fechado') } catch { /* navegador sem memória: volta na próxima vez */ } setFechado(true) }
  return (
    <section className="primeiros-passos" aria-label="Primeiros passos">
      <header><h2>{falta === passos.length ? 'Para o CRM ficar com a cara da empresa' : falta === 1 ? 'Falta um passo' : `Faltam ${falta} passos`}</h2><button className="texto" onClick={fechar}>Não mostrar mais</button></header>
      <ol>
        {passos.map((p) => (
          <li key={p.nome} className={p.feito ? 'feito' : ''}>
            <span className="passo-marca" aria-hidden="true">{p.feito ? '✓' : ''}</span>
            <div>
              <strong>{p.nome}</strong>
              <span className="mini">{p.feito ? 'Feito' : p.texto}</span>
              {!p.feito && (p.onde ? <a className="link" href={p.onde}>{p.botao}</a> : <button className="texto" onClick={() => setConta(true)}>{p.botao}</button>)}
            </div>
          </li>
        ))}
      </ol>
      {conta && <MinhaConta fechar={() => setConta(false)} />}
    </section>
  )
}
