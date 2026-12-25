// A porta do sistema de verdade: primeiro acesso, senha, cadastro, link de acesso e duas etapas.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useDados } from '../lib/store'
import { pedir } from '../lib/servidor'
import { NOME_PAPEL } from '../lib/permissoes'
import { NOME_EMPRESA } from '../data/seed'
import { OFERTAS, UAI } from '../data/edicao'
import { Aviso, Avatar } from '../components/ui'
import { DuasEtapas } from './MinhaConta'
import type { PapelCliente } from '../types'

interface Ola {
  situacao: 'primeiro' | 'pronto'; precisaCodigo?: boolean; areas?: string[]; aprovacaoInterna?: boolean; cadastroAberto?: boolean; quemAprova?: string
  exemplos?: { id: string; nome: string; tipo: 'interno' | 'cliente'; papel?: PapelCliente; detalhe: string }[]
}
type Tela = 'entrar' | 'escolha' | 'interno' | 'cliente' | 'cliente-novo' | 'convite' | 'enviado'

export function EntradaReal({ falta2f }: { falta2f: boolean }) {
  const { sair } = useDados()
  const [ola, setOla] = useState<Ola | null>(null)
  const [erro, setErro] = useState('')
  const [tela, setTela] = useState<Tela>('entrar')
  const [mensagem, setMensagem] = useState('')
  const chave = window.location.hash.match(/^#\/acesso\/([\w-]{20,})/)?.[1]
  useEffect(() => { pedir<Ola>('/api/ola').then(setOla, (e: Error) => setErro(e.message)) }, [])

  const ir = (t: Tela) => () => { setMensagem(''); setTela(t) }
  const enviado = (m: string) => { setMensagem(m); setTela('enviado') }
  let dentro: ReactNode
  if (falta2f) dentro = <><h1>Falta um passo</h1><p className="sub">A {NOME_EMPRESA} pede a verificação em duas etapas de quem trabalha aqui. Leva um minuto e só precisa ser feito uma vez.</p><DuasEtapas ligou={() => window.location.reload()} /><button className="texto" onClick={sair}>Sair</button></>
  else if (erro) dentro = <><h1>Sem ligação</h1><Aviso tom="alerta">{erro} Confira se a janela do CRM continua aberta no computador.</Aviso><button onClick={() => window.location.reload()}>Tentar de novo</button></>
  else if (!ola) dentro = <p className="sub">Abrindo…</p>
  else if (ola.situacao === 'primeiro') dentro = <Primeiro precisaCodigo={!!ola.precisaCodigo} />
  else if (chave) dentro = <CriarSenha chave={chave} />
  else if (tela === 'entrar') dentro = <Entrar ola={ola} irCadastro={ir('escolha')} />
  else if (tela === 'escolha') dentro = (
    <>
      <h1>Criar cadastro</h1>
      <p className="sub">Como você vai usar o sistema?</p>
      <div className="escolhas">
        <button className="escolha interno" onClick={ir('interno')}><strong>Trabalho na {NOME_EMPRESA}</strong><span>{ola.aprovacaoInterna ? 'Depois do cadastro, alguém libera os seus acessos.' : 'Você entra na hora e recebe os acessos depois.'}</span></button>
        <button className="escolha cliente" onClick={ir('cliente')}><strong>Sou cliente</strong><span>{UAI ? 'Quero assinar, ou recebi um convite.' : `Quero contratar, ou minha empresa já usa a ${NOME_EMPRESA}.`}</span></button>
      </div>
      <button className="texto" onClick={ir('entrar')}>Já tenho cadastro</button>
    </>
  )
  else if (tela === 'cliente') dentro = (
    <>
      <h1>Sou cliente</h1>
      <div className="escolhas">
        {ola.cadastroAberto && <button className="escolha cliente" onClick={ir('cliente-novo')}><strong>Quero conhecer ou contratar</strong><span>Crio a conta e já entro.</span></button>}
        <button className="escolha cliente" onClick={ir('convite')}><strong>{UAI ? 'Recebi um convite' : 'Minha empresa já usa'}</strong><span>Tenho o código que recebi de {UAI ? 'um grupo parceiro' : 'alguém da empresa'}.</span></button>
      </div>
      <button className="texto" onClick={ir('escolha')}>‹ Voltar</button>
    </>
  )
  else if (tela === 'interno') dentro = <CadastroInterno ola={ola} voltar={ir('escolha')} pronto={enviado} />
  else if (tela === 'cliente-novo') dentro = <CadastroCliente voltar={ir('cliente')} />
  else if (tela === 'convite') dentro = <Convite voltar={ir('cliente')} pronto={enviado} />
  else dentro = <><h1>Pedido enviado</h1><Aviso tom="ok">{mensagem}</Aviso><button onClick={ir('entrar')}>Voltar para a entrada</button></>

  return (
    <div className="porta">
      <aside className="porta-lado">
        <div className="marca grande">{NOME_EMPRESA} <span>CRM</span></div>
        <p>{UAI ? 'Assinantes, atendimento, agentes e gestão da empresa em um lugar só.' : 'Clientes, atendimento, agentes de IA e gestão da empresa em um lugar só.'}</p>
      </aside>
      <main className="porta-caixa"><div className="porta-dentro">{dentro}</div></main>
    </div>
  )
}

/** Formulário com envio, espera e erro. `enviar` devolve o motivo quando não deu certo. */
function Form({ enviar, botao, children, depois }: { enviar: () => Promise<string | null>; botao: string; children: ReactNode; depois?: ReactNode }) {
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  return (
    <form className="form-coluna" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (indo) return; setIndo(true); setErro(''); setErro((await enviar()) ?? ''); setIndo(false) }}>
      {children}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" disabled={indo}>{indo ? 'Só um instante…' : botao}</button>
      {depois}
    </form>
  )
}

