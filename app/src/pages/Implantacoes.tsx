// Implantação: do contrato assinado até o agente no ar e acompanhado, com aprovação do cliente.
import { useState } from 'react'
import { useAcesso, useDados } from '../lib/store'
import { data, dataHora } from '../lib/formato'
import { dia, diasAte } from '../lib/datas'
import { Aviso, Cabecalho, Gaveta, Tag } from '../components/ui'
import { andamentoPiloto, atrasada, colocarNoAr, nomeConta, NOME_MEDIDA, porqueNaoPublica, porqueNaoVaiAoAr, rascunhoDe } from '../lib/operacao'
import type { Banco, Implantacao } from '../types'

const ETAPAS: { id: Implantacao['etapa']; nome: string }[] = [
  { id: 'configurar', nome: 'Configurar' },
  { id: 'testar', nome: 'Testar' },
  { id: 'homologar', nome: 'Cliente homologa' },
  { id: 'publicado', nome: 'No ar' },
]

// Antes de mostrar para o cliente, a versão precisa passar nos testes
function porqueNaoPede(b: Banco, i: Implantacao): string | null {
  const a = b.agentes.find((x) => x.id === i.agenteId)
  const r = a && a.versao === 0 ? rascunhoDe(b, a) : undefined
  return a && r ? porqueNaoPublica(b, a, r) : null
}

export function Implantacoes({ abrirId }: { abrirId?: string } = {}) {
  const { banco } = useDados()
  const [aberta, setAberta] = useState<string | null>(abrirId ?? null)
  const lista = banco.implantacoes
  const imp = lista.find((i) => i.id === aberta)
  const nome = (id?: string) => banco.membros.find((m) => m.id === id)?.nome ?? 'sem responsável'
  return (
    <>
      <Cabecalho titulo="Implantações" sub="Do contrato assinado até o agente no ar, com checklist, prazo e aprovação do cliente" />
      <div className="quadro">
        {ETAPAS.map((e) => {
          const itens = lista.filter((i) => i.etapa === e.id).sort((a, b) => a.prazo.localeCompare(b.prazo))
          return (
            <div key={e.id} className="coluna-quadro">
              <div className="coluna-topo"><strong>{e.nome}</strong><span className="contagem">{itens.length}</span></div>
              {itens.map((i) => {
                const feitos = i.checklist.filter((c) => c.feito).length
                return (
                  <button key={i.id} className="cartao-quadro" onClick={() => setAberta(i.id)}>
                    <strong>{i.titulo}</strong>
                    <span className="mini">{nomeConta(banco, i.contaId)}</span>
                    <div className="uso-barra fina"><div style={{ width: `${(feitos / Math.max(1, i.checklist.length)) * 100}%` }} /></div>
                    <span className="mini">{feitos}/{i.checklist.length} itens · {nome(i.responsavelId)}</span>
                    <span className="linha-tags">
                      {i.etapa !== 'publicado' && <Tag cor={atrasada(i) ? 'vermelho' : 'cinza'}>{atrasada(i) ? `Atrasada ${-(diasAte(i.prazo) ?? 0)} ${diasAte(i.prazo) === -1 ? 'dia' : 'dias'}` : `Até ${data(i.prazo)}`}</Tag>}
                      {i.etapa === 'homologar' && <Tag cor={i.homologacao?.situacao === 'aprovada' ? 'verde' : i.homologacao?.situacao === 'ajustes' ? 'vermelho' : 'ambar'}>{i.homologacao?.situacao === 'aprovada' ? 'Cliente aprovou' : i.homologacao?.situacao === 'ajustes' ? 'Pediu ajustes' : 'Esperando o cliente'}</Tag>}
                      {i.piloto && !i.piloto.resultado && <Tag cor="roxo">Piloto</Tag>}
                    </span>
                  </button>
                )
              })}
              {itens.length === 0 && <span className="mini vazio-coluna">Nada aqui</span>}
            </div>
          )
        })}
      </div>
      {imp && <Detalhe i={imp} fechar={() => setAberta(null)} />}
    </>
  )
}

