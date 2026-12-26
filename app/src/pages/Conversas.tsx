// Conversas ao vivo: a mesma tela serve para a LN e para a empresa do cliente.
// Quem assume responde; quem devolve deixa o agente continuar. Fora das 24 horas, só mensagem aprovada pela Meta.
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { mascarar } from '../lib/acessos'
import { dataHora } from '../lib/formato'
import { Aviso, Busca, Cabecalho, Gaveta, Segmentado, Sensivel, Tag } from '../components/ui'
import { Baloes } from '../components/conversa'
import { responder, type EstadoConversa } from '../lib/motor'
import { usePedido } from '../lib/pedido'
import { esperaMin, falasDe, janela, mudarConversa, nomeConta, NOME_MOTIVO, novaFala, porqueNaoEnvia, preencherModelo, tempoCurto, versaoNoAr } from '../lib/operacao'
import { UAI } from '../data/edicao'
import type { AcessoCampo } from '../lib/acessos'
import type { Banco, Conversa, SituacaoConversa } from '../types'

const SITUACAO: Record<SituacaoConversa, string> = { esperando: 'Esperando', pessoa: 'Com uma pessoa', agente: 'Com o agente', encerrada: 'Encerrada' }
const COR = { esperando: 'ambar', pessoa: 'azul', agente: 'roxo', encerrada: 'cinza' } as const

export function ConversasLN({ abrirId }: { abrirId?: string }) {
  const { banco, usuario } = useDados()
  const acesso = useAcesso()
  // O que alguém da equipe conversa com um agente da casa só aparece para os outros quando o agente chama uma pessoa
  const lista = acesso.filtrar('conversas', banco.conversas).filter((c) => !c.quemId || c.quemId === usuario?.id || c.situacao === 'esperando' || c.situacao === 'pessoa')
  return (
    <>
      <Cabecalho titulo="Conversas dos agentes" sub={UAI ? 'O que os assinantes escreveram para os agentes' : 'O que as pessoas escreveram para os agentes de cada cliente'} />
      <Aviso tom="alerta">{UAI ? 'Conversas dos assinantes (LGPD). Abra só para resolver um problema. O texto das mensagens fica guardado no aplicativo.' : 'Conversas dos clientes dos nossos clientes (LGPD). Abra só para resolver um problema. Quem costuma responder é a empresa do cliente, pelo portal.'}</Aviso>
      <ListaConversas banco={banco} lista={lista} abrirId={abrirId} comCliente={!UAI} podeAtender={acesso.pode('conversas', 'editar')} telefone={acesso.campo('dadosclientes.telefone')} />
    </>
  )
}