export function CampoSenha({ valor, onChange, rotulo = 'Senha', nova }: { valor: string; onChange: (v: string) => void; rotulo?: string; nova?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <label className="campo">{rotulo}
      <span className="com-botao"><input type={ver ? 'text' : 'password'} value={valor} onChange={(e) => onChange(e.target.value)} autoComplete={nova ? 'new-password' : 'current-password'} minLength={nova ? 10 : undefined} required /><button type="button" className="texto" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder a senha' : 'Mostrar a senha'}>{ver ? 'Esconder' : 'Mostrar'}</button></span>
      {nova && <span className="mini">Pelo menos 10 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.</span>}
    </label>
  )
}

function Primeiro({ precisaCodigo }: { precisaCodigo: boolean }) {
  const [f, setF] = useState({ nome: '', email: '', senha: '', codigo: '', dados: 'exemplos' as 'exemplos' | 'limpo' })
  return (
    <>
      <h1>Primeiro acesso</h1>
      <p className="sub">Você será o administrador do CRM da {NOME_EMPRESA}. O resto da equipe entra depois, com o acesso que você liberar.</p>
      <Form botao="Criar e entrar" enviar={() => pedir('/api/primeiro', f).then(() => { window.location.reload(); return null }, (e: Error) => e.message)}>
        <label className="campo">Seu nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" required autoFocus /></label>
        <label className="campo">Seu e-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
        <CampoSenha nova rotulo="Crie uma senha" valor={f.senha} onChange={(senha) => setF({ ...f, senha })} />
        {precisaCodigo && <label className="campo">Código de primeiro acesso<input value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} required /><span className="mini">Está no Google Cloud, no segredo CODIGO_INICIAL.</span></label>}
        <fieldset className="escolha-dados">
          <legend>Como começar?</legend>
          <label className={f.dados === 'exemplos' ? 'ativo' : ''}><input type="radio" name="dados" checked={f.dados === 'exemplos'} onChange={() => setF({ ...f, dados: 'exemplos' })} /><span><strong>Com dados de exemplo</strong><span className="mini">Clientes, conversas e chamados inventados para você testar tudo. Dá para apagar depois.</span></span></label>
          <label className={f.dados === 'limpo' ? 'ativo' : ''}><input type="radio" name="dados" checked={f.dados === 'limpo'} onChange={() => setF({ ...f, dados: 'limpo' })} /><span><strong>Limpo</strong><span className="mini">Só as equipes, as regras e os agentes da casa. Para começar a usar de verdade.</span></span></label>
        </fieldset>
      </Form>
    </>
  )
}

