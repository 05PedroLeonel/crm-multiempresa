// Gestão: pessoas (conversas, plano e quem cobre quem), iniciativas com prazo para provar valor e a saúde da semana.
import { useState } from 'react'
import { novoId, useAcesso, useDados } from '../lib/store'
import { dia, diasAte } from '../lib/datas'
import { data, plural } from '../lib/formato'
import { agoraLocal, ativos, cadencia, lideradosDe, lideresDe, participa, primeiroNome, quandoFala, trabalhoDe, vePlano } from '../lib/gestao'
import { nivelQ } from '../lib/regras'
import { Avatar, Cabecalho, Gaveta, Indicador, Painel, Segmentado, Tag, Vazio } from '../components/ui'
import { LinhaCombinado, MarcarReuniao, Tipo, useGestao } from './Gestao'
import { JanelaReuniao } from './GestaoReuniao'
import type { Cobertura, Iniciativa, Membro, PlanoPessoa, TipoReuniao } from '../types'

const EMPRESA = 'ln'

export function PessoasGestao() {
  const { banco, usuario } = useDados()
  const g = useGestao(), eu = usuario!.id
  const [aba, setAba] = useState<'equipe' | 'meu' | 'cobertura'>(g.saude.pessoas.length ? 'equipe' : 'meu')
  const [aberta, setAberta] = useState<string | null>(null)
  const [marcar, setMarcar] = useState<{ tipo: TipoReuniao; pessoas: string[] } | null>(null)
  const cad = cadencia(banco), maior = Math.max(1, ...g.saude.pessoas.map((p) => p.carga)), agora = agoraLocal()
  const proxima = (id: string) => g.minhas.find((r) => r.tipo === 'um_a_um' && r.situacao === 'marcada' && r.quando >= agora && r.pessoas.includes(id))
  return (
    <>
      <Cabecalho titulo="Pessoas" sub="Conversar com cada uma, saber para onde ela quer ir e não deixar nada na mão de uma pessoa só" />
      <div className="barra-filtros"><Segmentado rotulo="O que ver" opcoes={[...(g.saude.pessoas.length ? [{ valor: 'equipe' as const, nome: 'Quem eu lidero' }] : []), { valor: 'meu' as const, nome: 'O meu plano' }, { valor: 'cobertura' as const, nome: 'Quem cobre quem' }]} valor={aba} onChange={setAba} /></div>
      {aba === 'equipe' && (
        <div className="grade-pessoas">{g.saude.pessoas.map((p) => { const px = proxima(p.m.id), tarde = p.dias1a1 === null || p.dias1a1 > cad.umAUmDias; return (
          <article key={p.m.id} className={`cartao-pessoa ${tarde && !px ? 'pede' : ''}`}>
            <header><Avatar nome={p.m.nome} /><span className="linha-principal"><strong>{p.m.nome}</strong><span className="mini">{p.m.cargo}</span></span></header>
            <dl>
              <dt>Último 1 a 1</dt><dd className={tarde ? 'neg' : ''}>{p.dias1a1 === null ? 'Ainda não houve' : p.dias1a1 === 0 ? 'Hoje' : `Há ${plural(p.dias1a1, 'dia', 'dias')}`}</dd>
              <dt>Próximo</dt><dd>{px ? quandoFala(px) : 'Sem data'}</dd>
              <dt>Na mão agora</dt><dd><span className="uso-barra fina carga"><span style={{ width: `${(p.carga / maior) * 100}%` }} /></span>{p.carga}</dd>
              <dt>Desenvolvimento</dt><dd>{p.plano ? `${p.plano.objetivo} (${p.plano.passos.filter((s) => s.feito).length} de ${p.plano.passos.length})` : 'Sem plano'}</dd>
              {p.atrasados > 0 && <><dt>Combinados</dt><dd className="neg">{plural(p.atrasados, 'atrasado', 'atrasados')}</dd></>}
            </dl>
            <footer>{!px && <button className="pequeno" onClick={() => setMarcar({ tipo: 'um_a_um', pessoas: [p.m.id] })}>Marcar 1 a 1</button>}<button className="secundario pequeno" onClick={() => setAberta(p.m.id)}>Abrir</button></footer>
          </article>
        ) })}</div>
      )}
      {aba === 'meu' && <Painel titulo="O meu plano de desenvolvimento"><Planos pessoa={usuario!} />{lideresDe(banco, eu).length > 0 && <p className="mini">Quem acompanha: {lideresDe(banco, eu).map((m) => m.nome).join(', ')}.</p>}</Painel>}
      {aba === 'cobertura' && <Coberturas />}
      {aberta && <JanelaPessoa id={aberta} fechar={() => setAberta(null)} marcar={(tipo) => { setMarcar({ tipo, pessoas: [aberta] }); setAberta(null) }} />}
      {marcar && <MarcarReuniao inicial={marcar} fechar={() => setMarcar(null)} />}
    </>
  )
}

