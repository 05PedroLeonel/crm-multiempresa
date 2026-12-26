import { UAI } from '../data/edicao'
import { useState } from 'react'
import { useAcesso, useDados, efetivoDe } from '../lib/store'
import { contarAcessos } from '../lib/acessos'
import { Aviso, Cabecalho, Indicador, Painel } from '../components/ui'
import { COR_EQUIPE_HEX, dataHora } from '../lib/formato'
import { equipeDeAcesso, nomeEquipe } from '../lib/areas'
import { EMPRESA_PRINCIPAL } from '../data/seed'
import type { Banco, Configuracoes } from '../types'

type Politicas = Configuracoes['politicas']

const DIA = 86400000

export function RegrasSeguranca() {
  const { banco, alterar } = useDados()
  const acesso = useAcesso()
  const pode = acesso.pode('configuracoes', 'editar')
  const [p, setP] = useState<Politicas>(banco.config.politicas)
  const mudou = JSON.stringify(p) !== JSON.stringify(banco.config.politicas)
  const internos = banco.membros.filter((m) => m.tipo === 'interno')
  const ativos = internos.filter((m) => m.status === 'ativo')
  const admins = ativos.filter((m) => m.admin)
  const inativos = ativos.filter((m) => m.ultimoAcesso && Date.now() - new Date(m.ultimoAcesso).getTime() > p.bloquearAposInatividadeDias * DIA)
  const foraDominio = ativos.filter((m) => p.dominioInterno && !m.email.toLowerCase().endsWith('@' + p.dominioInterno.toLowerCase()))
  const individuais = ativos.filter((m) => !m.admin && contarAcessos(m.acessos).apps + contarAcessos(m.acessos).tabelas > 0)
  const amplos = ativos.filter((m) => !m.admin && contarAcessos(efetivoDe(banco, m)).apps >= 5)
  const semGente = banco.equipes.filter((e) => e.fila && !ativos.some((m) => m.equipes.includes(e.id)))
  const parados = internos.length - ativos.length
  const salvar = () => alterar((b) => ({ ...b, config: { ...b.config, politicas: p } }), 'Regras de segurança alteradas', resumoMudancas(banco, banco.config.politicas, p), EMPRESA_PRINCIPAL, 'acesso')
  const set = <K extends keyof Politicas>(k: K, v: Politicas[K]) => setP({ ...p, [k]: v })

  const riscos = [
    admins.length > 2 && { t: `${admins.length} administradores`, d: 'Quanto menos gente com acesso total, melhor. O ideal é 1 ou 2.' },
    inativos.length > 0 && { t: `${inativos.length} pessoa${inativos.length > 1 ? 's' : ''} sem entrar há mais de ${p.bloquearAposInatividadeDias} dias`, d: inativos.map((m) => m.nome).join(', ') },
    foraDominio.length > 0 && { t: `${foraDominio.length} usuário${foraDominio.length > 1 ? 's' : ''} interno${foraDominio.length > 1 ? 's' : ''} fora do domínio @${p.dominioInterno}`, d: foraDominio.map((m) => `${m.nome} (${m.email})`).join(', ') },
    individuais.length > 0 && { t: `${individuais.length} pessoa${individuais.length > 1 ? 's' : ''} com acesso individual`, d: `${individuais.map((m) => m.nome).join(', ')}. Acesso individual é exceção: revise se ainda faz sentido ou se deveria ser uma equipe.` },
    amplos.length > 0 && { t: `${amplos.length} pessoa${amplos.length > 1 ? 's' : ''} com 5 aplicativos ou mais sem ser administrador`, d: amplos.map((m) => m.nome).join(', ') },
    !equipeDeAcesso(banco) && { t: 'Ninguém está recebendo pedido de acesso', d: 'Nenhuma equipe tem o assunto “Acesso a sistema” na fila. Coloque em Equipes → Fila e envio.' },
    semGente.length > 0 && { t: `${semGente.length === 1 ? 'Uma equipe recebe' : `${semGente.length} equipes recebem`} ocorrência e não ${semGente.length === 1 ? 'tem' : 'têm'} ninguém`, d: `${semGente.map((e) => e.nome).join(', ')}. O que cair nessa fila fica sem resposta: coloque alguém na equipe ou tire a fila dela.` },
    !p.doisFatores && { t: 'Verificação em duas etapas desligada', d: 'Sem ela, uma senha vazada abre o CRM inteiro.' },
  ].filter(Boolean) as { t: string; d: string }[]

  const ultimaRevisao = banco.auditoria.find((a) => a.acao === 'Revisão de acessos concluída')

  return (
    <>
      <Cabecalho titulo="Regras de segurança" sub="Valem para toda a equipe da LN. Clientes seguem as regras do portal." acoes={pode && <button onClick={salvar} disabled={!mudou}>Salvar regras</button>} />
      <div className="grade-indicadores">
        <Indicador rotulo="Usuários internos ativos" valor={String(ativos.length)} detalhe={parados === 1 ? '1 pendente ou bloqueado' : `${parados} pendentes ou bloqueados`} />
        <Indicador rotulo="Administradores" valor={String(admins.length)} tom={admins.length > 2 ? 'ruim' : 'bom'} />
        <Indicador rotulo="Pontos de atenção" valor={String(riscos.length)} tom={riscos.length ? 'ruim' : 'bom'} />
        <Indicador rotulo="Última revisão de acessos" valor={ultimaRevisao ? dataHora(ultimaRevisao.quando).split(' ')[0] : 'Nunca'} detalhe={`a cada ${p.revisaoAcessosMeses} meses`} />
      </div>
      <div className="duas-colunas alinhar-topo">
        <Painel titulo="Entrada e cadastro">
          <div className="lista-regras">
            <Regra titulo="Aprovar cadastro de quem trabalha na LN" texto="Quem escolhe “Trabalho na LN” só entra depois que alguém liberar. Desligado, a pessoa entra na hora, mas sem nenhum aplicativo.">
              <input type="checkbox" className="chave" checked={p.aprovacaoInterna} disabled={!pode} onChange={(e) => set('aprovacaoInterna', e.target.checked)} aria-label="Aprovar cadastro interno" />
            </Regra>
            <Regra titulo="Cliente novo cria a conta sozinho" texto="Pela página de entrada, em “Quero conhecer ou contratar”. Desligado, só entra quem receber o código da empresa.">
              <input type="checkbox" className="chave" checked={p.cadastroAberto !== false} disabled={!pode} onChange={(e) => set('cadastroAberto', e.target.checked)} aria-label="Cadastro de cliente aberto" />
            </Regra>
            <Regra titulo="Domínio do e-mail da empresa" texto="Só e-mails deste domínio se cadastram como equipe interna. Vazio, qualquer e-mail pede para entrar.">
              <span className="com-prefixo"><span>@</span><input value={p.dominioInterno} disabled={!pode} onChange={(e) => set('dominioInterno', e.target.value.replace(/^@/, '').trim())} aria-label="Domínio interno" /></span>
            </Regra>
            <Regra titulo="Verificação em duas etapas" texto="Código do aplicativo autenticador além da senha. Obrigatória para quem tem acesso ao Financeiro ou ao Painel de Acessos.">
              <input type="checkbox" className="chave" checked={p.doisFatores} disabled={!pode} onChange={(e) => set('doisFatores', e.target.checked)} aria-label="Duas etapas" />
            </Regra>
          </div>
        </Painel>
        <Painel titulo="Sessão e inatividade">
          <div className="lista-regras">
            <Regra titulo="Pedir login de novo a cada" texto="Depois disso, a pessoa entra outra vez, mesmo sem ter saído.">
              <select value={p.sessaoDias} disabled={!pode} onChange={(e) => set('sessaoDias', Number(e.target.value))} aria-label="Duração da sessão">{[1, 7, 14, 30].map((d) => <option key={d} value={d}>{d} dia{d > 1 ? 's' : ''}</option>)}</select>
            </Regra>
            <Regra titulo="Bloquear quem não entra há" texto="Conta parada é porta aberta. A pessoa pede liberação de novo.">
              <select value={p.bloquearAposInatividadeDias} disabled={!pode} onChange={(e) => set('bloquearAposInatividadeDias', Number(e.target.value))} aria-label="Inatividade">{[30, 60, 90, 180].map((d) => <option key={d} value={d}>{d} dias</option>)}</select>
            </Regra>
            <Regra titulo="Revisar acessos a cada" texto="Um administrador confere equipe por equipe se cada pessoa ainda precisa do que tem.">
              <select value={p.revisaoAcessosMeses} disabled={!pode} onChange={(e) => set('revisaoAcessosMeses', Number(e.target.value))} aria-label="Revisão">{[1, 3, 6, 12].map((d) => <option key={d} value={d}>{d} {d > 1 ? 'meses' : 'mês'}</option>)}</select>
            </Regra>
          </div>
        </Painel>
      </div>
      <RegrasAgentes pode={pode} />
      <Painel titulo="Pedir ajuda">
        <p>Para estas equipes, qualquer colaborador da LN pode abrir ocorrência pela Central de ajuda, mesmo que a equipe dele não tenha outro acesso. As demais dependem do que está em Equipes → Fila e envio.</p>
        <div className="linha-tags">
          {banco.equipes.filter((e) => e.fila && e.fila.atende !== 'clientes').map((e) => {
            const ligado = p.ajudaPara.includes(e.id)
            return <button key={e.id} type="button" disabled={!pode} aria-pressed={ligado} className={`chip ${ligado ? 'ligado' : ''}`} style={ligado ? { borderColor: COR_EQUIPE_HEX[e.cor], color: COR_EQUIPE_HEX[e.cor] } : undefined} onClick={() => set('ajudaPara', ligado ? p.ajudaPara.filter((x) => x !== e.id) : [...p.ajudaPara, e.id])}>{ligado ? '✓ ' : ''}{e.nome}</button>
          })}
        </div>
        {p.ajudaPara.length === 0 && <p className="mini neg">Sem nenhuma marcada, quem não tem acesso não consegue nem pedir ajuda.</p>}
      </Painel>
      <Painel titulo="Pontos de atenção" acoes={pode && <button className="secundario" onClick={() => alterar((b) => b, 'Revisão de acessos concluída', `${ativos.length} usuários conferidos`, EMPRESA_PRINCIPAL, 'acesso')}>Marcar revisão como feita</button>}>
        {riscos.length === 0 ? <Aviso tom="ok">Tudo dentro das regras.</Aviso> : (
          <ul className="lista-riscos">{riscos.map((r) => <li key={r.t}><span className="marca-tom ambar" /><span className="linha-principal"><strong>{r.t}</strong><span className="mini">{r.d}</span></span></li>)}</ul>
        )}
      </Painel>
<Aviso>O que o servidor garante, mesmo se a tela tiver erro: a senha é guardada só como resumo, que não dá para desfazer. Cada pessoa recebe do banco só o que pode ver. O que um cliente grava passa por uma segunda tranca do próprio banco. Toda mudança, aceita ou barrada, fica na auditoria.</Aviso>
    </>
  )
}

