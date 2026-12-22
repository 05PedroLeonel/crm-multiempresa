// Entrega de acesso: quem atende (Suporte Técnico) escolhe as equipes da pessoa ali mesmo, na ocorrência.
// A equipe é um pacote que um administrador já aprovou, por isso o suporte pode entregar sem ter aquele acesso.
// Trava: equipe protegida e administrador só outro administrador mexe, e ninguém muda o próprio acesso.
import { useState } from 'react'
import { useAcesso, useDados, novoId } from '../lib/store'
import { APPS, nivelDe } from '../lib/acessos'
import { assumir, emAberto, mudarChamado, recusar, resolver } from '../lib/chamados'
import { ehProtegida } from '../lib/regras'
import { nomeEquipe } from '../lib/areas'
import { Aviso } from '../components/ui'
import { COR_EQUIPE_HEX } from '../lib/formato'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import type { Banco, Chamado, Equipe, Membro } from '../types'

const lista = (nomes: string[]) => (nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`)

// Em uma linha, o que a equipe libera
function oQueLibera(e: Equipe) {
  const apps = e.acessos.apps.map((a) => APPS.find((x) => x.id === a)?.nome).filter((n): n is string => !!n)
  const mexe = Object.entries(e.acessos.tabelas).filter(([t]) => (['criar', 'editar', 'apagar'] as const).some((p) => nivelDe(e.acessos, t as never, p) > 1)).length
  return `${apps.length === 0 ? 'nenhum aplicativo' : `${apps.length === 1 ? '1 aplicativo' : `${apps.length} aplicativos`} (${apps.join(', ')})`} e ${mexe ? `deixa mudar dados de ${mexe === 1 ? '1 tabela' : `${mexe} tabelas`}` : 'só leitura'}`
}

export function EntregaAcesso({ membro, chamado, solto }: { membro: Membro; chamado?: Chamado; solto?: boolean }) {
  const { banco, alterar, usuario } = useDados()
  const acesso = useAcesso()
  const pendente = membro.status === 'pendente'
  const sugestao = pendente || !membro.equipes.length ? banco.equipes.filter((e) => membro.areaPedida && e.nome.toLowerCase().includes(membro.areaPedida.toLowerCase()) && acesso.podeEntregarEquipe(e)).map((e) => e.id) : membro.equipes
  const [escolha, setEscolha] = useState<string[] | null>(null)
  const sel = escolha ?? sugestao
  const nome = membro.nome.split(' ')[0]
  if (!acesso.pode('usuarios', 'atribuir')) return null
  const nao = acesso.porqueNaoMexe(membro) ?? (pendente && !acesso.pode('usuarios', 'criar') ? 'Você entrega acesso, mas não libera cadastro novo.' : null)
  const entra = sel.filter((e) => !membro.equipes.includes(e))
  const sai = membro.equipes.filter((e) => !sel.includes(e))
  const nomes = (ids: string[]) => lista(ids.map((e) => nomeEquipe(banco, e)))

  // Fecha a ocorrência junto, com um recado para quem pediu
  function fecharPedido(b: Banco, m: Partial<Chamado>, texto: string): Banco {
    if (!chamado || !usuario) return b
    const atual = b.chamados.find((c) => c.id === chamado.id) ?? chamado
    const dono = atual.responsavelId || !acesso.podeAssumir('chamados', atual) ? {} : assumir(atual, usuario)
    return { ...mudarChamado(b, chamado.id, { ...dono, ...m }), mensagens: [...b.mensagens, { id: novoId('ms'), chamadoId: chamado.id, autor: usuario.nome, tipo: 'resposta', texto, quando: new Date().toISOString() }] }
  }
  const pedido = chamado ? `, pela ${chamado.numero}` : ''

  function entregar() {
    const mudou = [entra.length && `entrou em ${nomes(entra)}`, sai.length && `saiu de ${nomes(sai)}`].filter(Boolean).join(' e ')
    alterar((b) => {
      const nb = { ...b, membros: b.membros.map((x) => (x.id === membro.id ? { ...x, status: 'ativo' as const, equipes: sel } : x)) }
      return chamado ? fecharPedido(nb, resolver(chamado), pendente ? `Cadastro liberado. Equipe: ${nomes(sel)}.` : `Pronto, ${nome}. Você ${mudou}. O acesso já está valendo.`) : nb
    }, pendente ? 'Cadastro liberado' : 'Acesso entregue', `${membro.nome} ${mudou}${pedido}`, EMPRESA_PRINCIPAL, 'acesso')
    setEscolha(null)
  }
  function negar() {
    alterar((b) => {
      const nb = { ...b, membros: b.membros.map((x) => (x.id === membro.id ? { ...x, status: 'bloqueado' as const } : x)) }
      return chamado ? fecharPedido(nb, recusar(chamado), 'Cadastro recusado.') : nb
    }, 'Cadastro recusado', `${membro.nome}${pedido}`, EMPRESA_PRINCIPAL, 'acesso')
  }

  return (
    <section className={solto ? 'entrega-acesso solta' : 'entrega-acesso'} aria-label={`Entregar acesso a ${membro.nome}`}>
      {!solto && <strong>{pendente ? `Liberar o cadastro de ${membro.nome}` : `Entregar acesso a ${membro.nome}`}</strong>}
      <p className="mini">{pendente ? 'Escolha as equipes e a pessoa já entra.' : membro.equipes.length ? `Hoje está em ${nomes(membro.equipes)}. Marque o que precisa a mais e desmarque o que não usa.` : 'Hoje não está em nenhuma equipe.'}</p>
      {nao ? <Aviso tom="alerta">{nao}</Aviso> : (
        <>
          <div className="linha-tags espaco">
            {banco.equipes.map((e) => {
              const ligado = sel.includes(e.id)
              const livre = acesso.podeEntregarEquipe(e)
              return (
                <button key={e.id} type="button" disabled={!livre} aria-pressed={ligado} className={`chip ${ligado ? 'ligado' : ''}`} title={livre ? `Libera ${oQueLibera(e)}` : ehProtegida(e) ? 'Equipe protegida: só um administrador coloca ou tira gente' : 'Você só entrega acesso das suas equipes'}
                  style={ligado ? { borderColor: COR_EQUIPE_HEX[e.cor], color: COR_EQUIPE_HEX[e.cor] } : undefined} onClick={() => setEscolha(ligado ? sel.filter((x) => x !== e.id) : [...sel, e.id])}>
                  {ligado ? '✓ ' : ''}{e.nome}{livre ? '' : ' 🔒'}
                </button>
              )
            })}
          </div>
          {entra.map((id) => { const e = banco.equipes.find((x) => x.id === id); return e && <p key={id} className="mini"><strong>{e.nome}</strong> libera {oQueLibera(e)}.</p> })}
          {sai.length > 0 && <p className="mini neg">Vai perder o que vem de {nomes(sai)}.</p>}
          <div className="form-linha">
            <button disabled={pendente ? sel.length === 0 : entra.length + sai.length === 0} onClick={entregar}>{pendente ? 'Liberar cadastro' : 'Entregar acesso'}{chamado && emAberto(chamado) ? ' e resolver' : ''}</button>
            {pendente && <button className="perigo" onClick={negar}>Recusar cadastro</button>}
            {!pendente && acesso.temApp('acessos') && acesso.nivel('usuarios', 'atribuir') === 3 && <a className="link" href={`#/acessos/usuarios/${membro.id}/individual`}>Precisa de um acesso só, sem a equipe inteira?</a>}
          </div>
        </>
      )}
    </section>
  )
}
