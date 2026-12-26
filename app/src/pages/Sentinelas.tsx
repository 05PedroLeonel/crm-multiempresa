// Sentinelas: as rondas automáticas de cada área. Mostra o que cada uma viu, quando a IA foi chamada e quanto isso custou.
import { useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { usePedido } from '../lib/pedido'
import { dataHora, plural, reaisFino } from '../lib/formato'
import { ajuste, SENTINELAS, ultimaRonda, type InfoSentinela } from '../lib/sentinelas'
import { Aviso, Cabecalho, Gaveta, Indicador, Vazio } from '../components/ui'
import { Origem } from './Gestao'
import { EMPRESA_PRINCIPAL } from '../data/base'

const cada = (m: number) => (m < 60 ? `a cada ${m} minutos` : `a cada ${m / 60} ${m === 60 ? 'hora' : 'horas'}`)
const ha = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60_000)); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${plural(Math.floor(m / 1440), 'dia', 'dias')}` }

export function Sentinelas() {
  const { banco, alterar, operar, modo } = useDados()
  const acesso = useAcesso(), { fazer, ocupado, erro } = usePedido()
  const [aberta, setAberta] = useState<InfoSentinela | null>(null), [rodando, setRodando] = useState('')
  const pode = acesso.pode('sentinelas', 'editar'), ontem = Date.now() - 86_400_000, dia = banco.rondas.filter((r) => +new Date(r.quando) >= ontem), caladas = dia.filter((r) => r.custo === 0).length, custo = dia.reduce((s, r) => s + r.custo, 0)
  const ligadas = SENTINELAS.filter((s) => ajuste(banco, s.id).ligada).length
  const mudar = (s: InfoSentinela, m: Partial<ReturnType<typeof ajuste>>) => alterar((b) => ({ ...b, config: { ...b.config, agentes: { ...b.config.agentes, sentinelas: { ...b.config.agentes.sentinelas, [s.id]: { ...ajuste(b, s.id), ...m } } } } }), 'Sentinela alterada', `${s.nome}: ${'ligada' in m ? (m.ligada ? 'ligada' : 'desligada') : m.ia ? 'chama a IA' : 'não chama a IA'}`, EMPRESA_PRINCIPAL)
  async function rodar(s: InfoSentinela) {
    if (modo === 'exemplo') return void operar('rondaExemplo', { id: s.id }, 'Rodou uma sentinela', s.nome)
    setRodando(s.id); await fazer(`/api/sentinelas/${s.id}/rodar`); setRodando('')
  }
  return (
    <>
      <Cabecalho titulo="Sentinelas" sub="Rondas que olham a empresa sozinhas. A conta é do sistema e não gasta nada: a IA só é chamada quando aparece coisa nova." />
      <div className="grade-indicadores">
        <Indicador rotulo="Sentinelas ligadas" valor={`${ligadas} de ${SENTINELAS.length}`} tom={ligadas === SENTINELAS.length ? 'bom' : undefined} />
        <Indicador rotulo="Rondas em 24 horas" valor={String(dia.length)} detalhe={dia.length ? `${caladas} sem gastar nada` : undefined} />
        <Indicador rotulo="Vezes que chamaram a IA" valor={String(dia.length - caladas)} detalhe="em 24 horas" />
        <Indicador rotulo="Gasto em 24 horas" valor={reaisFino(custo)} />
      </div>
      {erro && <Aviso tom="alerta">{erro}</Aviso>}
      <div className="grade-sentinelas">{SENTINELAS.map((s) => { const r = ultimaRonda(banco, s.id), a = ajuste(banco, s.id), graves = r?.pontos.filter((p) => p.tom === 'vermelho').length ?? 0; return (
        <article key={s.id} className={`cartao-sentinela ${!a.ligada ? 'parada' : graves ? 'grave' : r?.pontos.length ? 'alerta' : 'calma'}`}>
          <header><strong>{s.nome}</strong><input type="checkbox" className="chave" checked={a.ligada} disabled={!pode} aria-label={`Ligar a sentinela ${s.nome}`} onChange={(e) => mudar(s, { ligada: e.target.checked })} /></header>
          <p className="mini">Olha {s.olha}. Passa {cada(s.minutos)}.</p>
          {!r ? <Vazio>Ainda não passou.</Vazio> : r.pontos.length === 0 ? <p className="calma-texto">Nada pedindo atenção.</p> : <ul>{r.pontos.slice(0, 3).map((p) => <li key={p.chave} className={p.tom}><a href={`#/${p.ir}`}>{p.texto}</a>{r.novos.includes(p.chave) && <span className="novo">novo</span>}</li>)}</ul>}
          {r?.resumo && <p className="aviso-ia"><Origem de="agente" /> {r.resumo}</p>}
          <footer><span className="mini">{r ? `Passou ${ha(r.quando)}` : ''}</span><button className="texto" onClick={() => setAberta(s)}>Rondas</button>{pode && a.ligada && <button className="secundario pequeno" disabled={ocupado} onClick={() => void rodar(s)}>{rodando === s.id ? 'Olhando…' : 'Passar agora'}</button>}</footer>
        </article>
      ) })}</div>
      {aberta && (
        <Gaveta aberta titulo={`Sentinela: ${aberta.nome}`} sub={`Olha ${aberta.olha}`} onFechar={() => setAberta(null)} largura={600}>
          <label className="check espaco"><input type="checkbox" checked={ajuste(banco, aberta.id).ia} disabled={!pode} onChange={(e) => mudar(aberta, { ia: e.target.checked })} /><span>Chamar a IA para escrever o aviso quando aparecer coisa nova. Desligado, o aviso mostra só a conta do sistema.</span></label>
          <ol className="linha-tempo">{banco.rondas.filter((r) => r.sentinela === aberta.id).slice(0, 20).map((r) => <li key={r.id}><span className={`linha-tempo-ponto ${r.novos.length ? '' : 'ok'}`} /><span className="linha-principal"><strong>{r.novos.length ? plural(r.novos.length, 'ponto novo', 'pontos novos') : 'Nada novo'}</strong><span className="mini">{dataHora(r.quando)}, {plural(r.pontos.length, 'ponto aberto', 'pontos abertos')}{r.custo > 0 ? `, chamou a IA (${reaisFino(r.custo)})` : ', sem gastar'}</span>{r.resumo && <span>{r.resumo}</span>}{r.passos && <ul className="simples marcada">{r.passos.map((p) => <li key={p}>{p}</li>)}</ul>}{!r.resumo && r.novos.length > 0 && <span className="mini">{r.pontos.filter((p) => r.novos.includes(p.chave)).map((p) => p.texto).join('. ')}</span>}</span></li>)}</ol>
        </Gaveta>
      )}
    </>
  )
}
