// Execuções e fila de erros: nada se perde nem se repete.
import { useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { dataHora, numero, reaisFino } from '../lib/formato'
import { Cabecalho, Gaveta, Indicador, Painel, Sensivel, Tag } from '../components/ui'
import { nomeFerramenta } from '../data/modelosAgente'
import { nomeModelo } from '../lib/modelosIA'
import { nomeConta } from '../lib/operacao'
import { tentarDeNovo } from '../lib/acoes'
import type { EventoFila, ResultadoExecucao } from '../types'

const RESULTADO: Record<ResultadoExecucao, [string, 'verde' | 'azul' | 'cinza' | 'vermelho']> = { respondida: ['Respondida', 'verde'], transferida: ['Passou para pessoa', 'azul'], recusada: ['Recusada', 'cinza'], erro: ['Erro', 'vermelho'] }
const TENTATIVAS = 5

export function Execucoes({ abrirId }: { abrirId?: string } = {}) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const custo = acesso.campo('consumo.custo')
  const pode = acesso.pode('execucoes', 'editar')
  const [agente, setAgente] = useState('')
  const [resultado, setResultado] = useState<'' | ResultadoExecucao>('')
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const [quantas, setQuantas] = useState(15)
  const todas = acesso.filtrar('execucoes', banco.execucoes)
  const lista = todas.filter((x) => (!agente || x.agenteId === agente) && (!resultado || x.resultado === resultado))
  const parados = banco.eventos.filter((e) => e.situacao === 'parado'), tentando = banco.eventos.filter((e) => e.situacao === 'tentando')
  const repetidos = banco.eventos.reduce((s, e) => s + e.repetidos, 0)
  const x = todas.find((e) => e.id === aberta)
  const nomeAgente = (id?: string) => banco.agentes.find((a) => a.id === id)?.nome ?? ''
  const mudar = (e: EventoFila, m: Partial<EventoFila>, acao: string) => alterar((b) => ({ ...b, eventos: b.eventos.map((y) => (y.id === e.id ? { ...y, ...m } : y)) }), acao, e.detalhe, e.contaId)
  const demora = todas.length ? todas.reduce((s, e) => s + e.duracaoMs, 0) / todas.length / 1000 : 0
  return (
    <>
      <Cabecalho titulo="Execuções e erros" sub="Cada resposta dos agentes e tudo que falhou. O que falha tenta de novo sozinho; se não der, para aqui." />
      <div className="grade-indicadores">
        <Indicador rotulo="Erros parados" valor={String(parados.length)} tom={parados.length ? 'ruim' : 'bom'} detalhe="esperam alguém olhar" />
        <Indicador rotulo="Tentando de novo" valor={String(tentando.length)} detalhe={`até ${TENTATIVAS} vezes, com espera crescente`} />
        <Indicador rotulo="Avisos repetidos" valor={String(repetidos)} detalhe="chegaram duas vezes e contaram uma" />
        <Indicador rotulo="Tempo médio" valor={`${demora.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`} detalhe={`${todas.length} execuções recentes`} />
      </div>
      <Painel titulo="Fila de erros">
        {parados.length + tentando.length === 0 ? <div className="fila-vazia"><span>✓</span> Nada parado.</div> : (
          <ul className="lista-pessoas">
            {[...parados, ...tentando].map((e) => (
              <li key={e.id}>
                <span className={`marca-tom ${e.situacao === 'parado' ? 'vermelho' : 'ambar'}`} />
                <span className="linha-principal"><strong>{e.detalhe}</strong><span className="mini">{e.erro} · {nomeConta(banco, e.contaId)}{e.agenteId ? `, ${nomeAgente(e.agenteId)}` : ''} · {dataHora(e.criadoEm)} · {e.tentativas} {e.tentativas === 1 ? 'tentativa' : 'tentativas'}{e.proximaEm && e.situacao === 'tentando' ? `, próxima ${dataHora(e.proximaEm)}` : ''}</span></span>
                {e.situacao === 'tentando' ? <Tag cor="ambar">Tentando</Tag> : pode ? <span className="acoes-linha"><button className="secundario" onClick={() => mudar(e, tentarDeNovo(e), 'Mandou tentar de novo')}>Tentar de novo</button><button className="texto" onClick={() => confirm(`Descartar “${e.detalhe}”? Ele não será mais tentado.`) && mudar(e, { situacao: 'descartado', resolvidoPor: usuario!.nome }, 'Erro descartado')}>Descartar</button></span> : <Tag cor="vermelho">Parado</Tag>}
              </li>
            ))}
          </ul>
        )}
      </Painel>
      <div className="barra-filtros">
        <select value={agente} onChange={(e) => setAgente(e.target.value)} aria-label="Agente"><option value="">Todos os agentes</option>{banco.agentes.filter((a) => a.versao > 0).map((a) => <option key={a.id} value={a.id}>{a.nome} ({nomeConta(banco, a.contaId)})</option>)}</select>
        <select value={resultado} onChange={(e) => setResultado(e.target.value as typeof resultado)} aria-label="Resultado"><option value="">Todos os resultados</option>{(Object.keys(RESULTADO) as ResultadoExecucao[]).map((r) => <option key={r} value={r}>{RESULTADO[r][0]}</option>)}</select>
        <span className="mini">{lista.length} {lista.length === 1 ? 'execução' : 'execuções'}</span>
      </div>
      <Painel className="sem-padding rolagem">
        {lista.length === 0 ? <div className="vazio-grande">Nenhuma execução com esse filtro.</div> : (
          <table>
            <thead><tr><th>Quando</th><th>Agente</th><th>Versão</th><th>Resultado</th><th>Ferramentas</th><th className="num">Tempo</th><th className="num">Custo</th></tr></thead>
            <tbody>
              {lista.slice(0, quantas).map((e) => (
                <tr key={e.id} className="clicavel" onClick={() => setAberta(e.id)}>
                  <td className="nowrap">{dataHora(e.quando)}</td>
                  <td>{nomeAgente(e.agenteId)}<div className="mini">{nomeConta(banco, e.contaId)}</div></td>
                  <td>{e.versao ? `v${e.versao}` : '—'}</td>
                  <td><Tag cor={RESULTADO[e.resultado][1]}>{RESULTADO[e.resultado][0]}</Tag></td>
                  <td className="mini">{e.ferramentas.map(nomeFerramenta).join(', ') || '—'}</td>
                  <td className={`num ${e.duracaoMs > 10000 ? 'neg' : ''}`}>{(e.duracaoMs / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s</td>
                  <td className="num"><Sensivel acesso={custo} mascara="R$ ••••">{reaisFino(e.custo)}</Sensivel></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Painel>
      {lista.length > quantas && <button className="secundario" onClick={() => setQuantas(quantas + 30)}>Ver mais</button>}
      <Gaveta aberta={!!x} titulo="Execução" sub={x && `${nomeAgente(x.agenteId)}, ${nomeConta(banco, x.contaId)}`} onFechar={() => setAberta(null)}>
        {x && (
          <>
            <dl className="ficha-dados compacta">
              <dt>Quando</dt><dd>{dataHora(x.quando)}</dd>
              <dt>Resultado</dt><dd><Tag cor={RESULTADO[x.resultado][1]}>{RESULTADO[x.resultado][0]}</Tag></dd>
              <dt>{x.versao ? 'Versão e modelo' : 'Modelo'}</dt><dd>{x.versao ? `v${x.versao}, ` : ''}{x.modeloNome ?? (banco.agentes.find((a) => a.id === x.agenteId)?.externo ? nomeModelo(x.modelo).replace(/ [\d.]+$/, '') : nomeModelo(x.modelo))}</dd>
              <dt>Tokens</dt><dd>{numero(x.tokensEntrada)} de entrada ({numero(x.tokensCache)} do cache), {numero(x.tokensSaida)} de saída</dd>
              <dt>Mensagens no WhatsApp</dt><dd>{x.mensagensWhats}</dd>
              <dt>Custo</dt><dd><Sensivel acesso={custo} mascara="R$ ••••">{reaisFino(x.custo)}</Sensivel></dd>
              <dt>Tempo</dt><dd>{(x.duracaoMs / 1000).toLocaleString('pt-BR')} s</dd>
              <dt>Ferramentas</dt><dd>{x.ferramentas.map(nomeFerramenta).join(', ') || 'nenhuma'}</dd>
              <dt>Chave única</dt><dd><code>{x.chaveUnica}</code><div className="mini">Se o mesmo aviso chegar de novo, conta uma vez só.</div></dd>
            </dl>
            {x.conversaId && acesso.pode('conversas', 'ler') && <a className="botao-link secundario" href={`#/ia/conversas/${x.conversaId}`}>Abrir a conversa</a>}
          </>
        )}
      </Gaveta>
    </>
  )
}