function Entrar({ ola, irCadastro }: { ola: Ola; irCadastro: () => void }) {
  const { entrar } = useDados()
  const [f, setF] = useState({ email: '', senha: '', codigo: '' })
  const [pede, setPede] = useState(false)
  const [demo, setDemo] = useState(false)
  const [erro, setErro] = useState('')
  const exemplos = ola.exemplos ?? []
  const clicar = (id: string) => pedir('/api/entrar-exemplo', { id }).then(() => { window.location.hash = ''; window.location.reload() }, (e: Error) => setErro(e.message))
  return (
    <>
      <h1>Entrar</h1>
      <Form botao={pede ? 'Confirmar' : 'Entrar'} enviar={async () => { const r = await entrar(f.email, f.senha, f.codigo || undefined); if (r.ok) return null; if (r.pede2f && !pede) { setPede(true); return null } return r.motivo }}>
        {pede ? (
          <label className="campo">Código do aplicativo autenticador<input className="codigo" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus /></label>
        ) : (
          <>
            <label className="campo">E-mail<input type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoFocus /></label>
            <CampoSenha valor={f.senha} onChange={(senha) => setF({ ...f, senha })} />
          </>
        )}
      </Form>
      <p className="mini">Esqueceu a senha? Peça um link de acesso a quem cuida dos acessos na sua empresa.</p>
      <p>Primeira vez aqui? <button className="texto" onClick={irCadastro}>Criar cadastro</button></p>
      {exemplos.length > 0 && (
        <div className="demo">
          <button className="texto" onClick={() => setDemo(!demo)} aria-expanded={demo}>{demo ? '▾' : '▸'} Entrar como um perfil de exemplo</button>
          {demo && (
            <>
              <p className="mini">Só aparece neste computador. Serve para ver o que cada equipe e cada cliente enxerga.</p>
              {(['interno', 'cliente'] as const).map((t) => (
                <div key={t}>
                  <h3>{t === 'interno' ? `Equipe da ${NOME_EMPRESA}` : UAI ? 'Assinantes' : 'Clientes'}</h3>
                  <div className="perfis">{exemplos.filter((m) => m.tipo === t).map((m) => <button key={m.id} className={`perfil ${t}`} onClick={() => clicar(m.id)}><Avatar nome={m.nome} /><span><strong>{m.nome}</strong><span>{m.detalhe}{t === 'cliente' && m.papel && !UAI ? ` · ${NOME_PAPEL[m.papel]}` : ''}</span></span></button>)}</div>
                </div>
              ))}
            </>
          )}
          {erro && <p className="erro">{erro}</p>}
        </div>
      )}
    </>
  )
}

function CriarSenha({ chave }: { chave: string }) {
  const [quem, setQuem] = useState<{ nome: string; email: string } | null>(null)
  const [erro, setErro] = useState('')
  const [senha, setSenha] = useState('')
  useEffect(() => { pedir<{ nome: string; email: string }>('/api/acesso/ver', { chave }).then(setQuem, (e: Error) => setErro(e.message)) }, [chave])
  const inicio = () => { window.location.hash = ''; window.location.reload() }
  if (erro) return <><h1>Link vencido</h1><Aviso tom="alerta">{erro}</Aviso><button onClick={inicio}>Ir para a entrada</button></>
  if (!quem) return <p className="sub">Abrindo…</p>
  return (
    <>
      <h1>Olá, {quem.nome.split(' ')[0]}</h1>
      <p className="sub">Crie a sua senha. Você vai entrar com <strong>{quem.email}</strong>.</p>
      <Form botao="Criar senha e entrar" enviar={() => pedir('/api/acesso/usar', { chave, senha }).then(() => { inicio(); return null }, (e: Error) => e.message)}>
        <CampoSenha nova rotulo="Senha nova" valor={senha} onChange={setSenha} />
      </Form>
    </>
  )
}

const Voltar = ({ voltar }: { voltar: () => void }) => <button type="button" className="texto" onClick={voltar}>‹ Voltar</button>