function JanelaPessoa({ id, fechar, marcar }: { id: string; fechar: () => void; marcar: (t: TipoReuniao) => void }) {
  const { banco, usuario } = useDados()
  const g = useGestao(), m = banco.membros.find((x) => x.id === id)!, eu = usuario!.id, t = trabalhoDe(banco, id, dia(30)), [reuniao, setReuniao] = useState<string | null>(null)
  const juntos = g.minhas.filter((r) => r.situacao === 'feita' && participa(r, id) && participa(r, eu)).reverse(), abertos = g.combinados.filter((c) => c.donoId === id && c.situacao === 'aberto')
  return (
    <Gaveta aberta titulo={m.nome} sub={[m.cargo, ...m.equipes.map((e) => banco.equipes.find((x) => x.id === e)?.nome)].filter(Boolean).join(', ')} onFechar={fechar} largura={720}>
      <div className="form-linha espaco"><button onClick={() => marcar('um_a_um')}>Marcar 1 a 1</button><button className="secundario" onClick={() => marcar('carreira')}>Conversa de carreira</button></div>
      <Painel titulo="Plano de desenvolvimento"><Planos pessoa={m} /></Painel>
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Deu certo em 30 dias">{t.bons.length ? <ul className="simples marcada">{t.bons.map((f) => <li key={f.texto}>{f.texto}</li>)}</ul> : <Vazio>O CRM não tem número para mostrar. Pergunte na conversa.</Vazio>}</Painel>
        <Painel titulo="Parado com a pessoa">{t.parados.length ? <ul className="simples marcada">{t.parados.map((f) => <li key={f.texto}>{f.ir ? <a className="link" href={`#/${f.ir}`}>{f.texto}</a> : f.texto}</li>)}</ul> : <Vazio>Nada parado.</Vazio>}</Painel>
      </div>
      <Painel titulo="Combinados abertos">{abertos.length ? <ul className="lista-combinados">{abertos.map((c) => <LinhaCombinado key={c.id} c={c} curta />)}</ul> : <Vazio>Nenhum.</Vazio>}</Painel>
      <Painel titulo="Conversas de vocês">{juntos.length ? <ol className="linha-tempo">{juntos.map((r) => <li key={r.id}><span className="linha-tempo-ponto ok" /><span className="linha-principal"><strong><button className="link" onClick={() => setReuniao(r.id)}>{r.titulo}</button> <Tipo t={r.tipo} /></strong><span className="mini">{data(r.quando.slice(0, 10))}{r.decisoes[0] ? `. ${r.decisoes[0]}` : r.fatos[0] ? `. ${r.fatos[0]}` : ''}</span></span></li>)}</ol> : <Vazio>Vocês ainda não têm conversa registrada.</Vazio>}</Painel>
      {reuniao && <JanelaReuniao id={reuniao} fechar={() => setReuniao(null)} />}
    </Gaveta>
  )
}

