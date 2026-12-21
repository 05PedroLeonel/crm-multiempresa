import { useEffect, useState, type ReactElement } from 'react'
import { ProvedorDados, useDados } from './lib/store'
import { ehInterno, NOME_PAPEL, pode, type Acao } from './lib/permissoes'
import { NOME_TIPO } from './lib/formato'
import { EMPRESA_PRINCIPAL } from './data/seed'
import { PainelGeral, Contas, Contratos, Equipe, Permissoes } from './pages/Interno'
import { Catalogo, Agentes, Consumo, Chamados, AuditoriaPagina } from './pages/Compartilhado'
import { InicioCliente, Crm, Membros } from './pages/Cliente'

interface Rota {
  id: string
  nome: string
  acao?: Acao
  so?: 'interno' | 'cliente'
}

const ROTAS: Rota[] = [
  { id: 'painel', nome: 'Painel geral', acao: 'ver_painel_geral', so: 'interno' },
  { id: 'inicio', nome: 'Início', so: 'cliente' },
  { id: 'crm', nome: 'CRM', acao: 'usar_crm', so: 'cliente' },
  { id: 'contas', nome: 'Contas', acao: 'gerir_contas', so: 'interno' },
  { id: 'agentes', nome: 'Agentes', acao: 'ver_agentes' },
  { id: 'catalogo', nome: 'Catálogo e preços', acao: 'ver_catalogo' },
  { id: 'contratos', nome: 'Contratos', acao: 'ver_contratos', so: 'interno' },
  { id: 'consumo', nome: 'Consumo', acao: 'ver_consumo' },
  { id: 'chamados', nome: 'Chamados', acao: 'gerir_chamados', so: 'interno' },
  { id: 'chamados', nome: 'Chamados', acao: 'abrir_chamado', so: 'cliente' },
  { id: 'membros', nome: 'Membros', acao: 'gerir_membros', so: 'cliente' },
  { id: 'equipe', nome: 'Equipe interna', acao: 'gerir_equipe', so: 'interno' },
  { id: 'permissoes', nome: 'Quem pode o quê', so: 'interno' },
  { id: 'auditoria', nome: 'Auditoria', acao: 'ver_auditoria' },
]

function lerRota() {
  return window.location.hash.replace(/^#\/?/, '') || ''
}

function Entrada() {
  const { banco, entrar, reiniciar } = useDados()
  const contas = banco.contas
  return (
    <div className="entrada">
      <div className="entrada-caixa">
        <div className="marca grande">CRM <span>multiempresa</span></div>
        <p className="sub">Maquete para testar o fluxo. Dados de exemplo, sem login real e sem custo.</p>
        <p>Escolha com quem você quer entrar para ver o que cada pessoa enxerga:</p>
        {contas.map((c) => {
          const membros = banco.membros.filter((m) => m.contaId === c.id && m.ativo)
          if (!membros.length) return null
          return (
            <div key={c.id} className="grupo-perfis">
              <h3>{c.nome} <span className="mini">{NOME_TIPO[c.tipo]}</span></h3>
              <div className="perfis">
                {membros.map((m) => (
                  <button key={m.id} className={`perfil ${c.id === EMPRESA_PRINCIPAL ? 'interno' : 'cliente'}`} onClick={() => entrar(m.id)}>
                    <strong>{m.nome}</strong>
                    <span>{NOME_PAPEL[m.papel]}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
        <button className="texto" onClick={reiniciar}>Apagar alterações e voltar aos dados de exemplo</button>
      </div>
    </div>
  )
}

function Sistema() {
  const { usuario, banco, sair } = useDados()
  const [rota, setRota] = useState(lerRota())
  useEffect(() => {
    const ouvir = () => setRota(lerRota())
    window.addEventListener('hashchange', ouvir)
    return () => window.removeEventListener('hashchange', ouvir)
  }, [])

  if (!usuario) return <Entrada />

  const interno = ehInterno(usuario.papel)
  const menu = ROTAS.filter((r) => (!r.so || r.so === (interno ? 'interno' : 'cliente')) && (!r.acao || pode(usuario.papel, r.acao)))
  const atual = menu.find((r) => r.id === rota) ?? menu[0]
  const irPara = (id: string) => {
    window.location.hash = `/${id}`
  }
  const conta = banco.contas.find((c) => c.id === usuario.contaId)

  const paginas: Record<string, ReactElement> = {
    painel: <PainelGeral />,
    inicio: <InicioCliente />,
    crm: <Crm />,
    contas: <Contas />,
    agentes: <Agentes />,
    catalogo: <Catalogo irPara={irPara} />,
    contratos: <Contratos />,
    consumo: <Consumo />,
    chamados: <Chamados />,
    membros: <Membros />,
    equipe: <Equipe />,
    permissoes: <Permissoes />,
    auditoria: <AuditoriaPagina />,
  }

  return (
    <div className="sistema">
      <aside className={`lateral ${interno ? 'interno' : 'cliente'}`}>
        <div className="marca">CRM <span>multiempresa</span></div>
        <div className="quem">
          <strong>{usuario.nome}</strong>
          <span>{NOME_PAPEL[usuario.papel]}</span>
          <span className="conta-nome">{conta?.nome}</span>
        </div>
        <nav>
          {menu.map((r) => (
            <a key={r.id + r.nome} href={`#/${r.id}`} className={atual?.id === r.id ? 'ativo' : ''}>{r.nome}</a>
          ))}
        </nav>
        <button className="trocar" onClick={sair}>Trocar de perfil</button>
      </aside>
      <main className="conteudo">
        <div className="faixa-maquete">Maquete · dados de exemplo salvos só neste navegador · {interno ? 'visão da empresa principal' : 'visão do cliente'}</div>
        {atual ? paginas[atual.id] : null}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <ProvedorDados>
      <Sistema />
    </ProvedorDados>
  )
}
