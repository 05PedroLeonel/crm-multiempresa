// A conta de quem está usando (senha, duas etapas, aparelhos) e o link de acesso que se manda para outra pessoa.
import { useCallback, useEffect, useState } from 'react'
import { useDados } from '../lib/store'
import { pedir } from '../lib/servidor'
import { dataHora } from '../lib/formato'
import { Aviso, Gaveta, Tag } from '../components/ui'
import { CampoSenha } from './EntradaReal'
import type { Membro } from '../types'

interface Conta { temSenha: boolean; doisFatores: boolean; senhaDe: string | null; aparelhos: { nome: string; entrou: string; visto: string; este: boolean }[] }

export function MinhaConta({ fechar }: { fechar: () => void }) {
  const { usuarioReal, banco } = useDados()
  const [c, setC] = useState<Conta | null>(null)
  const [f, setF] = useState({ atual: '', nova: '', desligar: '' })
  const [aba, setAba] = useState<'' | 'senha' | 'ligar' | 'desligar'>('')
  const [recado, setRecado] = useState<{ tom: 'ok' | 'alerta'; texto: string } | null>(null)
  const ler = useCallback(() => { pedir<Conta>('/api/conta').then(setC, (e: Error) => setRecado({ tom: 'alerta', texto: e.message })) }, [])
  useEffect(ler, [ler])
  const mandar = (caminho: string, corpo: object, certo: string) => pedir(caminho, corpo).then(() => { setRecado({ tom: 'ok', texto: certo }); setAba(''); setF({ atual: '', nova: '', desligar: '' }); ler() }, (e: Error) => setRecado({ tom: 'alerta', texto: e.message }))
  if (!usuarioReal) return null
  const exigida = usuarioReal.tipo === 'interno' && banco.config.politicas.doisFatores
  return (
    <Gaveta aberta titulo="Minha conta" sub={`${usuarioReal.nome} · ${usuarioReal.email}`} onFechar={fechar} largura={520}>
      {recado && <Aviso tom={recado.tom}>{recado.texto}</Aviso>}
      {c && !c.temSenha && <Aviso>Este é um perfil de exemplo, aberto com um clique. Ele não tem senha.</Aviso>}
      {c?.temSenha && (
        <>
          <h3>Senha</h3>
          {aba === 'senha' ? (
            <form className="form-coluna" onSubmit={(e) => { e.preventDefault(); void mandar('/api/conta/senha', { atual: f.atual, nova: f.nova }, 'Senha trocada. Os outros aparelhos precisam entrar de novo.') }}>
              <CampoSenha rotulo="Senha atual" valor={f.atual} onChange={(atual) => setF({ ...f, atual })} />
              <CampoSenha nova rotulo="Senha nova" valor={f.nova} onChange={(nova) => setF({ ...f, nova })} />
              <div className="form-linha"><button>Trocar senha</button><button type="button" className="texto" onClick={() => setAba('')}>Cancelar</button></div>
            </form>
          ) : <div className="linha-conta"><span>Trocada em {c.senhaDe ? dataHora(c.senhaDe) : '—'}</span><button className="secundario pequeno" onClick={() => setAba('senha')}>Trocar</button></div>}
          <h3>Verificação em duas etapas {c.doisFatores ? <Tag cor="verde">Ligada</Tag> : <Tag cor="ambar">Desligada</Tag>}</h3>
          {aba === 'ligar' ? <DuasEtapas ligou={() => { setRecado({ tom: 'ok', texto: 'Verificação em duas etapas ligada.' }); setAba(''); ler() }} />
            : aba === 'desligar' ? (
              <form className="form-coluna" onSubmit={(e) => { e.preventDefault(); void mandar('/api/conta/2f/desligar', { senha: f.desligar }, 'Verificação em duas etapas desligada.') }}>
                <CampoSenha rotulo="Confirme a senha" valor={f.desligar} onChange={(desligar) => setF({ ...f, desligar })} />
                <div className="form-linha"><button className="perigo">Desligar</button><button type="button" className="texto" onClick={() => setAba('')}>Cancelar</button></div>
              </form>
            ) : <div className="linha-conta"><span>{c.doisFatores ? 'Além da senha, o sistema pede o código do celular.' : 'Com ela, só a senha não basta para entrar na sua conta.'}</span>{c.doisFatores ? !exigida && <button className="secundario pequeno" onClick={() => setAba('desligar')}>Desligar</button> : <button className="pequeno" onClick={() => setAba('ligar')}>Ligar</button>}</div>}
        </>
      )}
      {c && c.aparelhos.length > 0 && (
        <>
          <h3>Onde a conta está aberta</h3>
          <ul className="lista-simples">{c.aparelhos.map((a, i) => <li key={i}><span className="linha-principal"><strong>{a.nome}{a.este && <Tag cor="verde">Este</Tag>}</strong><span className="mini">Entrou em {dataHora(a.entrou)}. Usado em {dataHora(a.visto)}.</span></span></li>)}</ul>
          {c.aparelhos.length > 1 && <button className="secundario" onClick={() => void mandar('/api/conta/sair-dos-outros', {}, 'Pronto. Só este aparelho continua aberto.')}>Sair dos outros aparelhos</button>}
        </>
      )}
    </Gaveta>
  )
}

