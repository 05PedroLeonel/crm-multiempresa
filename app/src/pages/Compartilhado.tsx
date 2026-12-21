import { useState } from 'react'
import { useDados, novoId } from '../lib/store'
import { pode, ehInterno } from '../lib/permissoes'
import { reais, reaisFino, numero, tokensCurto, somaConsumo, data, dataHora, NOME_STATUS_CHAMADO, FLUXO_CHAMADO } from '../lib/formato'
import { Aviso, Barras, Cabecalho, Indicador, Painel, Tag, Vazio } from '../components/ui'
import { META, PLANOS, planoPorId, EMPRESA_PRINCIPAL } from '../data/seed'
import type { Canal, Plano, StatusChamado } from '../types'

const NOME_CANAL: Record<Canal, string> = { whatsapp: 'WhatsApp', crm: 'Dentro do CRM', site: 'Site', 'crm+whatsapp': 'CRM + WhatsApp' }

export function Catalogo({ irPara }: { irPara: (rota: string) => void }) {
  const { usuario, alterar } = useDados()
  const verCustos = usuario ? pode(usuario.papel, 'ver_custos') : false
  const podeContratar = usuario ? pode(usuario.papel, 'contratar') : false
  const grupos = [...new Set(PLANOS.map((p) => p.grupo))]
  const [feito, setFeito] = useState<string | null>(null)

  function contratar(p: Plano) {
    if (!usuario) return
    if (p.id === 'sob-medida') {
      irPara('chamados')
      return
    }
    const contratoId = novoId('ct')
    const ehAgente = p.grupo !== 'CRM' || p.id === 'copiloto'
    alterar(
      (x) => {
        const conta = x.contas.find((c) => c.id === usuario.contaId)!
        return {
          ...x,
          contratos: [...x.contratos, { id: contratoId, contaId: conta.id, tipo: 'anexo', planoId: p.id, titulo: `Anexo: ${p.nome}`, status: 'enviado', inicio: new Date().toISOString().slice(0, 10), valorMensal: p.preco_mensal, desconto: conta.desconto }],
          agentes: ehAgente
            ? [...x.agentes, { id: novoId('ag'), contaId: conta.id, contratoId, planoId: p.id, nome: p.nome, canal: p.whatsapp ? 'whatsapp' : 'crm', status: 'ativando', chave: 'agt_••••' + Math.random().toString(16).slice(2, 6) }]
            : x.agentes,
        }
      },
      'Plano contratado',
      `${p.nome} — aguardando assinatura do anexo`,
    )
    setFeito(p.nome)
  }

  return (
    <>
      <Cabecalho titulo="Catálogo e preços" sub={verCustos ? 'Preço, média de tokens, custo e margem de cada plano' : 'Planos disponíveis para a sua conta'} />
      {feito && <Aviso>{feito} contratado. O anexo do contrato foi enviado; o agente fica “ativando” até a assinatura.</Aviso>}
      {verCustos && (
        <Aviso>
          Premissas: dólar a {reais(META.dolar)}; WhatsApp a US$ {META.whatsapp_usd} por mensagem; {Math.round(META.imposto_taxas * 100)}% reservado para imposto e taxa de cobrança (confirmar com contador); plataforma de {reais(META.plataforma_brl_mes)}/mês dividida por {META.contas_rateio} contas. Custo calculado com a franquia usada inteira (pior caso). Excedente: {reais(META.excedente.crm_site)} por resposta no CRM/site e {reais(META.excedente.whatsapp)} no WhatsApp.
        </Aviso>
      )}
      {grupos.map((g) => (
        <Painel key={g} titulo={g}>
          <div className="grade-planos">
            {PLANOS.filter((p) => p.grupo === g).map((p) => (
              <article key={p.id} className="plano">
                <div className="plano-topo">
                  <h3>{p.nome}</h3>
                  {p.whatsapp && <Tag cor="verde">WhatsApp</Tag>}
                </div>
                <div className="preco">{p.id === 'sob-medida' && <small>a partir de </small>}{reais(p.preco_mensal)}<span>/mês</span></div>
                <p>{p.inclui}</p>
                {verCustos && (
                  <dl className="custos">
                    {p.tokens_medios_por_resposta && (
                      <>
                        <dt>Modelos</dt><dd>{p.modelos.map((m) => m.replace('Claude ', '')).join(' + ')}</dd>
                        <dt>Tokens de entrada</dt><dd>{numero(p.tokens_medios_por_resposta.entrada)}</dd>
                        <dt>…reaproveitados (cache)</dt><dd>{numero(p.tokens_medios_por_resposta.em_cache)}</dd>
                        <dt>Tokens de saída</dt><dd>{numero(p.tokens_medios_por_resposta.saida)}</dd>
                        <dt>IA por resposta</dt><dd>{reaisFino(p.custo_ia_por_resposta)}</dd>
                        {p.whatsapp && (<><dt>WhatsApp por resposta</dt><dd>{reaisFino(p.custo_whatsapp_por_resposta)}</dd></>)}
                        <dt>Franquia inteira</dt><dd>{reais(p.custo_consumo_franquia_cheia)}</dd>
                      </>
                    )}
                    <dt>Plataforma + impostos</dt><dd>{reais(p.rateio_plataforma + p.impostos_e_taxas)}</dd>
                    <dt>Custo total/mês</dt><dd>{reais(p.custo_total_mes)}</dd>
                    <dt>Margem</dt><dd className={p.margem_pct < 40 ? 'neg' : 'pos'}>{reais(p.margem_mes)} ({p.margem_pct}%)</dd>
                  </dl>
                )}
                {podeContratar && (
                  <button onClick={() => contratar(p)}>{p.id === 'sob-medida' ? 'Abrir chamado' : 'Contratar'}</button>
                )}
              </article>
            ))}
          </div>
        </Painel>
      ))}
    </>
  )
}

