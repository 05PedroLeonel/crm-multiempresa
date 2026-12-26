import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais, consumo30, data, diasDoUso, mesAno, receitaConta, precoCheioConta, custoConta, somaConsumo } from '../lib/formato'
import { Aviso, Barras, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Sensivel, Tag, TagFatura, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL, META, NOME_EMPRESA, planoPorId, dia } from '../data/base'
import { CLIENTE_TIPICO } from '../data/edicao'
import { mes } from '../lib/datas'
import { medir, noPeriodo } from '../lib/marketing'
import { faltaFaturar, margemPorAgente, margemTipica, suporteDaConta, usoProprio } from '../lib/cobranca'
import { TagTipo } from './Vendas'
import { irPara } from './Clientes'
import type { Custo, Fatura } from '../types'

const DIA = 86400000
const atraso = (f: Fatura) => Math.floor((Date.now() - new Date(f.vencimento + 'T12:00:00').getTime()) / DIA)

function useValores() {
  const acesso = useAcesso()
  const vValor = acesso.campo('faturas.valor')
  const vCusto = acesso.campo('consumo.custo')
  return {
    vValor, vCusto,
    v: (n: number) => <Sensivel acesso={vValor} mascara="R$ ••••">{reais(n)}</Sensivel>,
    c: (n: number) => <Sensivel acesso={vCusto} mascara="R$ ••••">{reais(n)}</Sensivel>,
  }
}