function CadastroInterno({ ola, voltar, pronto }: { ola: Ola; voltar: () => void; pronto: (m: string) => void }) {
  const { cadastrarInterno } = useDados()
  const [f, setF] = useState({ nome: '', email: '', cargo: '', area: '' })
  const [senha, setSenha] = useState('')
  const enviar = async () => {
    const r = await cadastrarInterno(f, senha)
    if (!r.ok) return r.motivo
    pronto(ola.aprovacaoInterna ? `Recebemos o seu pedido, ${f.nome.split(' ')[0]}. Ele já está na fila de ${ola.quemAprova ?? 'quem libera acesso'}. Quando liberarem, entre com ${f.email} e a senha que você criou.` : `Cadastro criado. Entre com ${f.email}. Os aplicativos aparecem quando escolherem as suas equipes.`)
    return null
  }
  return (
    <>
      <h1>Trabalho na {NOME_EMPRESA}</h1>
      <Form botao="Pedir acesso" enviar={enviar} depois={<Voltar voltar={voltar} />}>
        <label className="campo">Nome completo<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" required autoFocus /></label>
        <label className="campo">E-mail da empresa<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
        <label className="campo">Cargo<input value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} placeholder="Ex.: Analista de atendimento" /></label>
        <label className="campo">Área em que trabalha<select value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} required><option value="">Escolha…</option>{(ola.areas ?? []).map((a) => <option key={a}>{a}</option>)}<option>Outra</option></select></label>
        <CampoSenha nova rotulo="Crie uma senha" valor={senha} onChange={setSenha} />
      </Form>
    </>
  )
}

function CadastroCliente({ voltar }: { voltar: () => void }) {
  const { cadastrarCliente } = useDados()
  const [f, setF] = useState({ tipo: (UAI ? 'direto' : 'cliente') as 'cliente' | 'direto', nome: '', email: '', telefone: '', empresa: '', interesse: '' })
  const [senha, setSenha] = useState('')
  const [aceite, setAceite] = useState(false)
  return (
    <>
      <h1>Criar a conta</h1>
      <Form botao="Criar conta e entrar" enviar={async () => { if (!aceite) return 'É preciso aceitar os termos de uso e a política de privacidade.'; const r = await cadastrarCliente(f, senha); return r.ok ? null : r.motivo }} depois={<Voltar voltar={voltar} />}>
        <div className="campo">Você é
          <div className="segmentado" role="radiogroup" aria-label="Tipo de cliente">{([['cliente', 'Uma empresa'], ['direto', 'Uma pessoa']] as const).map(([t, n]) => <button key={t} type="button" role="radio" aria-checked={f.tipo === t} className={f.tipo === t ? 'ativo' : ''} onClick={() => setF({ ...f, tipo: t })}>{n}</button>)}</div>
        </div>
        {f.tipo === 'cliente' && <label className="campo">Nome da empresa<input value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })} autoComplete="organization" required /></label>}
        <label className="campo">Seu nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" required /></label>
        <label className="campo">E-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
        <label className="campo">WhatsApp<input value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="(31) 99999-0000" /></label>
        <label className="campo">O que você procura<select value={f.interesse} onChange={(e) => setF({ ...f, interesse: e.target.value })}><option value="">Ainda não sei</option>{OFERTAS.map((o) => <option key={o}>{o}</option>)}</select></label>
        <CampoSenha nova rotulo="Crie uma senha" valor={senha} onChange={setSenha} />
        <label className="check"><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /> Li e aceito os termos de uso e a política de privacidade.</label>
      </Form>
    </>
  )
}

function Convite({ voltar, pronto }: { voltar: () => void; pronto: (m: string) => void }) {
  const { entrarComConvite } = useDados()
  const [f, setF] = useState({ nome: '', email: '', codigo: '' })
  const [senha, setSenha] = useState('')
  return (
    <>
      <h1>{UAI ? 'Recebi um convite' : 'Minha empresa já usa'}</h1>
      <p className="sub">Peça o código de convite ao administrador {UAI ? 'do grupo' : 'da sua empresa'}.</p>
      <Form botao="Pedir para entrar" enviar={async () => { const r = await entrarComConvite(f, senha); if (!r.ok) return r.motivo; pronto(`Pedido enviado para o administrador da empresa. Quando ele aprovar, entre com ${f.email} e a senha que você criou.`); return null }} depois={<Voltar voltar={voltar} />}>
        <label className="campo">Código de convite<input value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value.toUpperCase() })} placeholder="ABC-1234" required autoFocus /></label>
        <label className="campo">Seu nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" required /></label>
        <label className="campo">Seu e-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></label>
        <CampoSenha nova rotulo="Crie uma senha" valor={senha} onChange={setSenha} />
      </Form>
    </>
  )
}
