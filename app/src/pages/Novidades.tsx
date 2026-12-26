// O que o Agente de Pesquisa separou nas fontes que a empresa escolheu, sempre com o motivo e a origem.
import { useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { usePedido } from '../lib/pedido'
import { dataHora } from '../lib/formato'
import { limpar } from '../lib/texto'
import { Aviso, Busca, Cabecalho, Tag, Vazio } from '../components/ui'
import { ferramentasDe } from '../components/papo'

const CONFIANCA = { alta: ['verde', 'Fato claro'], media: ['azul', 'Parte é leitura'], baixa: ['ambar', 'Pouca informação'] } as const
interface Rodada { lidas: number; novas: number; repetidas: number; explicadas: number; entregues: number; fontesComErro: string[] }

export function Novidades({ contaId, portal }: { contaId: string; portal?: boolean }) {
  const { visivel: b, modo, usuario } = useDados()
  const acesso = useAcesso()
  const { fazer, ocupado, erro } = usePedido()
  const [busca, setBusca] = useState('')
  const [tema, setTema] = useState('')
  const [fim, setFim] = useState<Rodada | null>(null)
  const agente = b.agentes.find((a) => a.contaId === contaId && ferramentasDe(b, a).includes('pesquisar_fontes'))
  const todos = b.achados.filter((x) => x.contaId === contaId).sort((x, y) => y.quando.localeCompare(x.quando))
  const temas = [...new Set(todos.flatMap((x) => x.temas))].slice(0, 14)
  const lista = todos.filter((x) => (!tema || x.temas.includes(tema)) && limpar(x.titulo + x.leitura).includes(limpar(busca)))
  const pode = modo === 'real' && !!agente && usuario?.tipo === 'interno' && acesso.pode('agentes', 'editar', agente)
  return (
    <>
      <Cabecalho titulo="Novidades" sub={portal ? 'O que saiu sobre os assuntos da sua empresa' : 'O que o Agente de Pesquisa separou para a empresa. Sem novidade, ele fica quieto.'}
        acoes={pode && <button className="secundario" disabled={ocupado} onClick={async () => setFim(await fazer<Rodada>(`/api/agentes/${agente.id}/pesquisar`))}>{ocupado ? 'Lendo as fontes…' : 'Procurar agora'}</button>} />
      {erro && <Aviso tom="alerta">{erro}</Aviso>}
      {fim && <Aviso tom={fim.fontesComErro.length ? 'alerta' : 'ok'}>{fim.lidas} notícias lidas, {fim.novas} novas, {fim.repetidas} repetidas, {fim.entregues} entregues aqui.{fim.fontesComErro.length > 0 && ` Não abriram: ${fim.fontesComErro.join('; ')}.`}</Aviso>}
      {todos.length > 0 && <div className="barra-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Buscar novidade" /><div className="chips-escolha">{temas.map((t) => <button key={t} type="button" aria-pressed={tema === t} className={`chip ${tema === t ? 'ligado' : ''}`} onClick={() => setTema(tema === t ? '' : t)}>{t}</button>)}</div></div>}
      {lista.length === 0 ? <Vazio>{todos.length ? 'Nada com esse filtro.' : agente ? 'Ainda não há novidades. Os assuntos e as fontes ficam na base do agente: “Temas” e “Fontes”.' : 'Nenhum agente de pesquisa trabalhando para esta empresa.'}</Vazio> : (
        <div className="lista-novidades">{lista.map((x) => (
          <article key={x.id} className="novidade">
            <header><h2>{x.titulo}</h2><span className="mini">{dataHora(x.quando)}</span></header>
            <p>{x.leitura}</p>
            <footer><Tag cor={CONFIANCA[x.confianca][0]}>{CONFIANCA[x.confianca][1]}</Tag>{x.temas.map((t) => <Tag key={t}>{t}</Tag>)}<span className="fontes">{x.fontes.map((f) => <a key={f.endereco} className="link" href={f.endereco} target="_blank" rel="noreferrer">{f.nome}</a>)}</span></footer>
          </article>
        ))}</div>
      )}
    </>
  )
}