export function ListaConversas({ banco, lista, abrirId, comCliente, podeAtender, telefone }: { banco: Banco; lista: Conversa[]; abrirId?: string; comCliente?: boolean; podeAtender: boolean; telefone: AcessoCampo }) {
  const [situacao, setSituacao] = useState<'todas' | SituacaoConversa>(lista.some((c) => c.situacao === 'esperando') && !abrirId ? 'esperando' : 'todas')
  const [conta, setConta] = useState('')
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const contas = [...new Set(lista.map((c) => c.contaId))]
  const visiveis = lista
    .filter((c) => (situacao === 'todas' || c.situacao === situacao) && (!conta || c.contaId === conta) && (c.pessoa + (banco.agentes.find((a) => a.id === c.agenteId)?.nome ?? '')).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => (a.situacao === 'esperando' && b.situacao === 'esperando' ? a.ultimaEm.localeCompare(b.ultimaEm) : b.ultimaEm.localeCompare(a.ultimaEm)))
  const conversa = lista.find((c) => c.id === aberta)
  const n = (s: SituacaoConversa) => lista.filter((c) => c.situacao === s).length
  return (
    <>
      <div className="barra-filtros">
        <Segmentado rotulo="Situação" opcoes={[...(['esperando', 'pessoa', 'agente', 'encerrada'] as const).map((s) => ({ valor: s, nome: `${SITUACAO[s]} (${n(s)})` })), { valor: 'todas' as const, nome: 'Todas' }]} valor={situacao} onChange={setSituacao} />
        {comCliente && <select value={conta} onChange={(e) => setConta(e.target.value)} aria-label="Cliente"><option value="">Todos os clientes</option>{contas.map((c) => <option key={c} value={c}>{nomeConta(banco, c)}</option>)}</select>}
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar pessoa ou agente" />
      </div>
      <div className="lista-linhas">
        {visiveis.map((c) => {
          // Quem espera: mostra o que a pessoa pediu, não a última frase do agente
          const falas = falasDe(banco, c.id).filter((f) => (c.situacao === 'esperando' ? f.de === 'cliente' : f.de !== 'sistema' && f.de !== 'nota'))
          const espera = esperaMin(c)
          return (
            <button key={c.id} className="linha-item" onClick={() => setAberta(c.id)}>
              <span className={`marca-tom ${c.situacao === 'esperando' ? (espera > 30 ? 'vermelho' : 'ambar') : c.situacao === 'pessoa' ? 'azul' : ''}`} />
              <span className="linha-principal"><strong>{c.pessoa} {c.motivo && c.situacao !== 'encerrada' && <Tag cor="ambar">{NOME_MOTIVO[c.motivo]}</Tag>}</strong><span className="mini corta">{falas[falas.length - 1]?.texto}</span><span className="mini so-celular">{[comCliente && nomeConta(banco, c.contaId), banco.agentes.find((a) => a.id === c.agenteId)?.nome, SITUACAO[c.situacao], c.situacao === 'esperando' ? `há ${tempoCurto(espera)}` : dataHora(c.ultimaEm)].filter(Boolean).join(' · ')}</span></span>
              <span className="mini ultimo">{comCliente && <>{nomeConta(banco, c.contaId)}<br /></>}{banco.agentes.find((a) => a.id === c.agenteId)?.nome}</span>
              <span className="ultimo"><Tag cor={COR[c.situacao]}>{SITUACAO[c.situacao]}</Tag><span className="mini bloco">{c.situacao === 'esperando' ? `há ${tempoCurto(espera)}` : dataHora(c.ultimaEm)}</span></span>
            </button>
          )
        })}
        {visiveis.length === 0 && <div className="vazio-grande">{situacao === 'esperando' ? 'Ninguém esperando. Tudo com o agente.' : 'Nenhuma conversa aqui.'}</div>}
      </div>
      {conversa && <JanelaConversa key={conversa.id} c={conversa} podeAtender={podeAtender} telefone={telefone} comCliente={comCliente} fechar={() => setAberta(null)} />}
    </>
  )
}

const estados = new Map<string, EstadoConversa>() // em que ponto da marcação cada conversa simulada parou

