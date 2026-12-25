import { useState, type FormEvent } from 'react'
import { useDados } from '../lib/store'
import { NOME_PAPEL } from '../lib/permissoes'
import { equipeDeAcesso } from '../lib/areas'
import { Aviso, Avatar } from '../components/ui'
import { NOME_EMPRESA, EMPRESA_PRINCIPAL } from '../data/seed'
import { OFERTAS, OUTRA, UAI } from '../data/edicao'
import { assinaturaDe } from '../lib/formato'

type Tela = 'entrar' | 'escolha' | 'interno' | 'cliente' | 'cliente-novo' | 'convite' | 'enviado'

export function Entrada() {
  const [tela, setTela] = useState<Tela>('entrar')
  const [mensagem, setMensagem] = useState('')
  const voltar = (t: Tela) => () => { setMensagem(''); setTela(t) }

  return (
    <div className="entrada">
      <div className="entrada-caixa">
        <div className="marca grande">{NOME_EMPRESA} <span>CRM</span></div>
        {tela === 'entrar' && <Entrar irCadastro={voltar('escolha')} />}
        {tela === 'escolha' && (
          <>
            <h2>Criar cadastro</h2>
            <p className="sub">Como você vai usar o sistema?</p>
            <div className="escolhas">
              <button className="escolha interno" onClick={voltar('interno')}>
                <strong>Trabalho na {NOME_EMPRESA}</strong>
                <span>Sou colaborador. Um administrador libera meus acessos.</span>
              </button>
              <button className="escolha cliente" onClick={voltar('cliente')}>
                <strong>Sou cliente</strong>
                <span>{UAI ? 'Quero assinar, ou já faço parte de um grupo parceiro.' : `Quero contratar, ou minha empresa já usa a ${NOME_EMPRESA}.`}</span>
              </button>
            </div>
            <button className="texto" onClick={voltar('entrar')}>Já tenho cadastro</button>
          </>
        )}
        {tela === 'interno' && <CadastroInterno voltar={voltar('escolha')} pronto={(m) => { setMensagem(m); setTela('enviado') }} />}
        {tela === 'cliente' && (
          <>
            <h2>Sou cliente</h2>
            <div className="escolhas">
              <button className="escolha cliente" onClick={voltar('cliente-novo')}>
                <strong>Quero conhecer ou contratar</strong>
                <span>{UAI ? 'Crio a minha conta e já entro.' : 'Crio a conta da minha empresa (ou a minha, se for pessoa) e já entro.'}</span>
              </button>
              <button className="escolha cliente" onClick={voltar('convite')}>
                <strong>{UAI ? 'Recebi um convite' : 'Minha empresa já usa'}</strong>
                <span>{UAI ? 'Tenho o código que recebi de um grupo parceiro.' : 'Tenho o código de convite que recebi de alguém da minha empresa.'}</span>
              </button>
            </div>
            <button className="texto" onClick={voltar('escolha')}>‹ Voltar</button>
          </>
        )}
        {tela === 'cliente-novo' && <CadastroCliente voltar={voltar('cliente')} />}
        {tela === 'convite' && <Convite voltar={voltar('cliente')} pronto={(m) => { setMensagem(m); setTela('enviado') }} />}
        {tela === 'enviado' && (
          <>
            <h2>Pedido enviado</h2>
            <Aviso tom="ok">{mensagem}</Aviso>
            <button onClick={voltar('entrar')}>Voltar para a entrada</button>
          </>
        )}
        <Aviso>
          <strong>Maquete:</strong> aqui não tem senha. Na versão real, quem trabalha na {NOME_EMPRESA} entra com a conta Microsoft ou Google da empresa, e cliente entra com e-mail e um link de acesso, com verificação em duas etapas. Depois do primeiro acesso, o aparelho fica lembrado e a pessoa entra direto.
        </Aviso>
        <p className="centro mini">Este é o CRM da {NOME_EMPRESA}. O da {OUTRA.nome} é igual, com banco e equipe separados. <a href={OUTRA.endereco}>Abrir o CRM da {OUTRA.nome}</a></p>
      </div>
    </div>
  )
}

