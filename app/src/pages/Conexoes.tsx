// Painel de Acessos, Conexões: a chave da IA, quanto ela gastou, o banco, as cópias de segurança e o que ainda falta ligar.
import { useCallback, useEffect, useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { usePedido } from '../lib/pedido'
import { pedir } from '../lib/servidor'
import { dataHora, numero, reais, reaisFino } from '../lib/formato'
import { Aviso, Cabecalho, Painel, Tag } from '../components/ui'
import { BarraUso } from './Agentes'
import { UAI } from '../data/edicao'
import { EMPRESA_PRINCIPAL } from '../data/base'

interface SituacaoIA { ligada: boolean; deOnde: 'arquivo' | 'crm' | null; dia: string; gasto: Record<'conversas' | 'testes' | 'gestao' | 'pesquisa', number>; total: number; teto: number }
interface Sistema { onde: 'computador' | 'google'; banco: string; tranca: boolean; registros: number; ligouEm: string; versaoNode: string; exemplos: boolean; copias: { nome: string; tamanho: number; quando: string }[]; pasta: string | null }
const ONDE = { conversas: 'Conversas', testes: 'Testes e ensaios', gestao: 'Gestão e sentinelas', pesquisa: 'Pesquisa de novidades' } as const

export function Conexoes() {
  const { modo, usuario } = useDados()
  const [ia, setIa] = useState<SituacaoIA | null>(null)
  const [sis, setSis] = useState<Sistema | null>(null)
  const [erro, setErro] = useState('')
  const ler = useCallback(() => Promise.all([pedir<SituacaoIA>('/api/ia').then(setIa), pedir<Sistema>('/api/sistema').then(setSis)]).then(() => {}, (e: Error) => setErro(e.message)), [])
  useEffect(() => { if (modo === 'real') void ler() }, [modo, ler])
  return (
    <>
      <Cabecalho titulo="Conexões" sub="O que faz o CRM funcionar por trás: a IA, o banco, as cópias e os canais" />
      {modo === 'exemplo' && <Aviso>Nesta demonstração não há servidor. Com o CRM rodando no seu computador ou no Google, é aqui que você liga a IA e cuida das cópias.</Aviso>}
      {erro && <Aviso tom="alerta">{erro}</Aviso>}
      {ia && <Inteligencia ia={ia} mudou={ler} admin={!!usuario?.admin} />}
      <Canais ligada={!!ia?.ligada} />
      {sis && <Banco sis={sis} mudou={ler} admin={!!usuario?.admin} />}
    </>
  )
}

function Inteligencia({ ia, mudou, admin }: { ia: SituacaoIA; mudou: () => Promise<void>; admin: boolean }) {
  const { alterar, banco } = useDados()
  const acesso = useAcesso()
  const { fazer, ocupado, erro } = usePedido()
  const [chave, setChave] = useState('')
  const [trocando, setTrocando] = useState(false)
  const [teto, setTeto] = useState(String(ia.teto))
  const [ok, setOk] = useState('')
  const valor = Number(teto.replace(',', '.')), pode = acesso.pode('configuracoes', 'editar')
  const ligar = async (c: string) => { setOk(''); const r = await fazer('/api/ia/chave', { chave: c }); setChave(''); if (r) { setTrocando(false); setOk(c ? 'A chave funciona. Os agentes já podem responder.' : 'IA desligada. Os agentes passam a chamar uma pessoa.'); await mudou() } }
  return (
    <Painel titulo={<>Inteligência artificial (Claude, da Anthropic) <Tag cor={ia.ligada ? 'verde' : 'ambar'}>{ia.ligada ? 'Ligada' : 'Desligada'}</Tag></>}>
      {!ia.ligada && (
        <ol className="passos">
          <li>Abra <a className="link" href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a> e entre com a conta que a {UAI ? 'uAIInvest' : 'empresa'} já usa.</li>
          <li>Crie uma chave só para este CRM, com o nome <strong>{UAI ? 'CRM uAIInvest' : 'CRM LN'}</strong>. Assim dá para ver o gasto dela separado e desligar sem mexer no resto.</li>
          <li>Cole a chave aqui embaixo. Ela fica cifrada no banco e não volta a aparecer.</li>
        </ol>
      )}
      {(!ia.ligada || trocando) && (admin ? (
        <form className="form-linha" onSubmit={(e) => { e.preventDefault(); void ligar(chave.trim()) }}>
          <input type="password" autoComplete="off" value={chave} onChange={(e) => setChave(e.target.value)} placeholder="sk-ant-…" aria-label="Chave da Anthropic" />
          <button disabled={ocupado || chave.trim().length < 20}>{ocupado ? 'Conferindo…' : 'Ligar a IA'}</button>
          {trocando && <button type="button" className="texto" onClick={() => setTrocando(false)}>Cancelar</button>}
        </form>
      ) : <p className="mini">Só um administrador liga a IA.</p>)}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ok && <Aviso tom="ok">{ok}</Aviso>}
      <div className="duas-colunas alinhar-topo espaco-topo">
        <div>
          <BarraUso pct={ia.teto ? (ia.total / ia.teto) * 100 : 0} texto={`Hoje: ${reaisFino(ia.total)} de ${reais(ia.teto)}`} />
          <dl className="ficha-dados compacta espaco-topo">{(Object.keys(ONDE) as (keyof typeof ONDE)[]).map((k) => <div key={k} className="par"><dt>{ONDE[k]}</dt><dd>{reaisFino(ia.gasto[k])}</dd></div>)}</dl>
          <p className="mini">É a conta do CRM, feita com o preço de tabela. O valor cobrado de verdade está na página da Anthropic.</p>
        </div>
        <div className="form-coluna">
          <label className="campo">Teto de gasto por dia, somando tudo (R$)<span className="form-linha"><input inputMode="decimal" className="curto" disabled={!pode} value={teto} onChange={(e) => setTeto(e.target.value)} />{pode && <button className="secundario" disabled={!(valor > 0) || valor === ia.teto} onClick={() => { if (alterar((b) => ({ ...b, config: { ...b.config, agentes: { ...b.config.agentes, tetoDiaIA: valor } } }), 'Teto diário da IA alterado', `${reais(ia.teto)} → ${reais(valor)}`, EMPRESA_PRINCIPAL, 'acesso')) setTimeout(() => void mudou(), 700) }}>Salvar</button>}</span></label>
          <p className="mini">Chegou no teto, nenhum agente usa a IA até o dia seguinte: quem escrever é atendido por uma pessoa. Cada agente ainda tem o limite dele.</p>
          {ia.ligada && <div className="form-linha">
            <button className="secundario" disabled={ocupado} onClick={async () => { setOk(''); if (await fazer('/api/ia/conferir')) setOk('A ligação com a Anthropic está funcionando. Este teste não gasta nada.') }}>Testar a ligação</button>
            {admin && ia.deOnde === 'crm' && <><button className="secundario" onClick={() => setTrocando(true)}>Trocar a chave</button><button className="perigo" disabled={ocupado} onClick={() => confirm('Desligar a IA? Todos os agentes param de responder e passam as conversas para uma pessoa.') && void ligar('')}>Desligar</button></>}
          </div>}
          {ia.deOnde === 'arquivo' && <p className="mini">A chave está no arquivo .env, ao lado do programa. Para trocar, mude o arquivo e abra o CRM de novo.</p>}
          {!!banco.config.agentes.iaLigada !== ia.ligada && <p className="mini">Atualizando…</p>}
        </div>
      </div>
    </Painel>
  )
}