const COR_PLANO = { andando: 'azul', concluido: 'verde', pausado: 'cinza' } as const
function Planos({ pessoa }: { pessoa: Membro }) {
  const { banco, usuario, alterar } = useDados()
  const q = useAcesso().quem!, eu = usuario!.id, planos = banco.desenvolvimento.filter((p) => p.pessoaId === pessoa.id && vePlano(q, p)), [novo, setNovo] = useState(false)
  const lider = pessoa.id === eu ? lideresDe(banco, eu)[0]?.id : eu, passo = (p: PlanoPessoa, passos: PlanoPessoa['passos'], acao: string) => alterar((b) => ({ ...b, desenvolvimento: b.desenvolvimento.map((x) => (x.id === p.id ? { ...x, passos } : x)) }), acao, 'Plano de desenvolvimento')
  return (
    <>
      {planos.length === 0 && !novo && <Vazio>{pessoa.id === eu ? 'Você ainda não tem um plano.' : 'Sem plano ainda. Bom assunto para a próxima conversa de carreira.'}</Vazio>}
      {planos.map((p) => { const feitos = p.passos.filter((s) => s.feito).length; return (
        <div key={p.id} className="plano-pessoa">
          <div className="painel-topo"><strong>{p.objetivo}</strong><Tag cor={COR_PLANO[p.situacao]}>{{ andando: 'Andando', concluido: 'Concluído', pausado: 'Pausado' }[p.situacao]}</Tag></div>
          {p.porque && <p className="mini">{p.porque}. Até {data(p.ate)}.</p>}
          <ul className="checklist">{p.passos.map((s) => <li key={s.id}><label><input type="checkbox" checked={s.feito} onChange={(e) => passo(p, p.passos.map((x) => (x.id === s.id ? { ...x, feito: e.target.checked } : x)), 'Passo do plano')} />{s.texto}</label></li>)}</ul>
          <div className="form-linha">
            <NovoPasso por={(texto) => passo(p, [...p.passos, { id: novoId('ps'), texto, feito: false }], 'Passo novo no plano')} />
            {p.situacao === 'andando' && feitos === p.passos.length && p.passos.length > 0 && <button className="secundario" onClick={() => alterar((b) => ({ ...b, desenvolvimento: b.desenvolvimento.map((x) => (x.id === p.id ? { ...x, situacao: 'concluido' as const } : x)) }), 'Plano concluído', 'Plano de desenvolvimento')}>Concluir</button>}
          </div>
        </div>
      ) })}
      {lider && (novo ? <NovoPlano pessoaId={pessoa.id} liderId={lider} fechar={() => setNovo(false)} /> : !planos.some((p) => p.situacao === 'andando') && <button className="secundario" onClick={() => setNovo(true)}>Criar plano</button>)}
    </>
  )
}
function NovoPasso({ por }: { por: (t: string) => void }) {
  const [t, setT] = useState('')
  return <form className="form-linha" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { por(t.trim()); setT('') } }}><input value={t} onChange={(e) => setT(e.target.value)} placeholder="Próximo passo pequeno" aria-label="Próximo passo" /><button className="secundario" disabled={!t.trim()}>Pôr</button></form>
}
function NovoPlano({ pessoaId, liderId, fechar }: { pessoaId: string; liderId: string; fechar: () => void }) {
  const { alterar } = useDados()
  const [f, setF] = useState({ objetivo: '', porque: '', ate: dia(-60), passos: '' })
  const salvar = () => alterar((b) => ({ ...b, desenvolvimento: [...b.desenvolvimento, { id: novoId('pd'), contaId: EMPRESA, pessoaId, liderId, objetivo: f.objetivo.trim(), porque: f.porque.trim(), ate: f.ate, situacao: 'andando', criadoEm: dia(0), passos: f.passos.split('\n').map((x) => x.trim()).filter(Boolean).map((texto) => ({ id: novoId('ps'), texto, feito: false })) }] }), 'Plano de desenvolvimento criado', 'Pessoas') && fechar()
  return (
    <div className="form-coluna novo-plano">
      <label className="campo">Objetivo<input autoFocus value={f.objetivo} onChange={(e) => setF({ ...f, objetivo: e.target.value })} placeholder="Ex.: conduzir uma reunião com cliente sozinha" /></label>
      <label className="campo">Por que isso importa para ela<input value={f.porque} onChange={(e) => setF({ ...f, porque: e.target.value })} /></label>
      <label className="campo">Passos pequenos, um por linha<textarea rows={3} value={f.passos} onChange={(e) => setF({ ...f, passos: e.target.value })} /></label>
      <label className="campo curto">Até<input type="date" min={dia(0)} value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} /></label>
      <div className="form-linha"><button disabled={!f.objetivo.trim() || !f.ate} onClick={salvar}>Criar plano</button><button className="texto" onClick={fechar}>Cancelar</button></div>
    </div>
  )
}