export function DuasEtapas({ ligou }: { ligou: () => void }) {
  const [x, setX] = useState<{ segredo: string; tamanho: number; desenho: string; selo: string } | null>(null)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => { pedir<NonNullable<typeof x>>('/api/conta/2f/comecar', {}).then(setX, (e: Error) => setErro(e.message)) }, [])
  if (!x) return erro ? <p className="erro">{erro}</p> : <p className="sub">Preparando…</p>
  return (
    <form className="form-coluna" onSubmit={(e) => { e.preventDefault(); pedir('/api/conta/2f/ligar', { selo: x.selo, codigo }).then(ligou, (er: Error) => setErro(er.message)) }}>
      <ol className="passos">
        <li>No celular, instale um aplicativo autenticador (Google Authenticator ou Microsoft Authenticator).</li>
        <li>No aplicativo, toque em adicionar conta e aponte a câmera para este desenho.</li>
        <li>Escreva aqui o código de 6 números que apareceu.</li>
      </ol>
      <svg className="qr" viewBox={`-2 -2 ${x.tamanho + 4} ${x.tamanho + 4}`} role="img" aria-label="Código para o aplicativo autenticador"><rect x="-2" y="-2" width={x.tamanho + 4} height={x.tamanho + 4} fill="#fff" /><path d={x.desenho} fill="#111" /></svg>
      <details className="mini"><summary>Não consigo ler o desenho</summary>Digite este código no aplicativo: <code>{x.segredo.match(/.{4}/g)!.join(' ')}</code></details>
      <label className="campo">Código<input className="codigo" value={codigo} onChange={(e) => { setCodigo(e.target.value); setErro('') }} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button>Ligar</button>
    </form>
  )
}

/** Gera um link para a pessoa criar (ou refazer) a própria senha. Ninguém escolhe a senha de outra pessoa. */
export function LinkDeAcesso({ m }: { m: Membro }) {
  const { modo } = useDados()
  const [r, setR] = useState<{ link: string; venceEm: string } | null>(null)
  const [erro, setErro] = useState('')
  const [copiou, setCopiou] = useState(false)
  if (modo !== 'real' || m.status !== 'ativo') return null
  if (!r) return <span className="link-acesso"><button type="button" className="secundario pequeno" onClick={() => { setErro(''); pedir<{ link: string; venceEm: string }>('/api/acesso/criar', { membroId: m.id }).then(setR, (e: Error) => setErro(e.message)) }}>Gerar link de acesso</button>{erro && <span className="mini neg">{erro}</span>}</span>
  return (
    <div className="link-acesso aberto">
      <p>Mande este link só para {m.nome.split(' ')[0]}. Com ele, a pessoa cria a própria senha.</p>
      <span className="com-botao"><input readOnly value={r.link} aria-label="Link de acesso" onFocus={(e) => e.target.select()} /><button type="button" onClick={() => navigator.clipboard.writeText(r.link).then(() => setCopiou(true), () => {})}>{copiou ? 'Copiado' : 'Copiar'}</button></span>
      <p className="mini">Vale uma vez, até {dataHora(r.venceEm)}.</p>
    </div>
  )
}
