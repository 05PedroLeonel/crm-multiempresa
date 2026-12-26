// O caixa da empresa: o que entrou e saiu, anotado conversando com o agente ou à mão. Serve para a casa e para o cliente que tem o agente.
import { useState } from 'react'
import { useDados } from '../lib/store'
import { CATEGORIAS_CAIXA, FORMAS_PAGAMENTO, lerValor, mesDe, resumirCaixa, vivos } from '../lib/caixa'
import { data, reais } from '../lib/formato'
import { dia } from '../lib/datas'
import { mexeNoCaixa, quemE } from '../lib/regras'
import { podePortal } from '../lib/permissoes'
import { Cabecalho, Indicador, Painel } from '../components/ui'
import { agentesParaMim, cuidaDoCaixa, Papo } from '../components/papo'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import type { FormaPagamento, LancamentoCaixa } from '../types'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const nomeMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`
const andar = (m: string, n: number) => { const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export function CaixaInterno() {
  const { banco, usuario } = useDados()
  return <Caixa contaId={EMPRESA_PRINCIPAL} pode={!!usuario && mexeNoCaixa(quemE(banco, usuario), EMPRESA_PRINCIPAL)} />
}
export function CaixaPortal() {
  const { usuario, espiando } = useDados()
  return <Caixa contaId={usuario!.contaId} pode={podePortal(usuario?.papel, 'ver_caixa') && !espiando} />
}

function Caixa({ contaId, pode }: { contaId: string; pode: boolean }) {
  const { visivel: b, usuario, alterar } = useDados()
  const [mes, setMes] = useState(mesDe(dia(0)))
  const [lancando, setLancando] = useState(false)
  const r = resumirCaixa(vivos(b, contaId), mes), agente = agentesParaMim(b, usuario).find((a) => cuidaDoCaixa(b, a))
  const maior = Math.max(1, ...r.categorias.map((c) => c.centavos))
  const apagar = (x: LancamentoCaixa) => confirm(`Apagar o lançamento nº ${x.numero}, de ${reais(x.centavos / 100)}?`) && alterar((y) => ({ ...y, caixa: y.caixa.map((z) => (z.id === x.id ? { ...z, apagadoEm: new Date().toISOString() } : z)) }), 'Lançamento apagado do caixa', `nº ${x.numero}: ${x.categoria}, ${reais(x.centavos / 100)}`, contaId)
  return (
    <>
      <Cabecalho titulo="Caixa" sub="O que entrou e o que saiu. Conte para o agente ou lance à mão: quem soma é o sistema." acoes={pode && <button onClick={() => setLancando(!lancando)}>{lancando ? 'Fechar' : 'Lançar à mão'}</button>} />
      {lancando && <Lancar contaId={contaId} pronto={() => setLancando(false)} />}
      <div className="barra-filtros"><button className="secundario pequeno" onClick={() => setMes(andar(mes, -1))} aria-label="Mês anterior">‹</button><strong className="nome-mes">{nomeMes(mes)}</strong><button className="secundario pequeno" disabled={mes >= mesDe(dia(0))} onClick={() => setMes(andar(mes, 1))} aria-label="Próximo mês">›</button></div>
      <div className="grade-indicadores">
        <Indicador rotulo="Entrou" valor={reais(r.entradas / 100)} tom="bom" />
        <Indicador rotulo="Saiu" valor={reais(r.gastos / 100)} />
        <Indicador rotulo="Sobrou no mês" valor={reais(r.saldo / 100)} tom={r.saldo < 0 ? 'ruim' : 'bom'} />
        <Indicador rotulo="Lançamentos" valor={String(r.itens.length)} />
      </div>
      <div className={`duas-colunas alinhar-topo ${agente ? 'larga-esquerda' : ''}`}>
        <div>
          <Painel className="sem-padding rolagem">
            {r.itens.length === 0 ? <div className="vazio-grande">Nada anotado em {nomeMes(mes)}.</div> : (
              <table>
                <thead><tr><th>Nº</th><th>Dia</th><th>O que foi</th><th>Forma</th><th className="num">Valor</th>{pode && <th />}</tr></thead>
                <tbody>{r.itens.map((x) => (
                  <tr key={x.id}>
                    <td className="mini">{x.numero}</td><td className="nowrap">{data(x.dia)}</td>
                    <td><strong>{x.categoria}</strong>{x.descricao && <div>{x.descricao}</div>}<div className="mini">{x.quem}{x.conversaId ? ', pelo agente' : ''}</div></td>
                    <td className="mini">{FORMAS_PAGAMENTO[x.forma]}</td><td className={`num ${x.tipo === 'entrada' ? 'pos' : ''}`}>{x.tipo === 'gasto' ? '− ' : '+ '}{reais(x.centavos / 100)}</td>
                    {pode && <td className="num"><button className="texto" onClick={() => apagar(x)}>Apagar</button></td>}
                  </tr>
                ))}</tbody>
              </table>
            )}
          </Painel>
          {r.categorias.length > 0 && <Painel titulo="Para onde foi">{r.categorias.map((c) => <div key={c.nome} className="uso"><div className="uso-texto"><span>{c.nome}</span><span>{reais(c.centavos / 100)}</span></div><div className="uso-barra fina"><div style={{ width: `${(c.centavos / maior) * 100}%` }} /></div></div>)}</Painel>}
        </div>
        {agente && pode && <Painel titulo={`Conte para ${agente.nome}`}><Papo agente={agente} /></Painel>}
      </div>
    </>
  )
}

function Lancar({ contaId, pronto }: { contaId: string; pronto: () => void }) {
  const { operar } = useDados()
  const [f, setF] = useState({ tipo: 'gasto' as LancamentoCaixa['tipo'], valor: '', categoria: 'Ferramentas', descricao: '', forma: 'pix' as FormaPagamento, dia: dia(0) })
  const centavos = lerValor(f.valor)
  const salvar = () => centavos && operar('lancarNoCaixa', { contaId, tipo: f.tipo, centavos, categoria: f.categoria, descricao: f.descricao, forma: f.forma, dia: f.dia }, 'Lançamento no caixa', `${f.tipo === 'gasto' ? 'Gasto' : 'Entrada'} de ${reais(centavos / 100)} em ${f.categoria}`, contaId) && pronto()
  return (
    <Painel titulo="Novo lançamento">
      <form className="form-linha" onSubmit={(e) => { e.preventDefault(); salvar() }}>
        <label className="campo curto">Tipo<select value={f.tipo} onChange={(e) => { const tipo = e.target.value as LancamentoCaixa['tipo']; setF({ ...f, tipo, categoria: CATEGORIAS_CAIXA[tipo][0] }) }}><option value="gasto">Saiu</option><option value="entrada">Entrou</option></select></label>
        <label className="campo curto">Valor (R$)<input autoFocus inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="0,00" /></label>
        <label className="campo">Categoria<input list="categorias-caixa" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} /><datalist id="categorias-caixa">{CATEGORIAS_CAIXA[f.tipo].map((c) => <option key={c} value={c} />)}</datalist></label>
        <label className="campo">Forma<select value={f.forma} onChange={(e) => setF({ ...f, forma: e.target.value as FormaPagamento })}>{(Object.keys(FORMAS_PAGAMENTO) as FormaPagamento[]).map((x) => <option key={x} value={x}>{FORMAS_PAGAMENTO[x]}</option>)}</select></label>
        <label className="campo curto">Dia<input type="date" max={dia(0)} value={f.dia} onChange={(e) => setF({ ...f, dia: e.target.value })} /></label>
        <label className="campo">Descrição<input value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="Opcional" /></label>
        <button disabled={!centavos || !f.categoria.trim() || !f.dia}>Salvar</button>
      </form>
    </Painel>
  )
}

/** O portal só mostra o Caixa para quem tem o agente que cuida dele. */
export const temCaixa = (b: Parameters<typeof cuidaDoCaixa>[0]) => b.agentes.some((a) => cuidaDoCaixa(b, a))