function Entrar({ irCadastro }: { irCadastro: () => void }) {
  const { banco, entrar, entrarComo, reiniciar } = useDados()
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState('')
  const [demo, setDemo] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const r = await entrar(email)
    if (!r.ok) setErro(r.motivo)
  }

  const ativos = banco.membros.filter((m) => m.status === 'ativo')
  const internos = ativos.filter((m) => m.tipo === 'interno')
  const clientes = ativos.filter((m) => m.tipo === 'cliente')

  return (
    <>
      <h2>Entrar</h2>
      <form className="form-coluna" onSubmit={enviar}>
        <label className="campo">E-mail
          <input type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} placeholder="voce@empresa.com" required autoFocus />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit">Continuar</button>
      </form>
      <p className="centro">Primeiro acesso? <button className="texto" onClick={irCadastro}>Criar cadastro</button></p>

      <div className="demo">
        <button className="texto" onClick={() => setDemo(!demo)} aria-expanded={demo}>{demo ? '▾' : '▸'} Acesso rápido para testar (perfis de exemplo)</button>
        {demo && (
          <>
            <h3>Equipe da {NOME_EMPRESA}</h3>
            <div className="perfis">
              {internos.map((m) => (
                <button key={m.id} className="perfil interno" onClick={() => entrarComo(m.id)}>
                  <Avatar nome={m.nome} cor="#534AB7" />
                  <span><strong>{m.nome}</strong><span>{m.admin ? 'Administrador' : m.equipes.map((id) => banco.equipes.find((e) => e.id === id)?.nome).join(' + ')}</span></span>
                </button>
              ))}
            </div>
            <h3>{UAI ? 'Assinantes' : 'Clientes'}</h3>
            <div className="perfis">
              {clientes.map((m) => (
                <button key={m.id} className="perfil cliente" onClick={() => entrarComo(m.id)}>
                  <Avatar nome={m.nome} cor="#0F6E56" />
                  <span><strong>{m.nome}</strong><span>{UAI ? assinaturaDe(banco, m.contaId) || 'Grupo parceiro, em negociação' : `${banco.contas.find((c) => c.id === m.contaId)?.nome} · ${m.papel ? NOME_PAPEL[m.papel] : ''}`}</span></span>
                </button>
              ))}
            </div>
            <button className="texto" onClick={reiniciar}>Apagar alterações e voltar aos dados de exemplo</button>
          </>
        )}
      </div>
    </>
  )
}

function CadastroInterno({ voltar, pronto }: { voltar: () => void; pronto: (msg: string) => void }) {
  const { banco, cadastrarInterno } = useDados()
  const [f, setF] = useState({ nome: '', email: '', cargo: '', area: '' })
  const [erro, setErro] = useState('')
  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!f.nome.trim() || !f.email.includes('@') || !f.area) return setErro('Preencha nome, e-mail e área.')
    const r = await cadastrarInterno(f)
    if (!r.ok) return setErro(r.motivo)
    const quem = equipeDeAcesso(banco)?.nome ?? `quem libera acesso na ${NOME_EMPRESA}`
    if (!banco.config.politicas.aprovacaoInterna) return pronto(`Cadastro criado, ${f.nome.split(' ')[0]}. Você já entra com ${f.email}. Os aplicativos aparecem quando ${quem} escolher as suas equipes.`)
    pronto(`Recebemos seu pedido, ${f.nome.split(' ')[0]}. Já está na fila de ${quem}: assim que escolherem as suas equipes, é só entrar com ${f.email}.`)
  }
  return (
    <>
      <h2>Trabalho na {NOME_EMPRESA}</h2>
      <p className="sub">Depois do cadastro, quem entrega acesso escolhe as suas equipes e libera a entrada.</p>
      <form className="form-coluna" onSubmit={enviar}>
        <label className="campo">Nome completo<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required /></label>
        <label className="campo">E-mail da empresa<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        <label className="campo">Cargo<input value={f.cargo} onChange={(e) => setF({ ...f, cargo: e.target.value })} placeholder="Ex.: Analista de atendimento" /></label>
        <label className="campo">Área em que trabalha
          <select value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} required>
            <option value="">Escolha…</option>
            {banco.equipes.map((eq) => <option key={eq.id} value={eq.nome}>{eq.nome}</option>)}
            <option value="Outra">Outra</option>
          </select>
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit">Pedir acesso</button>
        <button type="button" className="texto" onClick={voltar}>‹ Voltar</button>
      </form>
    </>
  )
}