function Detalhe({ i, fechar }: { i: Implantacao; fechar: () => void }) {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const pode = acesso.pode('implantacoes', 'editar', i)
  const podem = acesso.pessoasPara('implantacoes', i)
  const agente = banco.agentes.find((a) => a.id === i.agenteId)
  const mudar = (m: Partial<Implantacao>, acao: string) => alterar((b) => ({ ...b, implantacoes: b.implantacoes.map((x) => (x.id === i.id ? { ...x, ...m } : x)) }), acao, i.titulo, i.contaId)
  const pedir = () => alterar((b) => ({
    ...b, implantacoes: b.implantacoes.map((x) => (x.id === i.id ? { ...x, etapa: 'homologar', homologacao: { situacao: 'pedida', quando: new Date().toISOString() } } : x)),
    agentes: b.agentes.map((a) => (a.id === i.agenteId && a.status === 'rascunho' ? { ...a, status: 'teste' } : a)),
  }), 'Pediu a aprovação do cliente', i.titulo, i.contaId, 'dados', ['agentes'])
  const naoPede = porqueNaoPede(banco, i), naoSobe = porqueNaoVaiAoAr(banco, i)
  const andamento = i.piloto ? andamentoPiloto(banco, i) : 0
  return (
    <Gaveta aberta titulo={i.titulo} sub={`${nomeConta(banco, i.contaId)} · aberta em ${data(i.criadaEm)}`} onFechar={fechar} largura={560}>
      <div className="form-linha">
        <label className="campo">Responsável<select disabled={podem.length === 0} value={i.responsavelId ?? ''} onChange={(e) => mudar({ responsavelId: e.target.value || undefined }, 'Responsável da implantação')}><option value="">Ninguém</option>{[...new Set([...podem, ...banco.membros.filter((m) => m.id === i.responsavelId)])].map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
        <label className="campo">Prazo<input type="date" disabled={!pode || i.etapa === 'publicado'} value={i.prazo} onChange={(e) => e.target.value && mudar({ prazo: e.target.value }, 'Prazo da implantação alterado')} /></label>
      </div>
      {atrasada(i) && <Aviso tom="alerta">Passou do prazo. Avise o cliente ou combine uma data nova.</Aviso>}
      {agente && acesso.temApp('ia') && <p className="espaco-topo"><a className="link" href={`#/ia/agentes/${agente.id}`}>Abrir o agente {agente.nome}</a></p>}

      <h3>Checklist</h3>
      <ul className="checklist">
        {i.checklist.map((c, k) => (
          <li key={c.item}><label><input type="checkbox" disabled={!pode || i.etapa === 'publicado'} checked={c.feito} onChange={() => mudar({ checklist: i.checklist.map((x, j) => (j === k ? { ...x, feito: !x.feito } : x)) }, c.feito ? 'Item reaberto' : 'Item concluído')} /> <span className={c.feito ? 'riscado' : ''}>{c.item}</span></label></li>
        ))}
      </ul>

      {i.homologacao && (
        <div className={`conselho largo ${i.homologacao.situacao === 'aprovada' ? 'bom' : i.homologacao.situacao === 'ajustes' ? 'ruim' : 'atencao'}`}>
          <strong>{i.homologacao.situacao === 'aprovada' ? `${i.homologacao.por} aprovou` : i.homologacao.situacao === 'ajustes' ? `${i.homologacao.por} pediu ajustes` : 'Esperando o cliente experimentar e aprovar'}</strong>
          <p>{i.homologacao.comentario ? `“${i.homologacao.comentario}”` : i.homologacao.situacao === 'pedida' ? `Ele recebeu o pedido em ${dataHora(i.homologacao.quando)}, no portal. Só o cliente aprova.` : dataHora(i.homologacao.quando)}</p>
        </div>
      )}
      {pode && i.etapa !== 'publicado' && (
        <div className="form-linha">
          {i.etapa === 'configurar' && <button onClick={() => mudar({ etapa: 'testar' }, 'Implantação: Testar')}>Avançar para Testar</button>}
          {i.etapa === 'testar' && <button disabled={!!naoPede} onClick={pedir}>Pedir aprovação do cliente</button>}
          {i.etapa === 'homologar' && i.homologacao?.situacao === 'ajustes' && <button className="secundario" disabled={!!naoPede} onClick={pedir}>Ajustes feitos: pedir de novo</button>}
          {i.etapa === 'homologar' && <button disabled={!!naoSobe} onClick={() => alterar((b) => colocarNoAr(b, i), 'Agente entrou no ar', i.titulo, i.contaId, 'dados', ['agentes', 'versoes'])}>Colocar no ar</button>}
          <span className="mini neg">{i.etapa === 'testar' ? naoPede : i.etapa === 'homologar' ? naoSobe : ''}</span>
        </div>
      )}

      {i.piloto && (
        <>
          <h3>Piloto</h3>
          <p>{i.piloto.meta}</p>
          <div className="uso"><div className="uso-texto"><span>{andamento} de {i.piloto.alvo} {NOME_MEDIDA[i.piloto.medida]}</span><span>até {data(i.piloto.fim)}</span></div><div className="uso-barra grossa"><div style={{ width: `${Math.min(100, (andamento / i.piloto.alvo) * 100)}%` }} className={andamento >= i.piloto.alvo ? 'completo' : ''} /></div></div>
          {i.piloto.resultado ? <p className="espaco-topo"><Tag cor={i.piloto.resultado === 'atingiu' ? 'verde' : 'vermelho'}>{i.piloto.resultado === 'atingiu' ? 'Bateu a meta' : 'Não bateu a meta'}</Tag></p>
            : pode && (andamento >= i.piloto.alvo || i.piloto.fim < dia(0)) && <div className="form-linha espaco-topo"><button onClick={() => mudar({ piloto: { ...i.piloto!, resultado: andamento >= i.piloto!.alvo ? 'atingiu' : 'nao_atingiu' } }, 'Piloto encerrado')}>Encerrar piloto</button><span className="mini">O comercial conversa com o cliente sobre continuar.</span></div>}
        </>
      )}
      {i.etapa === 'publicado' && i.acompanhamento && (
        <>
          <h3>Primeiros dias no ar</h3>
          <ul className="checklist">
            {i.acompanhamento.map((c, k) => {
              const vence = i.publicadaEm ? diasAte(i.publicadaEm)! + c.dia : 0
              return <li key={c.item}><label><input type="checkbox" disabled={!pode} checked={c.feito} onChange={() => mudar({ acompanhamento: i.acompanhamento!.map((x, j) => (j === k ? { ...x, feito: !x.feito } : x)) }, c.feito ? 'Acompanhamento reaberto' : 'Acompanhamento feito')} /> <span className={c.feito ? 'riscado' : ''}>Dia {c.dia}: {c.item}</span>{!c.feito && vence < 0 && <Tag cor="vermelho">Atrasado</Tag>}</label></li>
            })}
          </ul>
        </>
      )}
    </Gaveta>
  )
}