// ---------------------------------------------------------------------
export function Resultado() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const { v, c, vValor, vCusto } = useValores()
  const [visao, setVisao] = useState<'conta' | 'agente'>('conta')
  const contas = acesso.filtrar('contas', banco.contas.filter((x) => x.id !== EMPRESA_PRINCIPAL))
  const linhas = contas.map((x) => {
    const receita = receitaConta(banco, x.id)
    const custo = custoConta(banco, x)
    const suporte = suporteDaConta(banco, x.id, dia(30)).custo
    return { x, receita, cheio: precoCheioConta(banco, x.id), custo, suporte, margem: receita - custo.total - suporte }
  }).sort((a, b) => b.receita - a.receita)
  const receita = linhas.reduce((s, l) => s + l.receita, 0)
  const casa = usoProprio(banco)
  const variaveis = linhas.reduce((s, l) => s + l.custo.ia + l.custo.whats + l.custo.impostos, 0) + casa.total
  const fixos = acesso.pode('custos', 'ler') ? banco.custos.reduce((s, x) => s + x.valorMensal, 0) : linhas.reduce((s, l) => s + l.custo.rateio, 0)
  // A mesma conta do Início: anúncio também sai do caixa
  const anuncios = medir(noPeriodo(banco, 30), banco.config.marketing.impostoMeta).total
  const resultado = receita - variaveis - fixos - anuncios
  const pesos = [
    { nome: 'custos fixos', valor: fixos }, { nome: 'anúncios', valor: anuncios }, { nome: 'os agentes da própria LN', valor: casa.total },
    ...linhas.filter((l) => l.margem < 0).map((l) => ({ nome: `o uso da ${l.x.nome}`, valor: l.custo.ia + l.custo.whats })),
  ].filter((x) => x.valor >= 0.01).sort((a, b) => b.valor - a.valor).slice(0, 2)
  const uso30 = consumo30(banco), dias = diasDoUso(uso30)
  const custoDia = dias.map((d) => uso30.filter((x) => x.data === d).reduce((s, x) => s + x.custoIA + x.custoWhats, 0))
  const ver = vValor >= 2 && vCusto >= 2

  return (
    <>
      <Cabecalho titulo="Resultado" sub="O que entra por mês contra tudo que sai: IA, WhatsApp, impostos, anúncios e custos fixos" />
      <div className="grade-indicadores">
        <Indicador rotulo="Receita do mês" valor={v(receita)} detalhe={`${reais(linhas.reduce((s, l) => s + (l.cheio - l.receita), 0))} em descontos`} />
        <Indicador rotulo="Custos variáveis" valor={c(variaveis)} detalhe="IA + WhatsApp + impostos" />
        <Indicador rotulo="Custos fixos" valor={c(fixos)} detalhe="infra, ferramentas e outros" />
        <Indicador rotulo="Anúncios" valor={<Sensivel acesso={acesso.campo('campanhas.gasto')} mascara="R$ ••••">{reais(anuncios)}</Sensivel>} detalhe="últimos 30 dias, com imposto" />
        <Indicador rotulo="Resultado" valor={ver ? reais(resultado) : 'Restrito'} tom={ver ? (resultado >= 0 ? 'bom' : 'ruim') : undefined} detalhe={ver && receita ? `${Math.round((resultado / receita) * 100)}% da receita` : undefined} />
      </div>
      {ver && resultado < 0 && <Aviso tom="alerta">O mês fecha no vermelho.{pesos.length > 0 && ` O que mais pesa: ${pesos.map((x) => `${x.nome} (${reais(x.valor)})`).join(' e ')}.`} Cada novo cliente no {CLIENTE_TIPICO.nome} melhora o resultado em cerca de {reais(margemTipica())} por mês.</Aviso>}
      {vCusto >= 2 && <Painel titulo="Custo diário de IA e WhatsApp (30 dias)"><Barras valores={custoDia} rotulos={dias.map(data)} formatar={reais} /></Painel>}
      <Painel titulo="Margem" className="sem-padding-tabela" acoes={<Segmentado rotulo="Margem" opcoes={[{ valor: 'conta', nome: 'Por cliente' }, { valor: 'agente', nome: 'Por agente' }]} valor={visao} onChange={setVisao} />}>
        {visao === 'conta' ? (
          <table>
            <thead><tr><th>Conta</th><th>Tipo</th><th className="num">Preço cheio</th><th className="num">Cobrado</th><th className="num">IA</th><th className="num">WhatsApp</th><th className="num">Suporte</th><th className="num">Margem</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.x.id} className="clicavel" onClick={() => irPara(`atendimento/clientes/${l.x.id}`)}>
                  <td><strong>{l.x.nome}</strong>{l.x.desconto === 1 && <div className="mini">Parceiro fundador: não paga, mas o custo aparece</div>}</td>
                  <td><TagTipo tipo={l.x.tipo} /></td>
                  <td className="num">{v(l.cheio)}</td>
                  <td className="num">{v(l.receita)}</td>
                  <td className="num">{c(l.custo.ia)}</td>
                  <td className="num">{c(l.custo.whats)}</td>
                  <td className="num">{c(l.suporte)}</td>
                  <td className={`num ${l.margem < 0 ? 'neg' : 'pos'}`}>{ver ? reais(l.margem) : <span className="restrito">Restrito</span>}</td>
                </tr>
              ))}
              {casa.total > 0 && (
                <tr>
                  <td><strong>{NOME_EMPRESA}</strong><div className="mini">Uso próprio dos agentes: custo da casa</div></td>
                  <td>—</td><td className="num">—</td><td className="num">—</td><td className="num">{c(casa.ia)}</td><td className="num">{c(casa.whats)}</td><td className="num">—</td>
                  <td className="num neg">{ver ? reais(-casa.total) : <span className="restrito">Restrito</span>}</td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table>
            <thead><tr><th>Agente</th><th className="num">Cobrado</th><th className="num">IA</th><th className="num">WhatsApp</th><th className="num">Servidor</th><th className="num">Impostos</th><th className="num">Margem</th></tr></thead>
            <tbody>
              {margemPorAgente(banco).map((l) => (
                <tr key={l.a.id}>
                  <td><strong>{l.a.nome}</strong><div className="mini">{banco.contas.find((x) => x.id === l.a.contaId)?.nome}</div></td>
                  <td className="num">{v(l.receita)}</td><td className="num">{c(l.ia)}</td><td className="num">{c(l.whats)}</td><td className="num">{c(l.servidor)}</td><td className="num">{c(l.impostos)}</td>
                  <td className={`num ${l.margem < 0 ? 'neg' : 'pos'}`}>{ver ? reais(l.margem) : <span className="restrito">Restrito</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mini nota-tabela">Suporte é estimado: {banco.config.agentes.horasPorChamado.toLocaleString('pt-BR')} hora por chamado, a {reais(banco.config.agentes.horaSuporte)} a hora. Dá para mudar em Regras de segurança.</p>
      </Painel>
    </>
  )
}

// ---------------------------------------------------------------------
export function ReceitaRecorrente() {
  const { banco } = useDados()
  const { v } = useValores()
  const assinados = banco.contratos.filter((c) => c.status === 'assinado' && c.tipo === 'anexo')
  const mrr = assinados.reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0)
  const cheio = assinados.reduce((s, c) => s + c.valorMensal, 0)
  const contasPagantes = new Set(assinados.filter((c) => c.desconto < 1).map((c) => c.contaId)).size
  const porPlano = [...new Set(assinados.map((c) => c.planoId ?? 'outro'))].map((p) => ({ p, nome: planoPorId(p)?.nome ?? p, qtd: assinados.filter((c) => c.planoId === p).length, valor: assinados.filter((c) => c.planoId === p).reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0) })).sort((a, b) => b.valor - a.valor)
  const porTipo = (['parceiro', 'cliente', 'direto'] as const).map((t) => ({ t, valor: assinados.filter((c) => banco.contas.find((x) => x.id === c.contaId)?.tipo === t).reduce((s, c) => s + c.valorMensal * (1 - c.desconto), 0) }))
  const pipeline = banco.oportunidades.filter((o) => ['proposta', 'negociacao'].includes(o.etapa)).reduce((s, o) => s + o.valorMensal, 0)
  const max = Math.max(1, ...porPlano.map((x) => x.valor))

  return (
    <>
      <Cabecalho titulo="Receita recorrente" sub="Quanto entra todo mês pelos contratos assinados" />
      <div className="grade-indicadores">
        <Indicador rotulo="Receita mensal recorrente" valor={v(mrr)} detalhe="contratos assinados, com desconto" />
        <Indicador rotulo="Anual (×12)" valor={v(mrr * 12)} />
        <Indicador rotulo="Média por conta pagante" valor={contasPagantes ? v(mrr / contasPagantes) : '—'} detalhe={`${contasPagantes} contas pagam`} />
        <Indicador rotulo="Descontos concedidos" valor={v(cheio - mrr)} detalhe="por mês" />
        <Indicador rotulo="Em negociação" valor={v(pipeline)} detalhe="propostas e negociações abertas" />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel titulo="Por plano">
          <div className="funil-barras">
            {porPlano.map((x) => (
              <div key={x.p} className="funil-linha largo">
                <span>{x.nome}</span>
                <div className="funil-trilho"><div className="funil-cheio" style={{ width: `${(x.valor / max) * 100}%` }} /></div>
                <strong>{x.qtd}</strong>
                <span className="mini num">{v(x.valor)}</span>
              </div>
            ))}
          </div>
          <p className="mini">Planos com valor zero são da uAIInvest (desconto de parceiro fundador).</p>
        </Painel>
        <Painel titulo="Por tipo de conta">
          <ul className="simples">{porTipo.map((x) => <li key={x.t} className="linha-efetivo"><TagTipo tipo={x.t} /><strong>{v(x.valor)}</strong></li>)}</ul>
        </Painel>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------
export function Faturas() {
  const { banco, alterar, operar } = useDados()
  const acesso = useAcesso()
  const { v, vValor } = useValores()
  const faturas = acesso.filtrar('faturas', banco.faturas)
  const [status, setStatus] = useState<'todas' | Fatura['status']>('todas')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const compAtual = mes(0)

  const faltam = faltaFaturar(banco, compAtual)
  const gerarMes = () => operar('gerarFaturas', { competencia: compAtual, vencimento: dia(-10) }, 'Faturas geradas', `${faltam.length} contas · ${mesAno(compAtual)}`, EMPRESA_PRINCIPAL)

  const lista = faturas.filter((f) => status === 'todas' || f.status === status).sort((a, b) => b.competencia.localeCompare(a.competencia) || a.contaId.localeCompare(b.contaId))
  const somar = (st: Fatura['status']) => faturas.filter((f) => f.status === st).reduce((s, f) => s + f.valor, 0)
  return (
    <>
      <Cabecalho titulo="Faturas" sub="Mensalidade, implantação e excedente. O valor sai do contrato e do consumo medido, nunca digitado." acoes={acesso.pode('faturas', 'criar') && <button disabled={!faltam.length} onClick={gerarMes}>{faltam.length ? `Gerar faturas de ${mesAno(compAtual)}` : `Faturas de ${mesAno(compAtual)} já geradas`}</button>} />
      <div className="grade-indicadores">
        <Indicador rotulo="Recebido" valor={v(somar('paga'))} tom="bom" />
        <Indicador rotulo="A receber" valor={v(somar('aberta'))} />
        <Indicador rotulo="Vencido" valor={v(somar('vencida'))} tom={somar('vencida') > 0 ? 'ruim' : undefined} />
      </div>
      <div className="barra-filtros"><Segmentado rotulo="Situação" opcoes={[{ valor: 'todas', nome: 'Todas' }, { valor: 'aberta', nome: 'Abertas' }, { valor: 'vencida', nome: 'Vencidas' }, { valor: 'paga', nome: 'Pagas' }]} valor={status} onChange={setStatus} /></div>
      <Painel className="sem-padding">
        {lista.length === 0 ? <div className="vazio-grande">Nenhuma fatura.</div> : (
          <table>
            <thead><tr><th>Conta</th><th>Mês</th><th>Itens</th><th>Vencimento</th><th className="num">Valor</th><th>Situação</th><th /></tr></thead>
            <tbody>
              {lista.map((f) => (
                <tr key={f.id}>
                  <td>{nomeConta(f.contaId)}</td>
                  <td className="nowrap">{mesAno(f.competencia)}</td>
                  <td className="mini"><details><summary>{f.itens.length} {f.itens.length === 1 ? 'item' : 'itens'}{f.itens.some((i) => i.nome.startsWith('Excedente')) && <> <Tag cor="ambar">com excedente</Tag></>}</summary><ul className="simples itens-fatura">{f.itens.map((i) => <li key={i.nome}><span>{i.nome}</span><span className="num">{v(i.valor)}</span></li>)}</ul></details></td>
                  <td>{data(f.vencimento)}</td>
                  <td className="num">{v(f.valor)}</td>
                  <td><TagFatura f={f} semValor={vValor < 2} /></td>
                  <td>{f.status !== 'paga' && f.valor > 0 && acesso.pode('faturas', 'editar', f) && <button className="secundario pequeno" onClick={() => alterar((b) => ({ ...b, faturas: b.faturas.map((x) => (x.id === f.id ? { ...x, status: 'paga' } : x)) }), 'Fatura marcada como paga', `${nomeConta(f.contaId)} · ${mesAno(f.competencia)}`, f.contaId)}>Marcar paga</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      <p className="mini">A cobrança (Pix, boleto, cartão) ainda não está ligada a um serviço de pagamento. Por enquanto a baixa é feita aqui, à mão.</p>
    </>
  )
}

// ---------------------------------------------------------------------
export function Inadimplencia() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const { v } = useValores()
  const pendentes = acesso.filtrar('faturas', banco.faturas).filter((f) => f.status !== 'paga')
  const nomeConta = (id: string) => banco.contas.find((c) => c.id === id)?.nome ?? id
  const faixas = [
    { nome: 'A vencer', f: (d: number) => d <= 0, tom: 'azul' },
    { nome: '1 a 15 dias', f: (d: number) => d >= 1 && d <= 15, tom: 'ambar' },
    { nome: '16 a 30 dias', f: (d: number) => d >= 16 && d <= 30, tom: 'ambar' },
    { nome: '31 a 60 dias', f: (d: number) => d >= 31 && d <= 60, tom: 'vermelho' },
    { nome: 'Mais de 60 dias', f: (d: number) => d > 60, tom: 'vermelho' },
  ]
  const total = pendentes.reduce((s, f) => s + f.valor, 0)
  return (
    <>
      <Cabecalho titulo="Inadimplência" sub="Faturas não pagas por tempo de atraso" />
      <div className="faixas">
        {faixas.map((x) => {
          const itens = pendentes.filter((f) => x.f(atraso(f)))
          const soma = itens.reduce((s, f) => s + f.valor, 0)
          return (
            <div key={x.nome} className={`faixa ${x.tom}`}>
              <span>{x.nome}</span>
              <strong>{v(soma)}</strong>
              <span className="mini">{itens.length} fatura{itens.length === 1 ? '' : 's'} · {total ? Math.round((soma / total) * 100) : 0}%</span>
            </div>
          )
        })}
      </div>
      <Painel titulo="Cobranças">
        {pendentes.filter((f) => atraso(f) > 0).length === 0 ? <Vazio>Ninguém em atraso.</Vazio> : (
          <ul className="lista-pessoas">
            {pendentes.filter((f) => atraso(f) > 0).sort((a, b) => atraso(b) - atraso(a)).map((f) => (
              <li key={f.id}>
                <span className="linha-principal"><strong>{nomeConta(f.contaId)}</strong><span className="mini">{mesAno(f.competencia)} · venceu {data(f.vencimento)} · {atraso(f)} dias de atraso</span></span>
                <strong>{v(f.valor)}</strong>
                {acesso.pode('faturas', 'editar', f) && <>
                  <button className="secundario" onClick={() => alterar((b) => b, 'Lembrete de cobrança enviado', `${nomeConta(f.contaId)} · ${mesAno(f.competencia)}`, f.contaId)}>Enviar lembrete</button>
                  <button onClick={() => alterar((b) => ({ ...b, faturas: b.faturas.map((x) => (x.id === f.id ? { ...x, status: 'paga' } : x)) }), 'Fatura marcada como paga', `${nomeConta(f.contaId)} · ${mesAno(f.competencia)}`, f.contaId)}>Recebido</button>
                </>}
              </li>
            ))}
          </ul>
        )}
      </Painel>
      <Aviso>Regra sugerida: lembrete automático no vencimento, aos 7 e aos 15 dias; com 30 dias o agente é pausado e o atendimento avisa o cliente. Sempre com respeito: sem ameaça e sem falar da dívida com outra pessoa.</Aviso>
    </>
  )
}

// ---------------------------------------------------------------------
const NOME_CATEGORIA: Record<Custo['categoria'], string> = { infra: 'Infraestrutura', ferramenta: 'Ferramentas', pessoal: 'Pessoal', outros: 'Outros' }

export function CustosFixos() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState({ descricao: '', categoria: 'ferramenta' as Custo['categoria'], valor: '' })
  const total = banco.custos.reduce((s, x) => s + x.valorMensal, 0)
  const variaveis = somaConsumo(consumo30(banco))
  const porCat = (Object.keys(NOME_CATEGORIA) as Custo['categoria'][]).map((c) => ({ c, v: banco.custos.filter((x) => x.categoria === c).reduce((s, x) => s + x.valorMensal, 0) })).filter((x) => x.v > 0)

  function criar() {
    const valor = Number(f.valor.replace(',', '.'))
    if (!f.descricao.trim() || !(valor > 0)) return
    const foi = alterar((b) => ({ ...b, custos: [...b.custos, { id: novoId('cu'), descricao: f.descricao.trim(), categoria: f.categoria, valorMensal: valor, desde: dia(0) }] }), 'Custo fixo cadastrado', `${f.descricao} · ${reais(valor)}/mês`, EMPRESA_PRINCIPAL)
    if (!foi) return
    setF({ descricao: '', categoria: 'ferramenta', valor: '' })
    setNovo(false)
  }

  return (
    <>
      <Cabecalho titulo="Custos fixos" sub="O que a LN paga todo mês, independente de quantos clientes tem" acoes={acesso.pode('custos', 'criar') && <button onClick={() => setNovo(true)}>Novo custo</button>} />
      <div className="grade-indicadores">
        <Indicador rotulo="Fixos por mês" valor={reais(total)} />
        <Indicador rotulo="Variáveis (30 dias)" valor={reais(variaveis.ia + variaveis.whats)} detalhe="IA + WhatsApp" />
        <Indicador rotulo="Custo total" valor={reais(total + variaveis.ia + variaveis.whats)} />
        <Indicador rotulo="Para empatar" valor={`${Math.ceil(total / (margemTipica() || 1))} clientes`} detalhe={`no plano ${CLIENTE_TIPICO.planos.map((id) => planoPorId(id)?.nome).join(' + ')}`} />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel className="sem-padding">
          <table>
            <thead><tr><th>Custo</th><th>Categoria</th><th>Desde</th><th className="num">Por mês</th><th /></tr></thead>
            <tbody>
              {banco.custos.map((x) => (
                <tr key={x.id}>
                  <td>{x.descricao}</td>
                  <td><Tag>{NOME_CATEGORIA[x.categoria]}</Tag></td>
                  <td>{data(x.desde)}</td>
                  <td className="num">{reais(x.valorMensal)}</td>
                  <td>{acesso.pode('custos', 'apagar') && <button className="texto" onClick={() => alterar((b) => ({ ...b, custos: b.custos.filter((y) => y.id !== x.id) }), 'Custo fixo removido', x.descricao, EMPRESA_PRINCIPAL)}>Remover</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Painel>
        <Painel titulo="Por categoria">
          <ul className="simples">{porCat.map((x) => <li key={x.c} className="linha-efetivo"><span>{NOME_CATEGORIA[x.c]}</span><strong>{reais(x.v)}</strong></li>)}</ul>
          <p className="mini">Preços de terceiros de {data(META.data_precos)}. Confira antes de fechar o mês.</p>
        </Painel>
      </div>
      <Gaveta aberta={novo} titulo="Novo custo fixo" onFechar={() => setNovo(false)}>
        <div className="form-coluna">
          <label className="campo">Descrição<input value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} autoFocus /></label>
          <label className="campo">Categoria<select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as Custo['categoria'] })}>{(Object.keys(NOME_CATEGORIA) as Custo['categoria'][]).map((c) => <option key={c} value={c}>{NOME_CATEGORIA[c]}</option>)}</select></label>
          <label className="campo">Valor por mês (R$)<input inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>
          <button onClick={criar}>Cadastrar</button>
        </div>
      </Gaveta>
    </>
  )
}
