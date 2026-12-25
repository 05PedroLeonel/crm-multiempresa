// Balões de conversa e a tela de experimentar um agente antes de ele ir para o ar.
import { useEffect, useRef, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { dataHora, reaisFino } from '../lib/formato'
import { responder, type EstadoConversa } from '../lib/motor'
import type { Agente, Banco, ConfigAgente, Fala } from '../types'

export function Baloes({ falas }: { falas: Fala[] }) {
  return (
    <div className="conversa">
      {falas.map((f) => f.de === 'sistema'
        ? <div key={f.id} className="msg-sistema">{f.texto} · {dataHora(f.quando)}</div>
        : (
          <div key={f.id} className={`msg ${f.de === 'agente' ? 'resposta' : f.de}`}>
            <div className="msg-topo"><strong>{f.autor}{f.de === 'nota' && ' · nota interna'}</strong><span className="mini">{f.tipo === 'audio' && 'áudio · '}{f.tipo === 'imagem' && 'imagem · '}{f.modeloMsgId && 'modelo aprovado · '}{dataHora(f.quando)}</span></div>
            <p>{f.texto}</p>
          </div>
        ))}
    </div>
  )
}

interface Balao { de: 'cliente' | 'agente'; texto: string; nota?: string }
const ESPERA_MS = 1600 // junta as mensagens que chegam seguidas e responde uma vez só

export function TesteConversa({ agente, cfg, sugestoes = [] }: { agente: Agente; cfg: ConfigAgente; sugestoes?: string[] }) {
  const { banco, usuario } = useDados()
  const verCusto = useAcesso().campo('consumo.custo') >= 2 && usuario?.tipo === 'interno' // custo é assunto da LN, não do cliente
  const [baloes, setBaloes] = useState<Balao[]>([])
  const [texto, setTexto] = useState('')
  const [digitando, setDigitando] = useState(false)
  const [custo, setCusto] = useState(0)
  // Cópia só deste teste: marcar horário aqui não mexe na agenda de verdade
  const sessao = useRef<{ b: Banco; estado: EstadoConversa; fila: string[]; timer?: ReturnType<typeof setTimeout> }>({ b: banco, estado: {}, fila: [] })
  const fim = useRef<HTMLDivElement>(null)

  useEffect(() => () => clearTimeout(sessao.current.timer), [])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest' }) }, [baloes, digitando])

  function recomecar() {
    clearTimeout(sessao.current.timer)
    sessao.current = { b: banco, estado: {}, fila: [] }
    setBaloes([]); setDigitando(false); setCusto(0)
  }

  function enviar(t: string) {
    if (!t.trim()) return
    const s = sessao.current
    s.fila.push(t.trim())
    setBaloes((l) => [...l, { de: 'cliente', texto: t.trim() }])
    setTexto('')
    setDigitando(true)
    clearTimeout(s.timer)
    s.timer = setTimeout(() => {
      const juntas = s.fila.length
      const r = responder(s.b, { ...agente, status: agente.status === 'pausado' ? 'pausado' : 'teste' }, cfg, s.estado, s.fila.join('. '))
      s.fila = []
      s.estado = r.estado
      if (r.mudar) s.b = r.mudar(s.b)
      setCusto((c) => c + r.uso.custo)
      setDigitando(false)
      setBaloes((l) => [...l, ...r.textos.map((x, i) => ({ de: 'agente' as const, texto: x, nota: i === r.textos.length - 1 ? [r.porque, juntas > 1 && `juntou ${juntas} mensagens em uma resposta`].filter(Boolean).join(' · ') : undefined }))])
    }, ESPERA_MS)
  }

  return (
    <div className="teste-conversa">
      <div className="teste-tela">
        {baloes.length === 0 && <p className="mini">Escreva como se fosse o cliente. Nada daqui é gravado.</p>}
        {baloes.map((b, i) => (
          <div key={i} className={`msg ${b.de === 'agente' ? 'resposta' : 'cliente'}`}><p>{b.texto}</p>{b.nota && <span className="mini">{b.nota}</span>}</div>
        ))}
        {digitando && <div className="msg resposta digitando" aria-label="Respondendo"><span /><span /><span /></div>}
        <div ref={fim} />
      </div>
      {baloes.length === 0 && sugestoes.length > 0 && <div className="chips-escolha">{sugestoes.map((s) => <button key={s} type="button" className="chip" onClick={() => enviar(s)}>{s}</button>)}</div>}
      <form className="form-linha" onSubmit={(e) => { e.preventDefault(); enviar(texto) }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem do cliente" aria-label="Mensagem do cliente" />
        <button disabled={!texto.trim()}>Enviar</button>
        {baloes.length > 0 && <button type="button" className="secundario" onClick={recomecar}>Recomeçar</button>}
      </form>
      <p className="mini">Na maquete, um simulador lê a base do agente. No sistema real, quem escreve é o modelo de IA, com as mesmas travas.{verCusto && custo > 0 && ` Esta conversa custaria ${reaisFino(custo)}.`}</p>
    </div>
  )
}