function Canais({ ligada }: { ligada: boolean }) {
  const { banco, modo } = useDados()
  const abertas = banco.agentes.filter((a) => a.codigoPublico)
  const linhas: [string, string, 'verde' | 'cinza' | 'ambar', string][] = [
    ...(banco.agentes.some((a) => a.contaId === EMPRESA_PRINCIPAL && !a.externo) ? [['Dentro do CRM', 'A equipe conversa com os agentes da casa pelo botão Agentes, no topo.', modo === 'real' && ligada ? 'verde' : 'cinza', modo === 'real' && ligada ? 'Funcionando' : 'Precisa da IA'] as [string, string, 'verde' | 'cinza', string]] : []),
    ...(UAI ? [] : [['Página de conversa', 'Um endereço que o cliente manda por mensagem, põe em um QR code ou dentro do próprio site. Abre em Operação de IA, Agentes, Integração.', abertas.length ? 'verde' : 'cinza', abertas.length ? `${abertas.length} ${abertas.length === 1 ? 'aberta' : 'abertas'}` : 'Nenhuma aberta'] as [string, string, 'verde' | 'cinza', string]]),
    ['Agentes de outro sistema', 'Avisam o CRM do que fizeram, pela chave de cada um.', banco.agentes.some((a) => a.externo && a.ultimoSinal) ? 'verde' : 'cinza', `${banco.agentes.filter((a) => a.externo).length} cadastrados`],
    ['WhatsApp', 'Precisa de um número só para isso, da conta comercial na Meta e da empresa verificada. A Meta cobra por mensagem.', 'ambar', 'Ainda não ligado'],
    ...(UAI ? [] : [['Meta (Facebook e Instagram)', 'Campanhas e leads chegando sozinhos. Hoje o Marketing trabalha com o que você lança.', 'ambar', 'Ainda não ligado'] as [string, string, 'ambar', string]]),
  ]
  return (
    <Painel titulo="Por onde as pessoas falam com os agentes">
      <ul className="lista-pessoas">{linhas.map(([nome, texto, cor, s]) => <li key={nome}><span className="linha-principal"><strong>{nome}</strong><span className="mini">{texto}</span></span><Tag cor={cor}>{s}</Tag></li>)}</ul>
    </Painel>
  )
}