function CadastroCliente({ voltar }: { voltar: () => void }) {
  const { cadastrarCliente } = useDados()
  const [f, setF] = useState({ tipo: (UAI ? 'direto' : 'cliente') as 'cliente' | 'direto', nome: '', email: '', telefone: '', empresa: '', interesse: '' })
  const [aceite, setAceite] = useState(false)
  const [erro, setErro] = useState('')
  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!f.nome.trim() || !f.email.includes('@') || (f.tipo === 'cliente' && !f.empresa.trim())) return setErro('Preencha os campos obrigatórios.')
    if (!aceite) return setErro('É preciso aceitar os termos de uso e a política de privacidade.')
    const r = await cadastrarCliente(f)
    if (!r.ok) setErro(r.motivo)
  }
  return (
    <>
      <h2>Criar a conta</h2>
      <form className="form-coluna" onSubmit={enviar}>
        <div className="campo">Você é
          <div className="segmentado" role="radiogroup" aria-label="Tipo de cliente">
            <button type="button" role="radio" aria-checked={f.tipo === 'cliente'} className={f.tipo === 'cliente' ? 'ativo' : ''} onClick={() => setF({ ...f, tipo: 'cliente' })}>Uma empresa</button>
            <button type="button" role="radio" aria-checked={f.tipo === 'direto'} className={f.tipo === 'direto' ? 'ativo' : ''} onClick={() => setF({ ...f, tipo: 'direto' })}>Uma pessoa</button>
          </div>
        </div>
        {f.tipo === 'cliente' && <label className="campo">Nome da empresa *<input value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })} required /></label>}
        <label className="campo">Seu nome *<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required /></label>
        <label className="campo">E-mail *<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        <label className="campo">WhatsApp<input value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} placeholder="(31) 99999-0000" inputMode="tel" /></label>
        <label className="campo">O que você procura
          <select value={f.interesse} onChange={(e) => setF({ ...f, interesse: e.target.value })}>
            <option value="">Ainda não sei</option>
            {OFERTAS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} /> Li e aceito os termos de uso e a política de privacidade.</label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit">Criar conta e entrar</button>
        <button type="button" className="texto" onClick={voltar}>‹ Voltar</button>
      </form>
    </>
  )
}

function Convite({ voltar, pronto }: { voltar: () => void; pronto: (msg: string) => void }) {
  const { banco, entrarComConvite } = useDados()
  const [f, setF] = useState({ nome: '', email: '', codigo: '' })
  const [erro, setErro] = useState('')
  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!f.nome.trim() || !f.email.includes('@') || !f.codigo.trim()) return setErro('Preencha todos os campos.')
    const r = await entrarComConvite(f)
    if (!r.ok) return setErro(r.motivo)
    const conta = banco.contas.find((c) => c.codigoConvite.toUpperCase() === f.codigo.trim().toUpperCase() && c.id !== EMPRESA_PRINCIPAL)
    pronto(`Pedido enviado para o administrador de ${conta?.nome ?? 'sua empresa'}. Quando ele aprovar, é só entrar com ${f.email}.`)
  }
  return (
    <>
      <h2>{UAI ? 'Recebi um convite' : 'Minha empresa já usa'}</h2>
      <p className="sub">Peça o código de convite ao administrador {UAI ? 'do grupo' : 'da sua empresa'}. Exemplo para testar: <code>{banco.contas.find((c) => c.tipo === (UAI ? 'parceiro' : 'cliente'))?.codigoConvite}</code></p>
      <form className="form-coluna" onSubmit={enviar}>
        <label className="campo">Código de convite<input value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value.toUpperCase() })} placeholder="ABC-1234" required /></label>
        <label className="campo">Seu nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required /></label>
        <label className="campo">Seu e-mail<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit">Pedir para entrar</button>
        <button type="button" className="texto" onClick={voltar}>‹ Voltar</button>
      </form>
    </>
  )
}