export function Agentes() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_agentes') : false
  const interno = usuario ? ehInterno(usuario.papel) : false
  const nomeConta = (id: string) => b.contas.find((c) => c.id === id)?.nome ?? id

  return (
    <>
      <Cabecalho titulo={interno ? 'Agentes ativos' : 'Meus agentes'} sub="Todo agente nasce de um contrato e trabalha dentro de uma conta" />
      <Aviso>Cada agente tem uma chave própria que só lê e escreve no CRM da conta dele. O código do agente é da empresa principal; os dados são do cliente.</Aviso>
      {b.agentes.length === 0 && <Vazio>Nenhum agente ainda. Veja o catálogo.</Vazio>}
      <div className="lista-cartoes">
        {b.agentes.map((a) => {
          const plano = planoPorId(a.planoId)
          const cons = somaConsumo(b.consumo.filter((c) => c.agenteId === a.id))
          const franquia = plano?.respostas_incluidas ?? 0
          const uso = franquia ? Math.min(100, (cons.respostas / franquia) * 100) : 0
          return (
            <article key={a.id} className="cartao">
              <div className="cartao-topo estatico">
                <div>
                  <strong>{a.nome}</strong>
                  <div className="linha-tags">
                    {interno && <Tag cor="azul">{nomeConta(a.contaId)}</Tag>}
                    <Tag>{plano?.nome}</Tag>
                    <Tag cor={a.canal.includes('whatsapp') ? 'verde' : 'cinza'}>{NOME_CANAL[a.canal]}</Tag>
                    <Tag cor={a.status === 'ativo' ? 'verde' : a.status === 'ativando' ? 'ambar' : 'cinza'}>{a.status}</Tag>
                  </div>
                </div>
                {podeGerir && a.status !== 'ativando' && (
                  <button className="secundario" onClick={() => alterar((x) => ({ ...x, agentes: x.agentes.map((y) => (y.id === a.id ? { ...y, status: y.status === 'ativo' ? 'pausado' : 'ativo' } : y)) }), a.status === 'ativo' ? 'Agente pausado' : 'Agente reativado', `${a.nome} — ${nomeConta(a.contaId)}`, a.contaId)}>
                    {a.status === 'ativo' ? 'Pausar' : 'Reativar'}
                  </button>
                )}
              </div>
              <div className="cartao-corpo">
                <div className="uso">
                  <div className="uso-texto"><span>{numero(cons.respostas)} de {numero(franquia)} respostas (30 dias)</span><span className="mini">chave {a.chave}</span></div>
                  <div className="uso-barra"><div style={{ width: `${uso}%` }} className={uso > 90 ? 'alto' : ''} /></div>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

export function Consumo() {
  const { visivel: b, usuario } = useDados()
  const verCustos = usuario ? pode(usuario.papel, 'ver_custos') : false
  const interno = usuario ? ehInterno(usuario.papel) : false
  const total = somaConsumo(b.consumo)
  const dias = [...new Set(b.consumo.map((c) => c.data))].sort()
  const porDia = dias.map((d) => b.consumo.filter((c) => c.data === d).reduce((s, c) => s + c.respostas, 0))

  return (
    <>
      <Cabecalho titulo="Consumo" sub="Últimos 30 dias, medido a cada resposta dos agentes" />
      <div className="grade-indicadores">
        <Indicador rotulo="Respostas" valor={numero(total.respostas)} />
        <Indicador rotulo="Tokens de entrada" valor={tokensCurto(total.entrada)} detalhe={`${tokensCurto(total.cache)} reaproveitados do cache`} />
        <Indicador rotulo="Tokens de saída" valor={tokensCurto(total.saida)} />
        {verCustos && <Indicador rotulo="Custo IA" valor={reais(total.ia)} />}
        {verCustos && <Indicador rotulo="Custo WhatsApp" valor={reais(total.whats)} />}
      </div>
      <Painel titulo="Respostas por dia">
        <Barras valores={porDia} rotulos={dias.map(data)} formatar={numero} />
      </Painel>
      <Painel titulo="Por agente">
        <table>
          <thead>
            <tr>
              <th>Agente</th>{interno && <th>Conta</th>}<th className="num">Respostas</th><th className="num">Entrada</th><th className="num">Saída</th>
              {verCustos && <th className="num">IA</th>}{verCustos && <th className="num">WhatsApp</th>}
            </tr>
          </thead>
          <tbody>
            {b.agentes.map((a) => {
              const c = somaConsumo(b.consumo.filter((x) => x.agenteId === a.id))
              return (
                <tr key={a.id}>
                  <td>{a.nome}</td>
                  {interno && <td>{b.contas.find((x) => x.id === a.contaId)?.nome}</td>}
                  <td className="num">{numero(c.respostas)}</td>
                  <td className="num">{tokensCurto(c.entrada)}</td>
                  <td className="num">{tokensCurto(c.saida)}</td>
                  {verCustos && <td className="num">{reais(c.ia)}</td>}
                  {verCustos && <td className="num">{reais(c.whats)}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
        {!verCustos && <p className="mini">O cliente vê o uso, não o custo interno.</p>}
      </Painel>
    </>
  )
}

export function Chamados() {
  const { visivel: b, usuario, alterar } = useDados()
  const podeGerir = usuario ? pode(usuario.papel, 'gerir_chamados') : false
  const podeAbrir = usuario ? pode(usuario.papel, 'abrir_chamado') && !ehInterno(usuario.papel) : false
  const interno = usuario ? ehInterno(usuario.papel) : false
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [tipo, setTipo] = useState<'sob_medida' | 'suporte'>('sob_medida')
  const nomeConta = (id: string) => b.contas.find((c) => c.id === id)?.nome ?? id

  function abrir() {
    if (!usuario || !titulo.trim()) return
    alterar((x) => ({ ...x, chamados: [{ id: novoId('ch'), contaId: usuario.contaId, titulo: titulo.trim(), descricao: descricao.trim(), tipo, status: 'triagem', criadoEm: new Date().toISOString().slice(0, 10) }, ...x.chamados] }), 'Chamado aberto', titulo)
    setTitulo('')
    setDescricao('')
  }

  function mover(id: string, para: StatusChamado) {
    const ch = b.chamados.find((c) => c.id === id)!
    alterar(
      (x) => {
        let novo = { ...x, chamados: x.chamados.map((c) => (c.id === id ? { ...c, status: para, valorProjeto: c.valorProjeto ?? (para === 'proposta' && c.tipo === 'sob_medida' ? 3000 : undefined), valorMensal: c.valorMensal ?? (para === 'proposta' && c.tipo === 'sob_medida' ? 497 : undefined) } : c)) }
        // Sob medida entregue vira agente ativo, igual aos outros, com anexo de contrato
        if (para === 'entregue' && ch.tipo === 'sob_medida') {
          const contratoId = novoId('ct')
          const conta = x.contas.find((c) => c.id === ch.contaId)
          novo = {
            ...novo,
            contratos: [...novo.contratos, { id: contratoId, contaId: ch.contaId, tipo: 'anexo', planoId: 'sob-medida', titulo: `Anexo: ${ch.titulo}`, status: 'assinado', inicio: new Date().toISOString().slice(0, 10), valorMensal: ch.valorMensal ?? 497, desconto: conta?.desconto ?? 0 }],
            agentes: [...novo.agentes, { id: novoId('ag'), contaId: ch.contaId, contratoId, planoId: 'sob-medida', nome: ch.titulo, canal: 'crm+whatsapp', status: 'ativo', chave: 'agt_••••' + Math.random().toString(16).slice(2, 6) }],
          }
        }
        return novo
      },
      `Chamado: ${NOME_STATUS_CHAMADO[para]}`,
      `${ch.titulo} — ${nomeConta(ch.contaId)}`,
      ch.contaId,
    )
  }

  const colunas: StatusChamado[] = [...FLUXO_CHAMADO, 'recusado']
  return (
    <>
      <Cabecalho titulo="Chamados" sub="Sob medida: triagem → proposta → aprovado → desenvolvimento → entregue (vira agente ativo)" />
      {podeAbrir && (
        <Painel titulo="Abrir chamado">
          <div className="form-coluna">
            <div className="form-linha">
              <input placeholder="O que você precisa?" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
              <select value={tipo} onChange={(e) => setTipo(e.target.value as 'sob_medida' | 'suporte')}>
                <option value="sob_medida">Novo agente ou automação (sob medida)</option>
                <option value="suporte">Problema com algo que já tenho</option>
              </select>
            </div>
            <textarea placeholder="Explique com suas palavras" value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} />
            <div><button onClick={abrir}>Enviar chamado</button></div>
          </div>
        </Painel>
      )}
      <div className="quadro">
        {colunas.map((st) => {
          const lista = b.chamados.filter((c) => c.status === st)
          return (
            <div key={st} className="coluna">
              <h3>{NOME_STATUS_CHAMADO[st]} <span className="contagem">{lista.length}</span></h3>
              {lista.map((c) => {
                const i = FLUXO_CHAMADO.indexOf(c.status)
                const prox = i >= 0 && i < FLUXO_CHAMADO.length - 1 ? FLUXO_CHAMADO[i + 1] : null
                return (
                  <div key={c.id} className="ficha">
                    <strong>{c.titulo}</strong>
                    {interno && <span className="mini">{nomeConta(c.contaId)}</span>}
                    <p>{c.descricao}</p>
                    <div className="linha-tags">
                      <Tag cor={c.tipo === 'sob_medida' ? 'roxo' : 'ambar'}>{c.tipo === 'sob_medida' ? 'Sob medida' : 'Suporte'}</Tag>
                      <span className="mini">{data(c.criadoEm)}</span>
                    </div>
                    {c.valorProjeto && <span className="mini">Proposta: {reais(c.valorProjeto)} + {reais(c.valorMensal ?? 0)}/mês</span>}
                    {podeGerir && prox && (
                      <div className="ficha-acoes">
                        <button className="secundario" onClick={() => mover(c.id, prox)}>→ {NOME_STATUS_CHAMADO[prox]}</button>
                        {c.status !== 'entregue' && <button className="texto" onClick={() => mover(c.id, 'recusado')}>Recusar</button>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function AuditoriaPagina() {
  const { visivel: b, usuario } = useDados()
  const interno = usuario ? ehInterno(usuario.papel) : false
  const nomeConta = (id: string) => (id === EMPRESA_PRINCIPAL ? 'Empresa principal' : b.contas.find((c) => c.id === id)?.nome ?? id)
  return (
    <>
      <Cabecalho titulo="Registro de auditoria" sub="Quem fez o quê, e quando. Ninguém apaga." />
      <Painel>
        {b.auditoria.length === 0 ? <Vazio>Nada registrado ainda.</Vazio> : (
          <table>
            <thead><tr><th>Quando</th><th>Quem</th>{interno && <th>Conta</th>}<th>Ação</th><th>Detalhe</th></tr></thead>
            <tbody>
              {b.auditoria.map((a) => (
                <tr key={a.id}><td>{dataHora(a.quando)}</td><td>{a.quem}</td>{interno && <td>{nomeConta(a.contaId)}</td>}<td>{a.acao}</td><td>{a.detalhe}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
    </>
  )
}