const tamanho = (n: number) => (n > 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1000))} KB`)

function Banco({ sis, mudou, admin }: { sis: Sistema; mudou: () => Promise<void>; admin: boolean }) {
  const { sair } = useDados()
  const { fazer, ocupado, erro, setErro } = usePedido()
  const [limpar, setLimpar] = useState('')
  const [ok, setOk] = useState('')
  async function baixar() {
    setErro(''); setOk('')
    try {
      const c = await pedir('/api/sistema/copia'), url = URL.createObjectURL(new Blob([JSON.stringify(c)], { type: 'application/json' })), a = document.createElement('a')
      a.href = url; a.download = `copia-crm-${UAI ? 'uaiinvest' : 'ln'}-${new Date().toLocaleDateString('sv-SE')}.json`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      setOk('Cópia baixada. Ela tem dados pessoais dos clientes: guarde em lugar seguro.')
    } catch (e) { setErro((e as Error).message) }
    void mudou()
  }
  async function voltar(f?: File) {
    if (!f || !confirm(`Voltar o CRM para a cópia “${f.name}”? Tudo que está aqui agora é trocado pelo que está nela, e todos precisam entrar de novo.`)) return
    let copia: unknown
    try { copia = JSON.parse(await f.text()) } catch { return setErro('Este arquivo não é uma cópia do CRM.') }
    if (await fazer('/api/sistema/voltar', { copia })) sair()
  }
  return (
    <Painel titulo={<>Banco de dados e cópias <Tag cor="verde">{sis.onde === 'computador' ? 'Neste computador' : 'No Google Cloud'}</Tag></>}>
      <dl className="ficha-dados compacta">
        <dt>Registros guardados</dt><dd>{numero(sis.registros)}</dd>
        <dt>Ligado desde</dt><dd>{dataHora(sis.ligouEm)}</dd>
        <dt>Segunda tranca do portal</dt><dd>{sis.tranca ? 'Ligada: o próprio banco recusa um cliente mexer em dado de outro' : 'Desligada: o usuário do banco não pode criar papéis'}</dd>
      </dl>
      {sis.onde === 'computador' ? (
        <>
          <p className="mini">Uma cópia por dia fica guardada sozinha, das últimas duas semanas, na pasta <code>{sis.pasta}</code></p>
          {sis.copias.length > 0 && <ul className="simples espaco">{sis.copias.slice(0, 4).map((c) => <li key={c.nome} className="mini">{c.nome}, {tamanho(c.tamanho)}, {dataHora(c.quando)}</li>)}</ul>}
        </>
      ) : <p className="mini">No Google, a cópia de todo dia é a do próprio banco (Cloud SQL), com o backup ligado. A daqui serve para levar os dados com você.</p>}
      {admin && (
        <div className="form-linha">
          <button className="secundario" onClick={() => void baixar()}>Baixar uma cópia</button>
          <label className="botao-link secundario">Voltar uma cópia<input type="file" accept="application/json,.json" hidden onChange={(e) => { void voltar(e.target.files?.[0]); e.target.value = '' }} /></label>
        </div>
      )}
      {erro && <p className="erro espaco-topo" role="alert">{erro}</p>}
      {ok && <div className="espaco-topo"><Aviso tom="ok">{ok}</Aviso></div>}
      {admin && (
        <details className="zona-cuidado">
          <summary>{sis.exemplos ? 'Apagar os exemplos e começar limpo' : 'Apagar tudo e começar limpo'}</summary>
          <p>Ficam só as equipes, as regras, os painéis e os agentes da casa. Você continua como administrador, com a mesma senha. Antes de apagar, o sistema guarda uma cópia{sis.onde === 'computador' ? ' na pasta de cópias' : ''}.</p>
          <div className="form-linha"><input value={limpar} onChange={(e) => setLimpar(e.target.value)} placeholder="Escreva LIMPAR para confirmar" aria-label="Escreva LIMPAR para confirmar" /><button className="perigo" disabled={limpar !== 'LIMPAR' || ocupado} onClick={async () => { if (await fazer('/api/sistema/limpar', { confirmo: limpar })) sair() }}>Apagar e começar limpo</button></div>
          {sis.onde === 'google' && <p className="mini">No Google, baixe uma cópia antes: aqui ela não fica guardada sozinha.</p>}
        </details>
      )}
    </Painel>
  )
}
