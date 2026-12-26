// Uma reunião por dentro: a pauta das pessoas, o que o CRM já sabe, a ata e o que virou combinado.
import { useMemo, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { usePedido } from '../lib/pedido'
import { data, dataHora, plural } from '../lib/formato'
import { ativos, daPauta, fimDe, MAXIMO_LIDER, novoItem, participa, pautaPronta, primeiroNome, PRIVADAS, quandoFala, agoraLocal } from '../lib/gestao'
import { AREAS, NOME_AREA, resumirArea } from '../lib/resumos'
import { privado } from '../lib/privado'
import { Aviso, Gaveta, Painel, Tag, Vazio } from '../components/ui'
import { LinhaCombinado, Tipo, useGestao, useLeitor } from './Gestao'
import type { AppId } from '../lib/acessos'
import type { ItemPauta, Reuniao } from '../types'

const REPETE = { semanal: 'toda semana', quinzenal: 'a cada 15 dias', mensal: 'todo mês' } as const

export function JanelaReuniao({ id, fechar }: { id: string; fechar: () => void }) {
  const { banco, usuario, alterar } = useDados()
  const g = useGestao(), r = g.reunioes.find((x) => x.id === id), eu = usuario!.id
  const [fechando, setFechando] = useState(() => !!r && r.donoId === eu && r.situacao === 'marcada' && r.quando <= agoraLocal())
  if (!r) return <Gaveta aberta titulo="Reunião" onFechar={fechar}><Vazio>Esta reunião não existe mais, ou não é sua.</Vazio></Gaveta>
  const dois = PRIVADAS.includes(r.tipo), conduzo = r.donoId === eu, cliente = banco.contas.find((c) => c.id === r.clienteId), marcada = r.situacao === 'marcada'
  const mudar = (m: Partial<Reuniao>, acao: string) => alterar((b) => ({ ...b, reunioes: b.reunioes.map((x) => (x.id === r.id ? { ...x, ...m } : x)) }), acao, dois ? 'Conversa a dois' : r.titulo)
  return (
    <Gaveta aberta titulo={r.titulo} sub={`${quandoFala(r)} às ${fimDe(r).slice(11)}${r.repete ? `, ${REPETE[r.repete]}` : ''}`} onFechar={fechar} largura={780}>
      <div className="linha-tags espaco"><Tipo t={r.tipo} />{dois ? <Tag cor="cinza">🔒 Só vocês dois veem</Tag> : <span className="mini">{[r.donoId, ...r.pessoas].map((p) => primeiroNome(banco, p)).join(', ')}{cliente && `, com ${cliente.nome}`}</span>}{r.situacao === 'feita' && <Tag cor="verde">Ata fechada em {data(r.fechadaEm ?? r.quando)}</Tag>}{r.situacao === 'cancelada' && <Tag cor="vermelho">Cancelada</Tag>}</div>
      {marcada && (
        <>
          <Pauta r={r} mudar={(pauta) => mudar({ pauta }, 'Pauta da reunião')} />
          {conduzo && <PautaDoCrm r={r} levar={(texto) => mudar({ pauta: [...r.pauta, novoItem(texto, eu)] }, 'Pauta da reunião')} />}
          {conduzo && (fechando ? <Ata r={r} pronto={() => setFechando(false)} /> : (
            <div className="form-linha espaco-topo"><button onClick={() => setFechando(true)}>Escrever a ata</button><Remarcar r={r} mudar={(quando) => mudar({ quando }, 'Reunião remarcada')} /><button className="perigo" onClick={() => confirm('Cancelar esta reunião?') && mudar({ situacao: 'cancelada' }, 'Reunião cancelada') && fechar()}>Cancelar</button></div>
          ))}
          {!conduzo && <p className="mini">Quem conduz e fecha a ata é {primeiroNome(banco, r.donoId)}.</p>}
        </>
      )}
      {r.situacao === 'feita' && <Feita r={r} />}
    </Gaveta>
  )
}

function Remarcar({ r, mudar }: { r: Reuniao; mudar: (quando: string) => void }) {
  const [v, setV] = useState<string | null>(null)
  return v === null ? <button className="secundario" onClick={() => setV(r.quando)}>Remarcar</button> : <span className="form-linha"><input type="datetime-local" step={300} value={v} aria-label="Novo dia e hora" onChange={(e) => setV(e.target.value)} /><button className="secundario" disabled={!v || v === r.quando} onClick={() => { mudar(v.slice(0, 16)); setV(null) }}>Salvar</button></span>
}

// ---------------------------------------------------------------------
// Pauta: na conversa a dois, a primeira metade é da pessoa
// ---------------------------------------------------------------------
function Pauta({ r, mudar }: { r: Reuniao; mudar: (p: ItemPauta[]) => void }) {
  const { banco, usuario } = useDados()
  const eu = usuario!.id, dois = PRIVADAS.includes(r.tipo), p = daPauta(r), [texto, setTexto] = useState('')
  const cheio = dois && r.donoId === eu && p.lider.length >= MAXIMO_LIDER
  const por = () => { mudar([...r.pauta, novoItem(texto, eu)]); setTexto('') }
  const Lista = ({ itens }: { itens: ItemPauta[] }) => (
    <ul className="lista-pauta">{itens.map((i) => <li key={i.id} className={i.visto ? 'visto' : ''}>
      <input type="checkbox" checked={!!i.visto} disabled={r.donoId !== eu && i.quem !== eu} aria-label={`Conversado: ${i.texto}`} onChange={(e) => mudar(r.pauta.map((x) => (x.id === i.id ? { ...x, visto: e.target.checked } : x)))} />
      <span>{i.texto}{!dois && <span className="mini"> {primeiroNome(banco, i.quem)}</span>}</span>
      {(i.quem === eu || r.donoId === eu) && <button className="texto" aria-label={`Tirar: ${i.texto}`} onClick={() => mudar(r.pauta.filter((x) => x.id !== i.id))}>Tirar</button>}
    </li>)}</ul>
  )
  return (
    <Painel titulo="Pauta" className="pauta">
      {dois ? (
        <div className="duas-colunas alinhar-topo">
          <div><h3 className="sem-topo">Primeiro, o que {r.donoId === eu ? primeiroNome(banco, r.pessoas[0]) : 'você'} trouxe</h3>{p.pessoa.length ? <Lista itens={p.pessoa} /> : <p className="mini">{r.donoId === eu ? 'Ainda nada. Lembre a pessoa de pôr os assuntos dela aqui antes da conversa.' : 'Ponha aqui o que você quer conversar. A primeira metade do tempo é sua.'}</p>}</div>
          <div><h3 className="sem-topo">Depois, o que {r.donoId === eu ? 'você' : primeiroNome(banco, r.donoId)} leva <span className="contagem">{p.lider.length} de {MAXIMO_LIDER}</span></h3>{p.lider.length ? <Lista itens={p.lider} /> : <p className="mini">Nada ainda.</p>}</div>
        </div>
      ) : r.pauta.length ? <Lista itens={r.pauta} /> : <Vazio>Nenhum assunto ainda.</Vazio>}
      {participa(r, eu) && (cheio ? <p className="mini">Você já leva três assuntos. Tire um para pôr outro: conversa com assunto demais vira cobrança.</p> : <form className="form-linha espaco-topo" onSubmit={(e) => { e.preventDefault(); por() }}><input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pôr um assunto na pauta" aria-label="Pôr um assunto na pauta" /><button className="secundario" disabled={!texto.trim()}>Pôr na pauta</button></form>)}
    </Painel>
  )
}

/** O que o sistema juntou sozinho, sem IA: combinados abertos, o que deu certo e o que está parado. */
function PautaDoCrm({ r, levar }: { r: Reuniao; levar: (texto: string) => void }) {
  const { banco } = useDados()
  const acesso = useAcesso(), leitor = useLeitor()
  const blocos = useMemo(() => pautaPronta(banco, r, ['diretoria', 'equipe'].includes(r.tipo) ? AREAS.filter((a) => acesso.temApp(a as AppId)).map((a) => { const x = resumirArea(banco, leitor, a); return { nome: NOME_AREA[a], frase: x.frase, atencao: x.atencao } }) : []), [banco, r, acesso, leitor])
  const cheio = PRIVADAS.includes(r.tipo) && daPauta(r).lider.length >= MAXIMO_LIDER
  if (!blocos.length) return null
  return (
    <Painel titulo="O que o CRM já sabe" className="pauta-crm">
      <p className="mini">Juntado sozinho desde a última conversa. Só você vê esta parte.</p>
      <div className="blocos-pauta">{blocos.map((b) => (
        <section key={b.titulo}>
          <h3>{b.titulo}</h3>
          {b.dica && <p className="mini">{b.dica}</p>}
          <ul>{b.fatos.map((f) => <li key={f.texto} className={f.tom ?? ''}><span>{f.ir ? <a href={`#/${f.ir}`}>{f.texto}</a> : f.texto}</span>{!cheio && !r.pauta.some((p) => p.texto === f.texto.slice(0, 200)) && !privado() && <button className="texto" onClick={() => levar(f.texto)}>Levar</button>}</li>)}</ul>
        </section>
      ))}</div>
    </Painel>
  )
}

// ---------------------------------------------------------------------
// Ata
// ---------------------------------------------------------------------
interface Linha { texto: string; donoId: string; prazo: string }
interface Organizada { fatos: string[]; decisoes: string[]; combinados: Linha[] }

function Ata({ r, pronto }: { r: Reuniao; pronto: () => void }) {
  const { banco, alterar, operar, modo, usuario } = useDados()
  const { fazer, ocupado, erro } = usePedido()
  const [anotacoes, setAnotacoes] = useState(r.anotacoes ?? '')
  const [f, setF] = useState<Organizada>({ fatos: [], decisoes: [], combinados: [] })
  const [veioDaIA, setVeio] = useState(false)
  const gente = ativos(banco), daqui = [r.donoId, ...r.pessoas], ia = modo === 'real' && !!banco.config.agentes.iaLigada
  const linhas = (l: string[]) => l.join('\n'), ler = (t: string) => t.split('\n')
  const trocar = (i: number, m: Partial<Linha>) => setF({ ...f, combinados: f.combinados.map((x, j) => (j === i ? { ...x, ...m } : x)) })
  const semDono = f.combinados.some((c) => c.texto.trim() && !c.donoId), vazio = !f.fatos.some((x) => x.trim()) && !f.decisoes.some((x) => x.trim()) && !f.combinados.some((x) => x.texto.trim())
  async function organizar() { const x = await fazer<Organizada>(`/api/reunioes/${r.id}/organizar`, { anotacoes }); if (x) { setF(x); setVeio(true) } }
  function salvar() {
    const d = { id: r.id, fatos: f.fatos.filter((x) => x.trim()), decisoes: f.decisoes.filter((x) => x.trim()), combinados: f.combinados.filter((c) => c.texto.trim()).map((c) => ({ texto: c.texto, donoId: c.donoId, prazo: c.prazo || undefined })), anotacoes: anotacoes.trim() || undefined }
    if (operar('fecharAta', d, 'Ata fechada', PRIVADAS.includes(r.tipo) ? 'Conversa a dois' : `${r.titulo}: ${plural(d.decisoes.length, 'decisão', 'decisões')}, ${plural(d.combinados.length, 'combinado', 'combinados')}`)) pronto()
  }
  return (
    <Painel titulo="Ata" className="ata" acoes={<button className="texto" onClick={pronto}>Fechar</button>}>
      <label className="campo">As suas anotações, do jeito que saírem<textarea rows={6} value={anotacoes} onChange={(e) => setAnotacoes(e.target.value)} placeholder={'Leo vai subir a base até sexta\nficou decidido testar com dois clientes antes\no custo caiu depois da triagem'} /><span className="mini">Só você lê esta parte, mesmo depois de fechar. Não escreva dado de saúde nem da vida pessoal de ninguém.</span></label>
      <div className="form-linha espaco">
        <button className="secundario" disabled={!anotacoes.trim() || anotacoes === (r.anotacoes ?? '')} onClick={() => alterar((b) => ({ ...b, reunioes: b.reunioes.map((x) => (x.id === r.id ? { ...x, anotacoes } : x)) }), 'Anotações guardadas', 'Rascunho de quem conduz')}>Guardar rascunho</button>
        {ia ? <button className="com-ia" disabled={ocupado || anotacoes.trim().length < 20} onClick={() => void organizar()}>{ocupado ? 'Organizando…' : 'Organizar com a IA'}</button> : <span className="mini">Com a IA ligada, um botão aqui separa as anotações nas três listas abaixo.</span>}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {veioDaIA && <Aviso>A IA só arrumou o que você escreveu. Confira os nomes e os prazos antes de fechar: o que está aqui vira combinado.</Aviso>}
      <div className="duas-colunas alinhar-topo">
        <label className="campo">Fatos, um por linha<textarea rows={4} value={linhas(f.fatos)} onChange={(e) => setF({ ...f, fatos: ler(e.target.value) })} placeholder="O que foi dito ou mostrado, sem opinião" /></label>
        <label className="campo">Decisões, uma por linha<textarea rows={4} value={linhas(f.decisoes)} onChange={(e) => setF({ ...f, decisoes: ler(e.target.value) })} placeholder="O que ficou decidido" /></label>
      </div>
      <h3>Combinados</h3>
      <div className="linhas-ata">{f.combinados.map((c, i) => (
        <div key={i} className="form-linha">
          <input value={c.texto} aria-label="O que vai ser feito" placeholder="O que vai ser feito" onChange={(e) => trocar(i, { texto: e.target.value })} />
          <select value={c.donoId} aria-label="Quem faz" className={c.donoId ? '' : 'falta'} onChange={(e) => trocar(i, { donoId: e.target.value })}><option value="">Quem faz?</option>{[...gente].sort((a, b) => Number(daqui.includes(b.id)) - Number(daqui.includes(a.id))).map((m) => <option key={m.id} value={m.id}>{m.id === usuario!.id ? `${m.nome} (eu)` : m.nome}</option>)}</select>
          <input type="date" className="curto" aria-label="Até quando" value={c.prazo} onChange={(e) => trocar(i, { prazo: e.target.value })} />
          <button className="texto" onClick={() => setF({ ...f, combinados: f.combinados.filter((_, j) => j !== i) })}>Tirar</button>
        </div>
      ))}</div>
      <button className="secundario" onClick={() => setF({ ...f, combinados: [...f.combinados, { texto: '', donoId: r.pessoas.length === 1 ? r.pessoas[0] : '', prazo: '' }] })}>+ Combinado</button>
      <div className="barra-salvar"><button disabled={vazio || semDono} onClick={salvar}>Fechar a ata</button><span className="mini">{semDono ? 'Todo combinado precisa de um dono.' : vazio ? 'Escreva pelo menos um fato, uma decisão ou um combinado.' : `${r.pessoas.length ? 'Quem participou vê fatos, decisões e combinados.' : ''}${r.repete ? ' A próxima já fica marcada, com o que não deu tempo de conversar.' : ''}`}</span></div>
    </Painel>
  )
}

function Feita({ r }: { r: Reuniao }) {
  const g = useGestao(), { usuario } = useDados(), c = g.combinados.filter((x) => x.reuniaoId === r.id && x.situacao !== 'cancelado')
  return (
    <>
      <Painel titulo="Combinados">{c.length ? <ul className="lista-combinados">{c.map((x) => <LinhaCombinado key={x.id} c={x} />)}</ul> : <Vazio>Nada ficou combinado.</Vazio>}</Painel>
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Decisões">{r.decisoes.length ? <ul className="simples marcada">{r.decisoes.map((x) => <li key={x}>{x}</li>)}</ul> : <Vazio>Nenhuma.</Vazio>}</Painel>
        <Painel titulo="Fatos">{r.fatos.length ? <ul className="simples marcada">{r.fatos.map((x) => <li key={x}>{x}</li>)}</ul> : <Vazio>Nenhum.</Vazio>}</Painel>
      </div>
      {r.anotacoes && r.donoId === usuario!.id && <Painel titulo="🔒 Suas anotações"><p className="texto-livre">{r.anotacoes}</p><p className="mini">Só você vê. Fechada em {dataHora(r.fechadaEm ?? '')}.</p></Painel>}
    </>
  )
}