function JanelaConversa({ c, podeAtender, telefone, comCliente, fechar }: { c: Conversa; podeAtender: boolean; telefone: AcessoCampo; comCliente?: boolean; fechar: () => void }) {
  const { banco, visivel, usuario, alterar, operar, espiando, modo } = useDados()
  const { fazer, ocupado, erro } = usePedido()
  const real = modo === 'real', ia = real && !!banco.config.agentes.iaLigada
  const [texto, setTexto] = useState('')
  const [avisos, setAvisos] = useState<string[]>([])
  const [querNota, setNota] = useState(false)
  const [modeloId, setModeloId] = useState('')
  const [comoCliente, setComoCliente] = useState('')
  const [juntando, setJuntando] = useState(false)
  const agente = banco.agentes.find((a) => a.id === c.agenteId)
  const empresa = nomeConta(banco, c.contaId)
  // A conversa acontece em outro sistema: o que alguém escreve aqui não chega à pessoa, então só dá para acompanhar e anotar
  const deFora = real && !!agente?.externo, nota = querNota || deFora
  const jan = janela(c)
  const minha = c.situacao === 'pessoa' && c.assumidaPor === usuario?.id
  const modelos = banco.modelosmsg.filter((m) => m.contaId === c.contaId)
  const prontas = banco.prontas.filter((p) => p.contaId === c.contaId)
  const modelo = modelos.find((m) => m.id === modeloId)
  const soModelo = !jan.aberta || c.situacao === 'encerrada'
  const nao = nota ? null : porqueNaoEnvia(c, soModelo ? modelo : undefined)
  const pode = podeAtender && !espiando
  const quem = banco.membros.find((m) => m.id === c.assumidaPor)?.nome ?? (c.assumidaPor ? 'equipe da LN' : undefined)

  const assumir = () => alterar((b) => mudarConversa(b, c.id, { situacao: 'pessoa', assumidaPor: usuario!.id }, [novaFala(c, 'sistema', 'Sistema', `${usuario!.nome} assumiu a conversa`)]), 'Assumiu a conversa', `${c.pessoa}: ${empresa}`, c.contaId)
  const soltar = (situacao: 'agente' | 'encerrada') => { if (alterar((b) => mudarConversa(b, c.id, { situacao, assumidaPor: undefined }, [novaFala(c, 'sistema', 'Sistema', situacao === 'agente' ? `${usuario!.nome} devolveu para o agente` : `${usuario!.nome} encerrou a conversa`)]), situacao === 'agente' ? 'Devolveu a conversa ao agente' : 'Encerrou a conversa', `${c.pessoa}: ${empresa}`, c.contaId) && situacao === 'encerrada') fechar() }
  function enviar() {
    const t = nota || !soModelo ? texto.trim() : modelo ? preencherModelo(modelo, c, empresa) : ''
    if (!t) return
    const fala = novaFala(c, nota ? 'nota' : 'pessoa', usuario!.nome, t, !nota && soModelo ? { modeloMsgId: modelo!.id } : {})
    const foi = alterar((b) => mudarConversa(b, c.id, !nota && c.situacao === 'encerrada' ? { situacao: 'pessoa', assumidaPor: usuario!.id } : {}, [fala]), nota ? 'Nota na conversa' : 'Respondeu a conversa', `${c.pessoa}: ${empresa}`, c.contaId)
    if (foi) { setTexto(''); setModeloId('') }
  }
  const guardar = () => { const t = texto.trim(); if (t) alterar((b) => ({ ...b, prontas: [...b.prontas, { id: novoId('rp'), contaId: c.contaId, titulo: t.slice(0, 28), texto: t }] }), 'Resposta pronta guardada', t.slice(0, 60), c.contaId) }

  async function sugerir() {
    const r = await fazer<{ texto: string; avisos: string[] }>(`/api/conversas/${c.id}/sugerir`)
    if (r) { setTexto(r.texto); setAvisos(r.avisos) }
  }

  // Faz o papel da pessoa do outro lado, para ver o agente trabalhar. Com a IA ligada, quem responde é ela
  async function simular() {
    const t = comoCliente.trim()
    if (!t || !agente) return
    setJuntando(true)
    if (real) { if (await fazer(`/api/conversas/${c.id}/como-cliente`, { texto: t })) setComoCliente(''); return setJuntando(false) }
    setComoCliente('')
    setTimeout(() => {
      setJuntando(false)
      const cfg = versaoNoAr(banco, agente)
      const fala = novaFala(c, 'cliente', c.pessoa, t)
      const situacao = c.situacao === 'encerrada' ? 'agente' : c.situacao
      const r = situacao === 'agente' && cfg ? responder(banco, agente, cfg, estados.get(c.id) ?? { avisou: falasDe(banco, c.id).some((f) => f.de === 'agente') }, t, { conversaId: c.id, pessoa: c.pessoa, telefone: c.telefone }) : null
      if (r) estados.set(c.id, r.estado)
      operar('simularMensagem', { id: c.id, situacao, fala, r }, 'Mensagem simulada', `${c.pessoa}: ${empresa}`, c.contaId)
    }, 900)
  }

  return (
    <Gaveta aberta titulo={c.pessoa} sub={`${comCliente ? `${empresa} · ` : ''}${agente?.nome}`} onFechar={fechar} largura={620}>
      <div className="linha-tags espaco">
        <Tag cor={COR[c.situacao]}>{SITUACAO[c.situacao]}{quem && c.situacao === 'pessoa' ? `: ${quem}` : ''}</Tag>
        {c.motivo && <Tag cor="ambar">{NOME_MOTIVO[c.motivo]}</Tag>}
        <span className="mini"><Sensivel acesso={telefone} mascara={mascarar(c.telefone.replace(/\D/g, ''))}>{c.telefone}</Sensivel></span>
        {c.nota && <span className="mini">deu nota {c.nota}</span>}
        {c.pediuParar && <Tag cor="vermelho">Pediu para parar</Tag>}
      </div>
      <Baloes falas={falasDe(visivel, c.id)} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      {real && c.canal === 'whatsapp' && !agente?.externo && <Aviso tom="alerta">O WhatsApp ainda não está ligado: o que for escrito aqui fica só no CRM, a pessoa não recebe.</Aviso>}
      {c.canal === 'whatsapp' && <p className="mini">{c.pediuParar ? 'Não mandamos mais nada para esta pessoa.' : jan.aberta ? `Dá para responder livremente até ${dataHora(jan.ate)}. Cada mensagem enviada é cobrada pela Meta.` : `A janela de 24 horas fechou em ${dataHora(jan.ate)}. Agora só mensagem com modelo aprovado${c.autorizou ? '' : ', e esta pessoa ainda não autorizou'}.`}</p>}

      {deFora && <Aviso>{c.situacao === 'agente' ? `Esta conversa acontece no aplicativo da ${empresa}. Daqui dá para acompanhar, mas não para responder.` : `Esta conversa acontece no aplicativo da ${empresa}. O que você escrever aqui não chega à pessoa: fale com ela por e-mail ou telefone e anote aqui o que combinou.`}</Aviso>}
      {pode && !minha && !(deFora && c.situacao === 'agente') && (
        <div className="form-linha">
          {c.situacao !== 'encerrada' && <button onClick={assumir}>{c.situacao === 'pessoa' ? `Assumir no lugar de ${quem}` : 'Assumir'}</button>}
          {c.situacao === 'agente' && <span className="mini">Assumir pausa o agente só nesta conversa.</span>}
        </div>
      )}
      {pode && (minha || (c.situacao === 'encerrada' && !deFora)) && !c.pediuParar && (
        <div className="compositor">
          {c.situacao !== 'encerrada' && !deFora && <Segmentado rotulo="Tipo" opcoes={[{ valor: 'r', nome: 'Responder' }, { valor: 'n', nome: 'Nota interna' }]} valor={nota ? 'n' : 'r'} onChange={(v) => setNota(v === 'n')} />}
          {soModelo && !nota ? (
            <>
              <select value={modeloId} aria-label="Mensagem aprovada" onChange={(e) => setModeloId(e.target.value)}><option value="">Escolher mensagem aprovada…</option>{modelos.map((m) => <option key={m.id} value={m.id} disabled={m.situacao !== 'aprovado'}>{m.nome}{m.situacao === 'em_analise' ? ' (em análise na Meta)' : m.situacao === 'reprovado' ? ' (reprovada)' : ''}</option>)}</select>
              {modelo && <p className="previa-modelo">{preencherModelo(modelo, c, empresa)}</p>}
            </>
          ) : <textarea rows={3} className={nota ? 'nota' : ''} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={nota ? 'Só a equipe vê' : 'Escreva a resposta'} aria-label={nota ? 'Nota interna' : 'Resposta'} />}
          {!nota && !soModelo && prontas.length > 0 && <div className="chips-escolha">{prontas.map((p) => <button key={p.id} type="button" className="chip" title={p.texto} onClick={() => setTexto(p.texto)}>{p.titulo}</button>)}</div>}
          <div className="form-linha">
            <button onClick={() => { enviar(); setAvisos([]) }} disabled={!!nao || (soModelo && !nota ? !modelo : !texto.trim())}>{nota ? 'Guardar nota' : 'Enviar'}</button>
            {ia && !nota && !soModelo && <button className="secundario" disabled={ocupado} onClick={() => void sugerir()}>{ocupado ? 'Pensando…' : 'Sugerir resposta'}</button>}
            {!nota && !soModelo && texto.trim().length > 10 && !prontas.some((p) => p.texto === texto.trim()) && <button className="texto" onClick={guardar}>Guardar como resposta pronta</button>}
            {nao && (modelo || !soModelo) && <span className="mini neg">{nao}</span>}
          </div>
          {avisos.length > 0 && !nota && <p className="mini neg">Confira antes de enviar: {avisos.join('; ')}.</p>}
          {minha && <div className="form-linha"><button className="secundario" onClick={() => soltar('agente')}>Devolver ao agente</button><button className="secundario" onClick={() => soltar('encerrada')}>Encerrar conversa</button></div>}
        </div>
      )}
      {pode && !c.pediuParar && !c.quemId && (!real || (usuario?.tipo === 'interno' && !deFora)) && (
        <details className="simular">
          <summary>Escrever como se fosse {c.pessoa.split(' ')[0]}, para testar o agente</summary>
          {agente?.externo && <p className="mini">Este agente roda em outro sistema, então aqui ninguém responde.</p>}
          <form className="form-linha" onSubmit={(e) => { e.preventDefault(); void simular() }}><input value={comoCliente} onChange={(e) => setComoCliente(e.target.value)} placeholder="Mensagem do cliente" aria-label="Escrever como o cliente" /><button className="secundario" disabled={!comoCliente.trim() || juntando}>{juntando ? 'Respondendo…' : 'Enviar'}</button></form>
        </details>
      )}
    </Gaveta>
  )
}
