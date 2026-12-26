// Central de ajuda interna: qualquer colaborador da LN pede algo a outra equipe.
// Só aparecem as equipes para quem a pessoa pode mandar (Painel de Acessos → Equipes → Fila e envio).
import { useMemo, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { data } from '../lib/formato'
import { emAberto, novoChamado } from '../lib/chamados'
import { nomeEquipe } from '../lib/areas'
import { Aviso, Cabecalho, Painel, Segmentado, Vazio } from '../components/ui'
import { EMPRESA_PRINCIPAL } from '../data/base'
import { ConversaSolicitante, statusParaQuemPediu } from './Chamado'
import type { Chamado } from '../types'

export function CentralAjuda() {
  const { banco, usuario, alterar } = useDados()
  const acesso = useAcesso()
  // Primeiro as equipes que atendem todo mundo; a própria equipe por último
  const ordem = (id: string) => (usuario?.equipes.includes(id) ? 2 : banco.config.politicas.ajudaPara.includes(id) ? 0 : 1)
  const areas = [...acesso.equipesParaAjuda()].sort((a, b) => ordem(a.id) - ordem(b.id))
  const outras = banco.equipes.filter((e) => e.fila && e.fila.atende !== 'clientes' && !areas.includes(e))
  const [escolhida, setEscolhida] = useState('')
  const area = areas.find((a) => a.id === escolhida) ?? areas[0]
  const [f, setF] = useState({ titulo: '', descricao: '', categoria: '', prioridade: 'media' as Chamado['prioridade'] })
  const assuntos = area?.fila?.assuntos.length ? area.fila.assuntos : ['Outro']
  const categoria = assuntos.includes(f.categoria) ? f.categoria : assuntos[0]
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const meus = banco.chamados.filter((c) => c.origem === 'interno' && c.solicitanteId === usuario?.id).sort((a, b) => Number(b.status === 'aguardando') - Number(a.status === 'aguardando') || b.criadoEm.localeCompare(a.criadoEm))
  const sugestoes = useMemo(() => f.titulo.length < 3 ? [] : banco.artigos.filter((a) => f.titulo.toLowerCase().split(' ').filter((p) => p.length > 3).some((p) => (a.titulo + a.conteudo).toLowerCase().includes(p))).slice(0, 3), [f.titulo, banco.artigos])
  const chamado = meus.find((c) => c.id === abertoId)

  function abrir() {
    if (!usuario || !f.titulo.trim() || !area) return
    const foi = alterar((b) => ({ ...b, chamados: [novoChamado(b, { contaId: EMPRESA_PRINCIPAL, titulo: f.titulo.trim(), descricao: f.descricao.trim(), tipo: 'interno', origem: 'interno', canal: 'interno', categoria, solicitanteId: usuario.id, prioridade: f.prioridade, equipeId: area.id }), ...b.chamados] }), 'Ocorrência aberta', `${f.titulo} · para ${area.nome}`, EMPRESA_PRINCIPAL)
    if (foi) setF({ ...f, titulo: '', descricao: '' })
  }

  return (
    <>
      <Cabecalho titulo="Central de ajuda" sub="Precisa de alguma coisa de outra área? Abra uma ocorrência e ela cai no painel de quem resolve" />
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Nova ocorrência">
          {!area ? <Aviso tom="alerta">Você ainda não pode abrir ocorrência para nenhuma equipe. Quem libera é um administrador, no Painel de Acessos.</Aviso> : (
            <div className="form-coluna">
              <div className="campo">Quem pode ajudar?
                <div className="escolha-area">
                  {areas.map((a) => (
                    <button key={a.id} type="button" className={area.id === a.id ? 'ativo' : ''} aria-pressed={area.id === a.id} onClick={() => setEscolhida(a.id)}>
                      <strong>{a.nome}</strong><span>{a.fila?.ajuda}</span>
                    </button>
                  ))}
                </div>
                {outras.length > 0 && <span className="mini">A sua equipe não manda direto para {outras.map((e) => e.nome).join(', ')}. Um administrador libera no Painel de Acessos.</span>}
              </div>
              <label className="campo">O que você precisa?<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: preciso de acesso ao Financeiro" /></label>
              {sugestoes.length > 0 && (
                <div className="sugestoes">
                  <span className="mini">Talvez isto resolva:</span>
                  {sugestoes.map((a) => <details key={a.id}><summary>{a.titulo}</summary><div className="texto-artigo">{a.conteudo.split(/\\n|\n/).map((l, i) => <p key={i}>{l}</p>)}</div></details>)}
                </div>
              )}
              <label className="campo">Detalhes<textarea rows={3} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
              <label className="campo">Assunto<select value={categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{assuntos.map((c) => <option key={c}>{c}</option>)}</select></label>
              <div className="campo">Urgência<Segmentado rotulo="Urgência" opcoes={[{ valor: 'baixa', nome: 'Pode esperar' }, { valor: 'media', nome: 'Normal' }, { valor: 'alta', nome: 'Estou parado' }]} valor={f.prioridade} onChange={(v) => setF({ ...f, prioridade: v })} /></div>
              <button onClick={abrir} disabled={!f.titulo.trim()}>Enviar para {area.nome}</button>
            </div>
          )}
        </Painel>
        <div>
          <Painel titulo={`Minhas ocorrências (${meus.length})`}>
            {meus.length === 0 ? <Vazio>Você ainda não pediu nada.</Vazio> : (
              <div className="lista-acoes">
                {meus.map((c) => (
                  <button key={c.id} className="linha-acao" onClick={() => setAbertoId(c.id)}>
                    <span className={`marca-tom ${c.status === 'aguardando' ? 'ambar' : emAberto(c) ? 'azul' : 'verde'}`} aria-hidden="true" />
                    <span className="linha-principal"><strong>{c.titulo}</strong><span className="mini">{c.numero} · {nomeEquipe(banco, c.equipeId)} · {data(c.criadoEm)} · {statusParaQuemPediu(c)}{c.responsavelId ? ` · com ${banco.membros.find((m) => m.id === c.responsavelId)?.nome}` : ''}</span></span>
                    <span className="seta">›</span>
                  </button>
                ))}
              </div>
            )}
          </Painel>
          <Painel titulo="Talvez já tenha resposta">
            <p className="mini">Os artigos mais abertos da base de conhecimento.</p>
            <div className="perguntas">
              {[...banco.artigos].sort((a, b) => b.usos - a.usos).slice(0, 5).map((a) => <details key={a.id}><summary>{a.titulo}<span className="mini">{a.categoria}</span></summary><div className="texto-artigo">{a.conteudo.split(/\\n|\n/).map((l, i) => <p key={i}>{l}</p>)}</div></details>)}
            </div>
          </Painel>
        </div>
      </div>
      {chamado && <ConversaSolicitante chamado={chamado} fechar={() => setAbertoId(null)} />}
    </>
  )
}