// Valem para todos os agentes de todos os clientes
function RegrasAgentes({ pode }: { pode: boolean }) {
  const { banco, alterar } = useDados()
  const [f, setF] = useState(banco.config.agentes)
  const mudou = JSON.stringify(f) !== JSON.stringify(banco.config.agentes)
  const n = (k: 'limitePadrao' | 'horaSuporte' | 'horasPorChamado', passo = 1) => <input type="number" className="curto" min={0} step={passo} disabled={!pode} value={f[k]} aria-label={k} onChange={(e) => setF({ ...f, [k]: Math.max(0, Number(e.target.value)) })} />
  return (
    <Painel titulo="Agentes" acoes={pode && <button className="secundario" disabled={!mudou || !f.avisoIA.trim() || !(f.limitePadrao > 0)} onClick={() => alterar((b) => ({ ...b, config: { ...b.config, agentes: { ...f, guardaDias: b.config.agentes.guardaDias } } }), 'Regras dos agentes alteradas', `avisos em ${f.avisosFranquia.join('% e ')}%, limite padrão R$ ${f.limitePadrao}`, EMPRESA_PRINCIPAL, 'acesso')}>Salvar</button>}>
      <div className="lista-regras">
        <Regra titulo="Como o agente se apresenta" texto="Primeira frase de toda conversa. A pessoa precisa saber que fala com uma máquina e que pode pedir gente. {empresa} vira o nome da empresa."><textarea rows={2} disabled={!pode} value={f.avisoIA} aria-label="Apresentação" onChange={(e) => setF({ ...f, avisoIA: e.target.value })} /></Regra>
        {!UAI && <Regra titulo="Avisar sobre a franquia em" texto="O cliente e a LN são avisados nestes dois pontos."><span className="acoes-linha">{[0, 1].map((i) => <span key={i} className="acoes-linha"><input type="number" className="curto" min={10} max={200} disabled={!pode} value={f.avisosFranquia[i]} aria-label={`Aviso ${i + 1}`} onChange={(e) => setF({ ...f, avisosFranquia: f.avisosFranquia.map((x, j) => (j === i ? Number(e.target.value) : x)) as [number, number] })} />%</span>)}</span></Regra>}
        <Regra titulo="Limite de gasto de um agente novo (R$ em 30 dias)" texto="Chegou no limite, ele para sozinho e chama uma pessoa. Cada agente pode ter o seu.">{n('limitePadrao', 10)}</Regra>
        <Regra titulo="Hora de suporte (R$) e horas por chamado" texto="Entram na margem de cada cliente, no Financeiro."><span className="acoes-linha">{n('horaSuporte')}{n('horasPorChamado', 0.25)}</span></Regra>
      </div>
    </Painel>
  )
}

function Regra({ titulo, texto, children }: { titulo: string; texto: string; children: React.ReactNode }) {
  return <div className="regra"><div className="linha-principal"><strong>{titulo}</strong><span className="mini">{texto}</span></div><div className="regra-controle">{children}</div></div>
}

function resumoMudancas(banco: Banco, a: Politicas, b: Politicas) {
  const nomes: Record<keyof Politicas, string> = { aprovacaoInterna: 'aprovação de cadastro', dominioInterno: 'domínio', doisFatores: 'duas etapas', sessaoDias: 'sessão', bloquearAposInatividadeDias: 'inatividade', revisaoAcessosMeses: 'revisão', ajudaPara: 'pedir ajuda', cadastroAberto: 'cadastro de cliente pela página' }
  const texto = (v: Politicas[keyof Politicas]) => (Array.isArray(v) ? v.map((e) => nomeEquipe(banco, e)).join(' + ') || 'ninguém' : String(v))
  return (Object.keys(nomes) as (keyof Politicas)[]).filter((k) => texto(a[k]) !== texto(b[k])).map((k) => `${nomes[k]}: ${texto(a[k])} → ${texto(b[k])}`).join('; ') || 'sem mudanças'
}
