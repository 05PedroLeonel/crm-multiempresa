// Quem mais recebe os dados dos clientes e por quanto tempo guardamos (LGPD).
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { Aviso, Cabecalho, Gaveta, Painel, Segmentado, Tag } from '../components/ui'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import { UAI } from '../data/edicao'
import { dia } from '../lib/datas'
import type { Fornecedor } from '../types'

const VAZIO: Omit<Fornecedor, 'id'> = { nome: '', paraQue: '', dados: '', onde: '', situacao: 'previsto' }
const PRAZOS = [30, 90, 180, 365, 730]

export function Fornecedores() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const pode = acesso.pode('fornecedores', 'editar')
  const [aberto, setAberto] = useState<string | null>(null)
  const [f, setF] = useState(VAZIO)
  const guarda = banco.config.agentes.guardaDias
  const contas = banco.contas.filter((c) => (UAI || c.id !== EMPRESA_PRINCIPAL) && banco.agentes.some((a) => a.contaId === c.id))
  const vencidas = (contaId: string, dias: number) => banco.conversas.filter((c) => c.contaId === contaId && c.ultimaEm.slice(0, 10) < dia(dias)).length
  const abrir = (x?: Fornecedor) => { setF(x ? { nome: x.nome, paraQue: x.paraQue, dados: x.dados, onde: x.onde, situacao: x.situacao } : VAZIO); setAberto(x?.id ?? 'novo') }
  const salvar = () => {
    const foi = alterar((b) => ({ ...b, fornecedores: aberto === 'novo' ? [...b.fornecedores, { ...f, id: novoId('fo') }] : b.fornecedores.map((x) => (x.id === aberto ? { ...x, ...f } : x)) }), aberto === 'novo' ? 'Fornecedor incluído' : 'Fornecedor alterado', f.nome, EMPRESA_PRINCIPAL)
    if (foi) setAberto(null)
  }
  return (
    <>
      <Cabecalho titulo="Fornecedores e guarda de dados" sub="Quem recebe os dados dos clientes, o que recebe e por quanto tempo tudo fica guardado" acoes={pode && <button onClick={() => abrir()}>Incluir fornecedor</button>} />
      <Aviso>{UAI ? 'A LN decide sobre os dados dos assinantes (controladora) e responde por quem mais recebe. Esta lista vai na Política de privacidade e aparece no portal. É um exemplo: confira com o que a empresa usa de verdade.' : 'O cliente decide sobre os dados dele, e a LN trata em nome dele. Esta lista vai no Termo de tratamento de dados e aparece no portal. Nada foi contratado ainda: por isso tudo está como previsto.'}</Aviso>
      <Painel className="sem-padding rolagem">
        <table>
          <thead><tr><th>Fornecedor</th><th>Para quê</th><th>O que recebe</th><th>Onde fica</th><th>Situação</th></tr></thead>
          <tbody>{banco.fornecedores.map((x) => <tr key={x.id} className={pode ? 'clicavel' : ''} onClick={pode ? () => abrir(x) : undefined}><td><strong>{x.nome}</strong></td><td>{x.paraQue}</td><td>{x.dados}</td><td>{x.onde}</td><td><Tag cor={x.situacao === 'em_uso' ? 'verde' : 'cinza'}>{x.situacao === 'em_uso' ? 'Em uso' : 'Previsto'}</Tag></td></tr>)}</tbody>
        </table>
      </Painel>
      <Painel titulo="Por quanto tempo guardamos">
        <div className="form-coluna estreito espaco"><label className="campo">Padrão para conversas e execuções<select disabled={!pode} value={guarda} onChange={(e) => alterar((b) => ({ ...b, config: { ...b.config, agentes: { ...b.config.agentes, guardaDias: Number(e.target.value) } } }), 'Prazo de guarda alterado', `${e.target.value} dias`, EMPRESA_PRINCIPAL)}>{PRAZOS.map((p) => <option key={p} value={p}>{p} dias</option>)}</select></label></div>
        <table>
          <thead><tr><th>Cliente</th><th>Prazo</th><th>Vai ser apagado hoje</th></tr></thead>
          <tbody>{contas.map((c) => { const n = vencidas(c.id, c.guardaDias ?? guarda); return <tr key={c.id}><td>{c.nome}</td><td><select disabled={!pode} aria-label={`Prazo de ${c.nome}`} value={c.guardaDias ?? 0} onChange={(e) => alterar((b) => ({ ...b, contas: b.contas.map((x) => (x.id === c.id ? { ...x, guardaDias: Number(e.target.value) || undefined } : x)) }), 'Prazo de guarda do cliente alterado', `${c.nome}: ${Number(e.target.value) || guarda} dias`, c.id)}><option value={0}>Padrão ({guarda} dias)</option>{PRAZOS.map((p) => <option key={p} value={p}>{p} dias</option>)}</select></td><td>{n ? `${n} conversas` : 'Nada'}</td></tr> })}</tbody>
        </table>
        <p className="mini">No sistema real, uma tarefa diária apaga o que passou do prazo. Contrato, fatura e auditoria seguem a lei e ficam mais tempo.</p>
      </Painel>
      <Gaveta aberta={!!aberto} titulo={aberto === 'novo' ? 'Incluir fornecedor' : f.nome} onFechar={() => setAberto(null)}>
        <div className="form-coluna">
          <label className="campo">Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
          <label className="campo">Para que usamos<input value={f.paraQue} onChange={(e) => setF({ ...f, paraQue: e.target.value })} /></label>
          <label className="campo">Que dados recebe<input value={f.dados} onChange={(e) => setF({ ...f, dados: e.target.value })} /></label>
          <label className="campo">Onde ficam<input value={f.onde} onChange={(e) => setF({ ...f, onde: e.target.value })} /></label>
          <div className="campo">Situação<Segmentado rotulo="Situação" opcoes={[{ valor: 'previsto', nome: 'Previsto' }, { valor: 'em_uso', nome: 'Em uso' }]} valor={f.situacao} onChange={(v) => setF({ ...f, situacao: v })} /></div>
          <button disabled={!f.nome.trim() || !f.dados.trim()} onClick={salvar}>Salvar</button>
        </div>
      </Gaveta>
    </>
  )
}
