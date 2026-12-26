// Catálogo de agentes: o que já dá para vender, o que está sendo feito e quem pediu.
import { useMemo, useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { reais } from '../lib/formato'
import { Aviso, Cabecalho, Gaveta, Painel, Segmentado, Tag } from '../components/ui'
import { planoPorId } from '../data/seed'
import { DIFICULDADE, FERRAMENTAS, META_INTERESSADOS, nomeFerramenta, PACOTES, SITUACAO_MODELO } from '../data/modelosAgente'
import { interessados } from '../lib/operacao'
import { BASE_EXEMPLO, prepararDemonstracao } from '../data/demonstracao'
import { TesteConversa } from '../components/conversa'
import type { ModeloAgente } from '../types'

const COR = { pronto: 'verde', construindo: 'ambar', planejado: 'cinza' } as const
const ORDEM: ModeloAgente['situacao'][] = ['pronto', 'construindo', 'planejado']

export function ModelosAgente({ abrirId }: { abrirId?: string } = {}) {
  const { banco } = useDados()
  const acesso = useAcesso()
  const [visao, setVisao] = useState<'vender' | 'pacotes' | 'internos'>(banco.modelosagente.find((m) => m.id === abrirId)?.interno ? 'internos' : 'vender')
  const [aberto, setAberto] = useState<string | null>(abrirId ?? null)
  const [novo, setNovo] = useState(false)
  const lista = banco.modelosagente.filter((m) => m.interno === (visao === 'internos'))
  const modelo = banco.modelosagente.find((m) => m.id === aberto)
  return (
    <>
      <Cabecalho titulo="Modelos de agente" sub="Vender é copiar um modelo e preencher com os dados do cliente" acoes={<><Segmentado rotulo="Visão" opcoes={[{ valor: 'vender', nome: 'Para vender' }, { valor: 'pacotes', nome: 'Pacotes' }, { valor: 'internos', nome: 'Da LN' }]} valor={visao} onChange={setVisao} />{acesso.pode('modelos', 'criar') && <button onClick={() => setNovo(true)}>Novo modelo</button>}</>} />
      {visao === 'pacotes' ? <Pacotes abrir={setAberto} /> : ORDEM.map((s) => {
        const itens = lista.filter((m) => m.situacao === s).sort((a, b) => a.ordem - b.ordem)
        return itens.length > 0 && (
          <section key={s}>
            <h2 className="titulo-secao">{SITUACAO_MODELO[s]}{s === 'planejado' && !(visao === 'internos') && <span className="mini"> na ordem em que faz sentido construir</span>}</h2>
            <div className="grade-artigos">
              {itens.map((m) => {
                const n = interessados(banco, m.id).length
                return (
                  <button key={m.id} className="cartao-artigo" onClick={() => setAberto(m.id)}>
                    <span className="linha-tags"><Tag cor={COR[m.situacao]}>{SITUACAO_MODELO[m.situacao]}</Tag><span className="mini">{DIFICULDADE[m.dificuldade]}</span></span>
                    <strong>{m.nome}</strong>
                    <span className="resumo-artigo">{m.resumo}</span>
                    {!m.interno && <span className="mini">{m.situacao === 'pronto' ? `${banco.agentes.filter((a) => a.modeloId === m.id).length} em uso` : `${n} de ${META_INTERESSADOS} empresas confirmaram`}</span>}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
      {modelo && <DetalheModelo key={modelo.id} m={modelo} fechar={() => setAberto(null)} />}
      {novo && <NovoModelo fechar={(id) => { setNovo(false); if (id) setAberto(id) }} />}
    </>
  )
}

function Pacotes({ abrir }: { abrir: (id: string) => void }) {
  const { banco } = useDados()
  return (
    <>
      <p className="sub espaco">Pacote é um jeito de vender agentes que combinam. O preço é o do plano que comporta tudo, mais a implantação de cada agente.</p>
      <div className="grade-3 pacotes">
        {PACOTES.map((p) => {
          const ms = p.modelos.map((id) => banco.modelosagente.find((m) => m.id === id)).filter((m): m is ModeloAgente => !!m)
          const plano = ms.map((m) => planoPorId(m.planoId)!).sort((a, b) => b.preco_mensal - a.preco_mensal)[0]
          return (
            <Painel key={p.id} titulo={p.nome}>
              <p>{p.para}.</p>
              <ul className="simples">{ms.map((m) => <li key={m.id}><button className="link" onClick={() => abrir(m.id)}>{m.nome}</button> <Tag cor={COR[m.situacao]}>{SITUACAO_MODELO[m.situacao]}</Tag></li>)}</ul>
              <p className="espaco-topo"><strong>{reais(plano.preco_mensal)}</strong> por mês <span className="mini">({plano.nome})</span><br /><span className="mini">+ {reais(ms.reduce((s, m) => s + m.implantacao, 0))} de implantação, uma vez</span></p>
            </Painel>
          )
        })}
      </div>
    </>
  )
}

/** Mostrar para quem ainda não comprou: cola o que sabe da empresa e conversa na hora. Nada fica guardado. */
function ExperimentarModelo({ m }: { m: ModeloAgente }) {
  const { banco } = useDados()
  const [f, setF] = useState({ empresa: '', base: BASE_EXEMPLO })
  const [pronto, setPronto] = useState<typeof f | null>(null)
  const d = useMemo(() => pronto && prepararDemonstracao(banco, m, pronto), [pronto]) // eslint-disable-line react-hooks/exhaustive-deps -- a demonstração não muda no meio da conversa
  if (d) return (
    <div className="demonstracao">
      <div className="painel-topo"><strong>{d.banco.contas.at(-1)!.nome}</strong><button className="texto" onClick={() => setPronto(null)}>Mudar as informações</button></div>
      <TesteConversa agente={d.agente} cfg={d.versao} noBanco={d.banco} mais={pronto!} rota={`/api/modelos/${m.id}/experimentar`} sugestoes={m.testes.slice(0, 4).map((t) => t.pergunta)} />
    </div>
  )
  return (
    <div className="demonstracao form-coluna">
      <strong>Demonstração para um cliente</strong>
      <p className="mini">Cole o que está no site ou no Instagram da empresa, um assunto por linha. Em um minuto o agente responde como se já trabalhasse lá.</p>
      <label className="campo">Nome da empresa<input value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })} placeholder="Empresa de exemplo" /></label>
      <label className="campo">O que ele precisa saber<textarea rows={6} value={f.base} onChange={(e) => setF({ ...f, base: e.target.value })} /></label>
      <button disabled={!f.base.trim()} onClick={() => setPronto(f)}>Começar a conversa</button>
    </div>
  )
}

function DetalheModelo({ m, fechar }: { m: ModeloAgente; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const [experimentando, setExperimentando] = useState(false)
  const acesso = useAcesso()
  const pode = acesso.pode('modelos', 'editar')
  const [f, setF] = useState({ resumo: m.resumo, paraQuem: m.paraQuem, instrucoes: m.instrucoes, ferramentas: m.ferramentas, checklist: m.checklist.join('\n'), implantacao: m.implantacao, prazoDias: m.prazoDias })
  const quem = interessados(banco, m.id)
  const vendas = acesso.pode('oportunidades', 'ler')
  const plano = planoPorId(m.planoId)
  const limpo = { ...f, checklist: f.checklist.split('\n').map((x) => x.trim()).filter(Boolean) }
  const mudou = JSON.stringify(limpo) !== JSON.stringify({ resumo: m.resumo, paraQuem: m.paraQuem, instrucoes: m.instrucoes, ferramentas: m.ferramentas, checklist: m.checklist, implantacao: m.implantacao, prazoDias: m.prazoDias })
  const gravar = (x: Partial<ModeloAgente>, acao: string) => alterar((b) => ({ ...b, modelosagente: b.modelosagente.map((y) => (y.id === m.id ? { ...y, ...x } : y)) }), acao, m.nome)
  const falta = m.situacao === 'planejado' && !m.interno && quem.length < META_INTERESSADOS
  return (
    <Gaveta aberta titulo={m.nome} sub={m.interno ? `Trabalha para a LN: ${m.paraQuem}` : m.paraQuem} onFechar={fechar} largura={640}>
      <div className="linha-tags espaco"><Tag cor={COR[m.situacao]}>{SITUACAO_MODELO[m.situacao]}</Tag><Tag>Dificuldade {DIFICULDADE[m.dificuldade].toLowerCase()}</Tag>{!m.interno && <Tag>{plano?.nome}</Tag>}<button className="secundario pequeno" onClick={() => setExperimentando(!experimentando)}>{experimentando ? 'Fechar' : 'Experimentar'}</button></div>
      {experimentando && <div className="espaco"><ExperimentarModelo m={m} /></div>}
      {!m.interno && (
        <div className={`conselho ${m.situacao === 'planejado' ? (falta ? 'atencao' : 'bom') : 'bom'} largo`}>
          <strong>{m.situacao === 'planejado' ? `${quem.length} de ${META_INTERESSADOS} empresas confirmaram que pagariam` : `${quem.length} ${quem.length === 1 ? 'empresa quer ou já tem' : 'empresas querem ou já têm'}`}</strong>
          <p>{quem.length && vendas ? quem.join(', ') : falta ? 'Conta a empresa que está em qualificação ou depois, com este agente escolhido na oportunidade.' : 'Vem das oportunidades do Hub de Vendas.'}</p>
          {pode && m.situacao === 'planejado' && <button className="pequeno" disabled={falta} onClick={() => gravar({ situacao: 'construindo' }, 'Modelo em construção')}>Começar a construir</button>}
          {pode && m.situacao === 'construindo' && <button className="pequeno" onClick={() => gravar({ situacao: 'pronto' }, 'Modelo pronto para vender')}>Marcar como pronto</button>}
        </div>
      )}
      {!m.interno && <dl className="ficha-dados compacta"><dt>Mensalidade</dt><dd>{plano && reais(plano.preco_mensal)} <span className="mini">({plano?.nome})</span></dd><dt>Implantação</dt><dd>{reais(m.implantacao)}, uma vez <span className="mini">(sugestão)</span></dd><dt>Prazo</dt><dd>{m.prazoDias} dias</dd><dt>O cliente vê</dt><dd>{m.medidas.join(', ')}</dd></dl>}
      <div className="form-coluna">
        {pode ? (
          <>
            <label className="campo">O que faz<input value={f.resumo} onChange={(e) => setF({ ...f, resumo: e.target.value })} /></label>
            <label className="campo">Instruções que vão para cada cópia<textarea rows={5} value={f.instrucoes} onChange={(e) => setF({ ...f, instrucoes: e.target.value })} /></label>
          </>
        ) : <p>{m.resumo}</p>}
        <fieldset className="lista-ferramentas">
          <legend>Ferramentas</legend>
          {pode ? FERRAMENTAS.map((x) => <label key={x.id} className={x.id === 'chamar_pessoa' ? 'fixa' : ''}><input type="checkbox" disabled={x.id === 'chamar_pessoa' && !m.interno} checked={f.ferramentas.includes(x.id)} onChange={(e) => setF({ ...f, ferramentas: e.target.checked ? [...f.ferramentas, x.id] : f.ferramentas.filter((y) => y !== x.id) })} /><span><strong>{x.nome}</strong><span className="mini">{x.faz}. {x.confere}</span></span></label>) : <p className="mini">{m.ferramentas.map(nomeFerramenta).join(', ')}</p>}
        </fieldset>
        {!m.interno && (pode ? <label className="campo">Checklist da implantação, um por linha<textarea rows={6} value={f.checklist} onChange={(e) => setF({ ...f, checklist: e.target.value })} /></label> : <div className="campo">Checklist da implantação<ul className="simples">{m.checklist.map((c) => <li key={c}>{c}</li>)}</ul></div>)}
        {!m.interno && pode && <div className="form-linha"><label className="campo curto">Implantação (R$)<input type="number" min={0} value={f.implantacao} onChange={(e) => setF({ ...f, implantacao: Number(e.target.value) })} /></label><label className="campo curto">Prazo (dias)<input type="number" min={1} value={f.prazoDias} onChange={(e) => setF({ ...f, prazoDias: Number(e.target.value) })} /></label></div>}
        {m.testes.length > 0 && <div className="campo">Testes que já vêm prontos<ul className="simples">{m.testes.map((t) => <li key={t.pergunta}>“{t.pergunta}”</li>)}</ul></div>}
        {pode && <div className="barra-salvar"><button disabled={!mudou || !f.instrucoes.trim()} onClick={() => gravar(limpo, 'Modelo de agente alterado')}>Salvar modelo</button><span className="mini">Vale para as próximas vendas. Quem já comprou não muda.</span></div>}
      </div>
    </Gaveta>
  )
}

function NovoModelo({ fechar }: { fechar: (id?: string) => void }) {
  const { banco, alterar } = useDados()
  const [f, setF] = useState({ nome: '', resumo: '', paraQuem: '', dificuldade: 'simples' as ModeloAgente['dificuldade'], de: '' })
  const base = banco.modelosagente.find((m) => m.id === f.de)
  function criar() {
    const id = novoId('mo')
    const m: ModeloAgente = {
      id, nome: f.nome.trim(), resumo: f.resumo.trim(), paraQuem: f.paraQuem.trim(), interno: false, dificuldade: f.dificuldade, situacao: 'planejado', ordem: 99, planoId: base?.planoId ?? 'agente-whatsapp', implantacao: base?.implantacao ?? 0, prazoDias: base?.prazoDias ?? 15,
      instrucoes: base?.instrucoes ?? 'Diga que é um assistente virtual. Responda só com o que está na base. Se não souber, chame uma pessoa.', ferramentas: base?.ferramentas ?? ['chamar_pessoa'], checklist: base?.checklist ?? ['Contrato e anexo assinados', 'Base de conhecimento preenchida', 'Regra de quando chamar uma pessoa combinada'], testes: base?.testes ?? [], medidas: base?.medidas ?? [],
    }
    if (alterar((b) => ({ ...b, modelosagente: [...b.modelosagente, m] }), 'Modelo de agente criado', m.nome)) fechar(id)
  }
  return (
    <Gaveta aberta titulo="Novo modelo de agente" onFechar={() => fechar()}>
      <div className="form-coluna">
        <label className="campo">Nome<input autoFocus value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
        <label className="campo">O que faz<textarea rows={2} value={f.resumo} onChange={(e) => setF({ ...f, resumo: e.target.value })} /></label>
        <label className="campo">Para quem<input value={f.paraQuem} onChange={(e) => setF({ ...f, paraQuem: e.target.value })} /></label>
        <label className="campo">Começar a partir de<select value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })}><option value="">Um modelo em branco</option>{banco.modelosagente.filter((m) => !m.interno).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
        <div className="campo">Dificuldade<Segmentado rotulo="Dificuldade" opcoes={(Object.keys(DIFICULDADE) as ModeloAgente['dificuldade'][]).map((d) => ({ valor: d, nome: DIFICULDADE[d] }))} valor={f.dificuldade} onChange={(d) => setF({ ...f, dificuldade: d })} /></div>
        <Aviso>Ele nasce planejado. Só começa a ser construído quando {META_INTERESSADOS} empresas confirmarem que pagariam.</Aviso>
        <button disabled={!f.nome.trim() || !f.resumo.trim()} onClick={criar}>Criar modelo</button>
      </div>
    </Gaveta>
  )
}

