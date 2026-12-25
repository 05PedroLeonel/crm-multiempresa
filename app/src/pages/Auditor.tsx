// Auditor: dá nota às conversas encerradas e sugere o que falta na base. Uma pessoa aprova.
import { useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { data } from '../lib/formato'
import { Aviso, Cabecalho, Gaveta, Indicador, Segmentado, Tag } from '../components/ui'
import { Baloes } from '../components/conversa'
import { aprovarSugestao, auditar, EFEITOS_SUGESTAO, falasDe, nomeConta } from '../lib/operacao'
import type { Avaliacao } from '../types'

export function Auditor({ abrirId }: { abrirId?: string } = {}) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const lista = acesso.filtrar('avaliacoes', banco.avaliacoes)
  const [visao, setVisao] = useState<'revisar' | 'todas'>('revisar')
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const pode = acesso.pode('avaliacoes', 'editar')
  const faltam = banco.conversas.filter((c) => c.situacao === 'encerrada' && !banco.avaliacoes.some((a) => a.conversaId === c.id))
  const revisar = lista.filter((a) => a.situacao === 'nova' && (a.sugestao || a.nota <= 3))
  const visiveis = (visao === 'revisar' ? revisar : lista).slice().sort((x, y) => x.nota - y.nota)
  const media = lista.length ? lista.reduce((s, a) => s + a.nota, 0) / lista.length : 0
  const av = lista.find((a) => a.id === aberta)
  const passar = () => alterar((b) => ({ ...b, avaliacoes: [...faltam.map((c) => auditar(b, c)), ...b.avaliacoes] }), 'Auditor passou nas conversas', `${faltam.length} conversas`, undefined, 'dados', ['avaliacoes'])
  return (
    <>
      <Cabecalho titulo="Auditor de conversas" sub="Lê as conversas encerradas, dá nota e sugere o que falta. Nada muda sem alguém aprovar." acoes={<><Segmentado rotulo="Visão" opcoes={[{ valor: 'revisar', nome: `Para revisar (${revisar.length})` }, { valor: 'todas', nome: 'Todas' }]} valor={visao} onChange={setVisao} />{pode && <button disabled={!faltam.length} onClick={passar}>{faltam.length ? `Avaliar ${faltam.length} ${faltam.length === 1 ? 'conversa nova' : 'conversas novas'}` : 'Tudo avaliado'}</button>}</>} />
      <div className="grade-indicadores">
        <Indicador rotulo="Nota média" valor={lista.length ? media.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—'} detalhe={`${lista.length} conversas avaliadas`} />
        <Indicador rotulo="Resolvidas sem problema" valor={String(lista.filter((a) => a.nota === 5).length)} tom="bom" />
        <Indicador rotulo="Faltou na base" valor={String(lista.filter((a) => a.sugestao).length)} detalhe="viram sugestão de assunto" />
        <Indicador rotulo="Sugestões aprovadas" valor={String(lista.filter((a) => a.situacao === 'aprovada').length)} />
      </div>
      <div className="lista-linhas">
        {visiveis.map((a) => (
          <button key={a.id} className="linha-item" onClick={() => setAberta(a.id)}>
            <span className={`nota-auditor ${a.nota >= 4 ? 'boa' : a.nota === 3 ? 'media' : 'ruim'}`}>{a.nota}</span>
            <span className="linha-principal"><strong>{a.sugestao ? `Falta na base: ${a.sugestao.titulo}` : a.achados[0]}</strong><span className="mini">{a.achados.join('. ')}</span></span>
            <span className="mini ultimo">{banco.agentes.find((x) => x.id === a.agenteId)?.nome}<br />{nomeConta(banco, a.contaId)}</span>
            <Tag cor={a.situacao === 'aprovada' ? 'verde' : a.situacao === 'descartada' ? 'cinza' : 'ambar'}>{a.situacao === 'aprovada' ? 'Aprovada' : a.situacao === 'descartada' ? 'Descartada' : 'Para revisar'}</Tag>
          </button>
        ))}
        {visiveis.length === 0 && <div className="vazio-grande">Nada para revisar.</div>}
      </div>
      {av && <Detalhe key={av.id} av={av} pode={pode} fechar={() => setAberta(null)} />}
    </>
  )
}

function Detalhe({ av, pode, fechar }: { av: Avaliacao; pode: boolean; fechar: () => void }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const [texto, setTexto] = useState(av.sugestao?.texto ?? '')
  const agente = banco.agentes.find((a) => a.id === av.agenteId)
  const conversa = banco.conversas.find((c) => c.id === av.conversaId)
  const vazia = !texto.trim() || texto.startsWith('Escreva aqui')
  const decidir = (situacao: 'aprovada' | 'descartada') => {
    const foi = alterar((b) => (situacao === 'aprovada' ? aprovarSugestao(b, av, texto.trim(), usuario!.nome, usuario!.id) : { ...b, avaliacoes: b.avaliacoes.map((x) => (x.id === av.id ? { ...x, situacao, revisadaPor: usuario!.nome } : x)) }), situacao === 'aprovada' ? 'Sugestão do auditor aprovada' : 'Avaliação do auditor revisada', `${agente?.nome}: ${av.sugestao?.titulo ?? av.achados[0]}`, av.contaId, 'dados', EFEITOS_SUGESTAO)
    if (foi) fechar()
  }
  return (
    <Gaveta aberta titulo={`Nota ${av.nota}`} sub={`${agente?.nome}, ${nomeConta(banco, av.contaId)} · ${data(av.criadaEm)}`} onFechar={fechar} largura={600}>
      <ul className="simples espaco">{av.achados.map((a) => <li key={a}>• {a}</li>)}</ul>
      {av.situacao !== 'nova' && <Aviso tom={av.situacao === 'aprovada' ? 'ok' : 'info'}>{av.situacao === 'aprovada' ? 'Aprovada' : 'Descartada'} por {av.revisadaPor}.</Aviso>}
      {av.sugestao && (
        <div className="form-coluna espaco">
          <label className="campo">Assunto novo na base: {av.sugestao.titulo}<textarea rows={3} disabled={!pode || av.situacao !== 'nova'} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
          {pode && av.situacao === 'nova' && <p className="mini">{agente?.externo ? 'Este agente roda em outro sistema. Aprovar abre uma ocorrência para o Técnico de IA levar a resposta até lá.' : 'Confira a resposta com o cliente. Aprovar leva o texto para o rascunho do agente e cria um teste com a mesma pergunta. Só vai ao ar quando alguém publicar.'}</p>}
        </div>
      )}
      {pode && av.situacao === 'nova' && (
        <div className="form-linha espaco">
          {av.sugestao && <button disabled={vazia} onClick={() => decidir('aprovada')}>{agente?.externo ? 'Aprovar e abrir ocorrência' : 'Aprovar e levar para o rascunho'}</button>}
          <button className="secundario" onClick={() => decidir('descartada')}>{av.sugestao ? 'Descartar' : 'Já revisei'}</button>
          {agente && !agente.externo && acesso.temApp('ia') && <a className="link" href={`#/ia/agentes/${agente.id}`}>Abrir o agente</a>}
        </div>
      )}
      {conversa && acesso.pode('conversas', 'ler', conversa) ? <><h3>A conversa</h3><Baloes falas={falasDe(banco, conversa.id)} /></> : <p className="mini">O texto da conversa é restrito para o seu acesso.</p>}
    </Gaveta>
  )
}
