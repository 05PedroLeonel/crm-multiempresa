// O portal quando quem entra é uma pessoa que assina, e não uma empresa com agentes (CRM da uAIInvest).
import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { data, reais } from '../lib/formato'
import { emAberto } from '../lib/chamados'
import { dia, isoLocal } from '../lib/datas'
import { podePortal } from '../lib/permissoes'
import { planoPorId } from '../data/seed'
import { Aviso, Cabecalho, Indicador, Painel, Tag, Vazio } from '../components/ui'
import { PEDIDO, QuemRecebe, SITUACAO } from './PortalOperacao'
import type { SolicitacaoLgpd } from '../types'

export function InicioAssinante({ irPara }: { irPara: (r: string) => void }) {
  const { visivel: b, usuario } = useDados()
  const conta = b.contas[0]
  if (!conta || !usuario) return null
  const planos = b.contratos.filter((c) => c.tipo === 'anexo' && c.status === 'assinado')
  const mensal = planos.reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0)
  const cobranca = b.faturas.filter((f) => f.status !== 'paga' && f.valor > 0).sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0]
  const abertos = b.chamados.filter(emAberto).length
  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario.nome.split(' ')[0]}`} sub="Sua assinatura da LN" />
      {conta.status === 'negociacao' && <Aviso tom="alerta">Seu cadastro chegou. A equipe da LN vai entrar em contato para liberar o acesso.</Aviso>}
      {cobranca?.status === 'vencida' && <Aviso tom="alerta">A fatura que venceu em {data(cobranca.vencimento)} está em aberto. <button className="texto" onClick={() => irPara('contratos')}>Ver fatura</button></Aviso>}
      <div className="grade-indicadores">
        <Indicador rotulo="Plano" valor={planos.map((c) => planoPorId(c.planoId ?? '')?.nome ?? c.titulo).join(' + ') || '—'} detalhe={planos.length ? (mensal ? `${reais(mensal)} por mês` : 'sem cobrança') : 'ainda não escolhido'} />
        <Indicador rotulo="Próxima cobrança" valor={cobranca ? reais(cobranca.valor) : '—'} detalhe={cobranca ? `vence em ${data(cobranca.vencimento)}` : 'nada em aberto'} />
        <Indicador rotulo="Chamados abertos" valor={String(abertos)} />
        <Indicador rotulo="Com a gente desde" valor={data(conta.criadaEm)} />
      </div>
      {planos.length > 0 && (
        <Painel titulo="O que está na sua assinatura">
          <ul className="simples">{planos.map((c) => { const p = planoPorId(c.planoId ?? ''); return <li key={c.id}><strong>{p?.nome ?? c.titulo}:</strong> {p?.inclui}</li> })}</ul>
          <p className="mini">Os agentes explicam e organizam. Eles não recomendam compra nem venda.</p>
        </Painel>
      )}
      <Painel titulo="Atalhos">
        <div className="atalhos">
          {podePortal(usuario.papel, 'abrir_chamado') && <button className="secundario" onClick={() => irPara('chamados')}>Pedir ajuda</button>}
          <button className="secundario" onClick={() => irPara('contratos')}>Ver faturas</button>
          <button className="secundario" onClick={() => irPara('privacidade')}>Meus dados</button>
        </div>
      </Painel>
    </>
  )
}

export function PrivacidadeAssinante() {
  const { visivel: b, usuario, alterar, espiando } = useDados()
  const [tipo, setTipo] = useState<SolicitacaoLgpd['tipo']>('acesso')
  const conta = b.contas[0]
  if (!conta || !usuario) return null
  const pode = podePortal(usuario.papel, 'privacidade') && !espiando

  function exportar() {
    const tudo = { nome: usuario!.nome, exportado_em: new Date().toISOString(), cadastro: b.membros.map((m) => ({ nome: m.nome, email: m.email, desde: m.criadoEm })), chamados: b.chamados, mensagens: b.mensagens, contratos: b.contratos, faturas: b.faturas }
    const url = URL.createObjectURL(new Blob([JSON.stringify(tudo, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = `meus-dados-${isoLocal(new Date())}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    alterar((x) => x, 'Baixou os próprios dados', `${b.chamados.length} chamados e ${b.faturas.length} faturas`, undefined, 'acesso')
  }
  const pedir = () => alterar((x) => ({ ...x, lgpd: [{ id: novoId('lg'), contaId: conta.id, titular: usuario.nome, email: usuario.email, tipo, status: 'aberta', abertaEm: dia(0), prazo: dia(-15) }, ...x.lgpd] }), 'Pedido sobre os próprios dados', PEDIDO[tipo])

  return (
    <>
      <Cabecalho titulo="Dados e privacidade" sub="Seus dados são seus. A LN só usa para os agentes trabalharem para você." acoes={pode && <button onClick={exportar}>Baixar meus dados</button>} />
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Pedir algo sobre os meus dados">
          <p className="mini">Escolha o que você quer. A resposta chega em até 15 dias. As conversas ficam guardadas por {b.config.agentes.guardaDias} dias.</p>
          {pode && (
            <div className="form-linha espaco">
              <select aria-label="Pedido" value={tipo} onChange={(e) => setTipo(e.target.value as SolicitacaoLgpd['tipo'])}>{(Object.keys(PEDIDO) as SolicitacaoLgpd['tipo'][]).map((t) => <option key={t} value={t}>{PEDIDO[t]}</option>)}</select>
              <button onClick={pedir}>Pedir</button>
            </div>
          )}
          {b.lgpd.length === 0 ? <Vazio>Nenhum pedido.</Vazio> : <ul className="lista-pessoas">{b.lgpd.map((l) => <li key={l.id}><span className="linha-principal"><strong>{PEDIDO[l.tipo]}</strong><span className="mini">até {data(l.prazo)}</span></span><Tag cor={l.status === 'concluida' ? 'verde' : l.status === 'negada' ? 'cinza' : 'ambar'}>{SITUACAO[l.status]}</Tag></li>)}</ul>}
        </Painel>
        <QuemRecebe />
      </div>
    </>
  )
}
