import { useAcesso, useDados } from '../lib/store'
import { reais, reaisFino, numero, tokensCurto, somaConsumo, data } from '../lib/formato'
import { Aviso, Barras, Cabecalho, Indicador, Painel, Sensivel, Tag } from '../components/ui'
import { META, PLANOS } from '../data/base'
import { UAI } from '../data/edicao'
import { DIFICULDADE } from '../data/modelosAgente'
import type { Plano } from '../types'

// Catálogo visto por dentro da LN. Custo e margem dependem do campo "planos.custo".
export function CatalogoInterno() {
  const acesso = useAcesso()
  // Na uAIInvest os três agentes atendem todos os assinantes: não dá para dizer o custo de um plano sozinho
  const custo = UAI ? 0 : acesso.campo('planos.custo')
  const grupos = [...new Set(PLANOS.map((p) => p.grupo))]
  return (
    <>
      <Cabecalho titulo="Catálogo e preços" sub={custo >= 2 ? 'Preço, média de tokens, custo e margem de cada plano' : 'Planos que a LN vende'} />
      {custo >= 2 && (
        <Aviso>
          Premissas: dólar a {reais(META.dolar)}; WhatsApp a {reaisFino(META.whatsapp_brl)} por mensagem; {Math.round(META.imposto_taxas * 100)}% para imposto e taxa de cobrança (confirmar com contador); plataforma de {reais(META.plataforma_brl_mes)}/mês dividida por {META.contas_rateio} contas. Custo com a franquia usada inteira. Excedente: {reais(META.excedente.crm_site)} por resposta no CRM/site e {reais(META.excedente.whatsapp)} no WhatsApp.
        </Aviso>
      )}
      {UAI ? <Aviso>Preços de exemplo, para ver as contas funcionando. O custo de IA é dos três agentes juntos e está em Financeiro → Resultado.</Aviso> : custo < 2 && <Aviso tom="alerta">Custo e margem dos planos são restritos para o seu acesso.</Aviso>}
      {grupos.map((g) => (
        <Painel key={g} titulo={g}>
          <div className="grade-planos">{PLANOS.filter((p) => p.grupo === g).map((p) => <CartaoPlano key={p.id} p={p} mostrarCusto={custo >= 2} />)}</div>
        </Painel>
      ))}
      {!UAI && <Painel titulo="Implantação, paga uma vez" className="rolagem">
        <table>
          <thead><tr><th>Agente</th><th className="num">Prazo de trabalho</th><th className="num">Preço sugerido</th>{custo >= 2 && <th className="num">Custo estimado</th>}</tr></thead>
          <tbody>{(['simples', 'media', 'alta'] as const).map((d) => <tr key={d}><td>{DIFICULDADE[d]}</td><td className="num">{META.implantacao[d].horas} horas</td><td className="num">{reais(META.implantacao[d].preco)}</td>{custo >= 2 && <td className="num">{reais(META.implantacao[d].horas * META.hora_equipe)}</td>}</tr>)}</tbody>
        </table>
        <p className="mini">Sugestão inicial. Cobre a montagem da base, os testes e a primeira semana de acompanhamento.</p>
      </Painel>}
    </>
  )
}

export function CartaoPlano({ p, mostrarCusto, acao }: { p: Plano; mostrarCusto: boolean; acao?: React.ReactNode }) {
  return (
    <article className="plano">
      <div className="plano-topo">
        <h3>{p.nome}</h3>
        {p.whatsapp && <Tag cor="verde">WhatsApp</Tag>}
        {UAI && <Tag cor="ambar">Exemplo</Tag>}
      </div>
      <div className="preco">{p.id === 'sob-medida' && <small>a partir de </small>}{reais(p.preco_mensal)}<span>/mês</span></div>
      <p>{p.inclui}</p>
      {mostrarCusto && (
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
          <dt>Margem</dt><dd className={p.margem_pct < 40 ? 'neg' : 'pos'}>{reais(p.margem_mes)} ({p.margem_pct.toLocaleString('pt-BR')}%)</dd>
        </dl>
      )}
      {acao}
    </article>
  )
}

// Consumo por dentro da LN (Operação de IA e Financeiro)
export function ConsumoInterno() {
  const { banco } = useDados()
  const acesso = useAcesso()
  const custo = acesso.campo('consumo.custo')
  const linhas = acesso.filtrar('consumo', banco.consumo.map((c) => ({ ...c })))
  const agentes = acesso.filtrar('agentes', banco.agentes)
  const total = somaConsumo(linhas)
  const dias = [...new Set(linhas.map((c) => c.data))].sort()
  const porDia = dias.map((d) => linhas.filter((c) => c.data === d).reduce((s, c) => s + c.respostas, 0))
  const fmt = (v: number) => <Sensivel acesso={custo} mascara="R$ ••••">{reais(v)}</Sensivel>
  return (
    <>
      <Cabecalho titulo="Consumo" sub="Últimos 30 dias, medido a cada resposta dos agentes" />
      <div className="grade-indicadores">
        <Indicador rotulo="Respostas" valor={numero(total.respostas)} />
        <Indicador rotulo="Tokens de entrada" valor={tokensCurto(total.entrada)} detalhe={`${tokensCurto(total.cache)} do cache`} />
        <Indicador rotulo="Tokens de saída" valor={tokensCurto(total.saida)} />
        <Indicador rotulo="Custo de IA" valor={fmt(total.ia)} />
        <Indicador rotulo="Custo de WhatsApp" valor={fmt(total.whats)} />
      </div>
      <Painel titulo="Respostas por dia"><Barras valores={porDia} rotulos={dias.map(data)} formatar={numero} /></Painel>
      <Painel titulo="Por agente">
        <table>
          <thead><tr><th>Agente</th><th>Conta</th><th className="num">Respostas</th><th className="num">Entrada</th><th className="num">Saída</th><th className="num">IA</th><th className="num">WhatsApp</th></tr></thead>
          <tbody>
            {agentes.map((a) => {
              const c = somaConsumo(linhas.filter((x) => x.agenteId === a.id))
              return (
                <tr key={a.id}>
                  <td>{a.nome}</td>
                  <td>{banco.contas.find((x) => x.id === a.contaId)?.nome}</td>
                  <td className="num">{numero(c.respostas)}</td>
                  <td className="num">{tokensCurto(c.entrada)}</td>
                  <td className="num">{tokensCurto(c.saida)}</td>
                  <td className="num">{fmt(c.ia)}</td>
                  <td className="num">{fmt(c.whats)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Painel>
    </>
  )
}