const COR_COB = { coberto: 'verde', treinando: 'ambar', descoberto: 'vermelho' } as const, NOME_COB = { coberto: 'Coberto', treinando: 'Aprendendo', descoberto: 'Só uma pessoa sabe' } as const
function Coberturas() {
  const { banco, usuario, alterar } = useDados()
  const q = useAcesso().quem!, eu = usuario!.id, n = nivelQ(q, 'pessoas', 'editar'), gente = ativos(banco), [novo, setNovo] = useState({ oque: '', principalId: eu, reservaId: '' })
  const pode = (c: Cobertura) => n === 3 || (c.principalId === eu && n > 0) || lideradosDe(banco, eu).some((m) => m.id === c.principalId)
  const mudar = (c: Cobertura, m: Partial<Cobertura>) => alterar((b) => ({ ...b, coberturas: b.coberturas.map((x) => (x.id === c.id ? { ...x, ...m, revistoEm: dia(0) } : x)) }), 'Cobertura alterada', c.oque)
  const ordem = { descoberto: 0, treinando: 1, coberto: 2 }
  return (
    <>
      <p className="mini">Uma linha para cada tarefa que não pode parar. Se a pessoa faltar amanhã, quem faz?</p>
      <Painel className="sem-padding rolagem">
        <table>
          <thead><tr><th>Tarefa</th><th>Quem faz</th><th>Quem cobre</th><th>Situação</th><th /></tr></thead>
          <tbody>{[...banco.coberturas].sort((a, b) => ordem[a.situacao] - ordem[b.situacao]).map((c) => (
            <tr key={c.id}>
              <td><strong>{c.oque}</strong>{c.obs && <div className="mini">{c.obs}</div>}</td><td>{primeiroNome(banco, c.principalId)}</td>
              <td>{pode(c) ? <select value={c.reservaId ?? ''} aria-label={`Quem cobre: ${c.oque}`} onChange={(e) => mudar(c, { reservaId: e.target.value || undefined, situacao: e.target.value ? 'treinando' : 'descoberto' })}><option value="">Ninguém</option>{gente.filter((m) => m.id !== c.principalId).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select> : c.reservaId ? primeiroNome(banco, c.reservaId) : 'Ninguém'}</td>
              <td><Tag cor={COR_COB[c.situacao]}>{NOME_COB[c.situacao]}</Tag></td>
              <td className="num">{pode(c) && c.situacao === 'treinando' && <button className="secundario pequeno" onClick={() => mudar(c, { situacao: 'coberto', obs: undefined })}>Já faz sozinha</button>}{pode(c) && <button className="texto" onClick={() => confirm(`Tirar “${c.oque}” da lista?`) && alterar((b) => ({ ...b, coberturas: b.coberturas.filter((x) => x.id !== c.id) }), 'Cobertura tirada da lista', c.oque)}>Tirar</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </Painel>
      {n > 0 && <form className="form-linha" onSubmit={(e) => { e.preventDefault(); if (alterar((b) => ({ ...b, coberturas: [...b.coberturas, { id: novoId('co'), contaId: EMPRESA, oque: novo.oque.trim(), principalId: novo.principalId, reservaId: novo.reservaId || undefined, situacao: novo.reservaId ? 'treinando' : 'descoberto', revistoEm: dia(0) }] }), 'Cobertura criada', novo.oque.trim())) setNovo({ ...novo, oque: '' }) }}>
        <input value={novo.oque} onChange={(e) => setNovo({ ...novo, oque: e.target.value })} placeholder="Tarefa que não pode parar" aria-label="Tarefa que não pode parar" />
        <select value={novo.principalId} aria-label="Quem faz" onChange={(e) => setNovo({ ...novo, principalId: e.target.value })}>{gente.filter((m) => n === 3 || m.id === eu || lideradosDe(banco, eu).some((x) => x.id === m.id)).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        <select value={novo.reservaId} aria-label="Quem cobre" onChange={(e) => setNovo({ ...novo, reservaId: e.target.value })}><option value="">Ninguém cobre</option>{gente.filter((m) => m.id !== novo.principalId).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        <button disabled={!novo.oque.trim()}>Pôr na lista</button>
      </form>}
    </>
  )
}

// ---------------------------------------------------------------------
// Iniciativas
// ---------------------------------------------------------------------
const COLUNAS: [Iniciativa['situacao'], string][] = [['ideia', 'Ideia'], ['validando', 'Em teste'], ['valeu', 'Valeu a pena'], ['parada', 'Paramos']]
export function Iniciativas() {
  const { banco } = useDados()
  const acesso = useAcesso(), [aberta, setAberta] = useState<string | null>(null)
  return (
    <>
      <Cabecalho titulo="Iniciativas" sub="Cada aposta tem uma medida e uma data para provar valor. Passou da data sem resultado, para e escreve o que aprendeu." acoes={acesso.pode('iniciativas', 'criar') && <button onClick={() => setAberta('nova')}>Nova iniciativa</button>} />
      <div className="quadro">{COLUNAS.map(([s, nome]) => { const l = banco.iniciativas.filter((i) => i.situacao === s); return (
        <div key={s} className="coluna"><h3>{nome}<span>{l.length}</span></h3>{l.map((i) => { const n = diasAte(i.provarAte) ?? 0, corre = i.situacao === 'validando' || i.situacao === 'ideia'; return (
          <button key={i.id} className={`ficha clicavel ${corre && n < 0 ? 'atrasado' : ''}`} onClick={() => setAberta(i.id)}>
            <strong>{i.titulo}</strong><span>{i.medida}: {i.agora ? <b>{i.agora}</b> : 'ainda sem número'}, alvo {i.alvo}</span>
            {i.aprendizado && !corre ? <span className="mini">{i.aprendizado}</span> : <span className={`mini ${n < 0 ? 'neg' : ''}`}>{n < 0 ? `Devia ter provado há ${plural(-n, 'dia', 'dias')}` : `${plural(n, 'dia', 'dias')} para provar`}</span>}
            <span className="mini">{primeiroNome(banco, i.donoId)}</span>
          </button>
        ) })}</div>
      ) })}</div>
      {aberta && <JanelaIniciativa key={aberta} i={banco.iniciativas.find((x) => x.id === aberta)} fechar={() => setAberta(null)} />}
    </>
  )
}
function JanelaIniciativa({ i, fechar }: { i?: Iniciativa; fechar: () => void }) {
  const { banco, usuario, alterar } = useDados()
  const acesso = useAcesso(), eu = usuario!.id, n = acesso.nivel('iniciativas', i ? 'editar' : 'criar'), pode = i ? n === 3 || (n > 0 && i.donoId === eu) : n > 0
  const [f, setF] = useState<Iniciativa>(i ?? { id: novoId('iv'), contaId: EMPRESA, titulo: '', porque: '', medida: '', alvo: '', donoId: eu, provarAte: dia(-30), situacao: 'validando', criadaEm: dia(0) })
  const acaba = f.situacao === 'valeu' || f.situacao === 'parada', falta = !f.titulo.trim() || !f.medida.trim() || !f.alvo.trim() || !f.provarAte || (acaba && !f.aprendizado?.trim())
  const salvar = () => alterar((b) => ({ ...b, iniciativas: i ? b.iniciativas.map((x) => (x.id === i.id ? f : x)) : [...b.iniciativas, f] }), i ? 'Iniciativa alterada' : 'Iniciativa criada', f.titulo) && fechar()
  return (
    <Gaveta aberta titulo={i ? i.titulo : 'Nova iniciativa'} onFechar={fechar} largura={560}>
      <fieldset className="form-coluna sem-borda" disabled={!pode}>
        <label className="campo">O que vamos tentar<input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
        <label className="campo">Por que achamos que vale<textarea rows={2} value={f.porque} onChange={(e) => setF({ ...f, porque: e.target.value })} /></label>
        <div className="form-linha"><label className="campo">Como vamos medir<input value={f.medida} onChange={(e) => setF({ ...f, medida: e.target.value })} placeholder="Lojas que pagam" /></label><label className="campo">Alvo<input value={f.alvo} onChange={(e) => setF({ ...f, alvo: e.target.value })} placeholder="3 até fevereiro" /></label><label className="campo">Hoje está em<input value={f.agora ?? ''} onChange={(e) => setF({ ...f, agora: e.target.value || undefined })} /></label></div>
        <div className="form-linha"><label className="campo">Provar valor até<input type="date" value={f.provarAte} onChange={(e) => setF({ ...f, provarAte: e.target.value })} /></label><label className="campo">Quem toca<select value={f.donoId} disabled={n < 3} onChange={(e) => setF({ ...f, donoId: e.target.value })}>{ativos(banco).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label></div>
        <div className="campo">Situação<Segmentado rotulo="Situação" opcoes={COLUNAS.map(([valor, nome]) => ({ valor, nome }))} valor={f.situacao} onChange={pode ? (situacao) => setF({ ...f, situacao }) : undefined} /></div>
        {(acaba || f.aprendizado) && <label className="campo">O que aprendemos<textarea rows={3} value={f.aprendizado ?? ''} onChange={(e) => setF({ ...f, aprendizado: e.target.value })} /></label>}
        {pode && <button disabled={falta} onClick={salvar}>{i ? 'Salvar' : 'Criar'}</button>}
        {pode && falta && <p className="mini">{acaba && !f.aprendizado?.trim() ? 'Escreva o que aprenderam antes de encerrar.' : 'Precisa de medida, alvo e data.'}</p>}
      </fieldset>
    </Gaveta>
  )
}

// ---------------------------------------------------------------------
// Saúde da semana
// ---------------------------------------------------------------------
export function SaudeSemana() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso(), { saude: s } = useGestao(), cad = cadencia(banco), h = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`
  return (
    <>
      <Cabecalho titulo="Saúde da semana" sub="Olha a sua liderança antes de virar problema. É conta do sistema, sem IA e sem nota para ninguém." />
      <div className="grade-indicadores">
        <Indicador rotulo="Horas em reunião nesta semana" valor={h(s.horas)} detalhe={`${h(s.horasPassada)} na semana passada`} tom={s.horas > 20 ? 'ruim' : undefined} />
        <Indicador rotulo="Combinados feitos no prazo" valor={s.cumpridos === null ? '—' : `${s.cumpridos}%`} detalhe="seus e de quem você lidera, em 30 dias" tom={s.cumpridos !== null && s.cumpridos < 60 ? 'ruim' : undefined} />
        <Indicador rotulo="Pessoas com 1 a 1 em dia" valor={s.pessoas.length ? `${s.pessoas.filter((p) => p.dias1a1 !== null && p.dias1a1 <= cad.umAUmDias).length} de ${s.pessoas.length}` : '—'} detalhe={`a cada ${cad.umAUmDias} dias`} />
        <Indicador rotulo="Reuniões sem ata" valor={String(s.semAta)} tom={s.semAta ? 'ruim' : 'bom'} />
      </div>
      <div className="duas-colunas alinhar-topo larga-esquerda">
        <Painel titulo="Para olhar esta semana">{s.alertas.length === 0 ? <div className="tudo-em-dia"><span>✓</span><span>Tudo em dia.</span></div> : <ul className="lista-dia">{s.alertas.map((a) => <li key={a.texto} className={`linha-dia ${a.tom === 'vermelho' ? 'grave' : 'alerta'}`}><span className="linha-principal"><strong>{a.texto}</strong><span className="mini">{a.detalhe}</span></span><a className="botao-link secundario" href={`#/${a.ir}`}>Abrir</a></li>)}</ul>}</Painel>
        <Painel titulo="De quanto em quanto tempo">
          <p className="mini">Vale para todos que lideram. O aviso aparece quando passa do tempo e não há conversa marcada.</p>
          {([['umAUmDias', '1 a 1', [7, 15, 21, 30]], ['carreiraDias', 'Conversa de carreira', [30, 45, 60, 90]]] as const).map(([k, nome, op]) => <label key={k} className="campo espaco">{nome}<select value={cad[k]} disabled={acesso.nivel('reunioes', 'editar') < 3} onChange={(e) => alterar((b) => ({ ...b, config: { ...b.config, gestao: { ...cadencia(b), [k]: Number(e.target.value) } } }), 'Ritmo das conversas', `${nome}: a cada ${e.target.value} dias`)}>{op.map((d) => <option key={d} value={d}>A cada {d} dias</option>)}</select></label>)}
          {s.pessoas.length === 0 && <p className="mini">Você ainda não aparece como líder de nenhuma equipe. Quem define é o Painel de Acessos, em Equipes.</p>}
        </Painel>
      </div>
    </>
  )
}
