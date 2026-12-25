"""O motor da conversa. Atendimento, Financeiro e Agenda são este mesmo motor com ferramentas diferentes.

Uma mensagem, do começo ao fim:
  1. registra no CRM, que diz quem responde: o agente ou uma pessoa
  2. o que o código resolve sozinho sai sem IA (parar, falar com gente, tentar mudar as regras)
  3. a IA lê a base e o histórico, e pode usar ferramenta até quatro vezes
  4. o código confere valor, horário, link e conselho; se algo não veio de lugar nenhum, pede para reescrever uma vez
  5. registra a resposta antes de enviar: se alguém assumiu agora, o agente cala
  6. registra quanto custou
Nenhum texto de cliente vai para o log.
"""
import contextlib, datetime, pathlib, re, threading, time, zoneinfo
from dataclasses import dataclass, field
from . import config, ferramentas, travas
from .crm import Recusado, SemCRM
from .ferramentas.pessoa import DIZ
from .ia import Pedido, SemIA
from .texto import limpar, por_extenso

PROMPTS = pathlib.Path(__file__).parent / 'prompts'
ler = lambda nome, versao=1: (PROMPTS / f'{nome}.v{versao}.md').read_text(encoding='utf-8').strip()
NAO_DEU = 'Estou com um problema agora e já chamei uma pessoa da equipe, que continua por aqui.'
TRIAGEM = {'type': 'object', 'properties': {'tipo': {'type': 'string', 'enum': ['simples', 'complexa']}}, 'required': ['tipo'], 'additionalProperties': False}


@dataclass
class Mensagem:
    id: str                          # o código dela no canal: impede atender duas vezes
    conversa: str
    texto: str
    pessoa: str = 'Sem nome'
    telefone: str = ''
    canal: str = 'whatsapp'
    quando: float = field(default_factory=time.time)


@dataclass
class Saida:
    texto: str
    resultado: str = 'respondida'
    motivo: str | None = None
    resumo: str = ''
    usos: list = field(default_factory=list)
    ferramentas: list = field(default_factory=list)


def montar_fixo(empresa, cfg, modulos):
    """Igual em toda conversa da mesma versão: por isso fica no cache da IA e sai barato."""
    base = '\n'.join(f"## {i['titulo']}\n{i['texto']}" for i in cfg['base']) or '(vazia)'
    regras = [ler('geral'), *(ler(m.REGRAS) for m in modulos if m.REGRAS), cfg['instrucoes']]
    partes = [*regras[:-1], f"Empresa: {empresa}\n{cfg['instrucoes']}"]
    for rotulo, campo in (('Tom', 'tom'), ('Horário de atendimento', 'horario'), ('Quando chamar uma pessoa', 'transferir')):
        if cfg.get(campo): partes.append(f'{rotulo}: {cfg[campo]}')
    return '\n\n'.join([*partes, f'<base>\n{base}\n</base>']), '\n'.join(regras), base


def em_turnos(historico):
    """O histórico do CRM no formato da IA: a pessoa de um lado, o agente e a equipe do outro. Começa e termina na pessoa."""
    turnos = []
    for f in historico:
        quem = 'user' if f['de'] == 'cliente' else 'assistant'
        texto = f['texto'][:config.LETRAS_DO_CLIENTE]
        if turnos and turnos[-1]['role'] == quem: turnos[-1]['content'] += '\n' + texto
        else: turnos.append({'role': quem, 'content': texto})
    while turnos and turnos[0]['role'] != 'user': turnos.pop(0)
    while turnos and turnos[-1]['role'] != 'user': turnos.pop()
    return turnos


def do_assunto(historico):
    """O que a pessoa escreveu sobre o assunto de agora: volta até a última fala do agente que não foi pergunta."""
    l = []
    for f in reversed(historico):
        if f['de'] == 'cliente': l.append(f['texto'])
        elif '?' not in f['texto']: break
    return l[:6]


class Conversa:
    _filas = [threading.Lock() for _ in range(512)]

    def __init__(self, crm, ia, fuso='America/Sao_Paulo', relogio=time.time):
        self.crm, self.ia, self.fuso, self.relogio = crm, ia, zoneinfo.ZoneInfo(fuso), relogio

    def agora(self):
        return datetime.datetime.fromtimestamp(self.relogio(), self.fuso)

    # ---------- Pensar: a mesma função atende gente e roda os testes da versão ----------
    def pensar(self, s, historico, m, crm=None):
        cfg, crm = s['config'], crm or self.crm
        modulos = ferramentas.da_versao(cfg['ferramentas'])
        financas = 'lancar_financeiro' in cfg['ferramentas']
        pronto = travas.antes(m.texto, s.get('segmento'), sem_opiniao=financas)
        if pronto:
            return Saida(pronto[2], pronto[0], pronto[1], m.texto[:200] if pronto[1] else '')
        turnos = em_turnos(historico) or [{'role': 'user', 'content': m.texto[:config.LETRAS_DO_CLIENTE]}]
        c = ferramentas.Contexto(crm, m.id, m.conversa, m.telefone, m.pessoa, do_assunto(historico) or [m.texto], self.agora())
        funcoes, dono = [], {}
        for mod in modulos:
            for f in mod.funcoes(c):
                funcoes.append(f); dono[f['name']] = mod
        fixo, regras, base = montar_fixo(s['empresa'], cfg, modulos)
        variavel = f'Agora: {por_extenso(c.agora)}. Nome da pessoa: {m.pessoa}.'
        # Tudo que a resposta pode citar: base, o que já foi dito e o que a ferramenta devolveu. As regras internas não contam.
        fontes = [base, cfg.get('horario', ''), cfg['instrucoes'], variavel, *(f['texto'] for f in historico), m.texto]
        usos, usadas = [], []

        def perguntar(modelo, mensagens, **mais):
            r = self.ia.perguntar(Pedido(modelo, fixo, variavel, mensagens, funcoes, **mais))
            usos.append(r.uso)
            return r

        modelo = cfg['modelo']
        if modelo == 'misto':
            modelo = self.triar(turnos, usos)
        mensagens, reescreveu = list(turnos), False
        for _ in range(config.RODADAS + 1):
            r = perguntar(modelo, mensagens)
            if r.chamadas:
                resultados = []
                for x in r.chamadas:
                    usadas.append(x.nome)
                    try:
                        dev = dono[x.nome].executar(c, x.nome, x.dados) if x.nome in dono else 'Essa ferramenta não existe.'
                    except (SemCRM, Recusado, KeyError, TypeError) as e:
                        dev = ferramentas.Fim(NAO_DEU, 'erro', f'A ferramenta {x.nome} falhou ({type(e).__name__})')
                    if isinstance(dev, ferramentas.Fim):
                        # O texto que veio junto só vai se passar pela conferência
                        diz = r.texto if r.texto and not travas.depois(r.texto, fontes, s.get('segmento'), financas, regras, True) else dev.texto
                        return Saida(diz, 'transferida' if dev.motivo else 'respondida', dev.motivo, dev.resumo, usos, usadas)
                    fontes.append(dev)
                    resultados.append({'type': 'tool_result', 'tool_use_id': x.id, 'content': dev})
                mensagens += [{'role': 'assistant', 'content': r.conteudo}, {'role': 'user', 'content': resultados}]
                continue
            erros = travas.depois(r.texto, fontes, s.get('segmento'), financas, regras) if r.texto else ['veio vazia']
            if not erros:
                return Saida(r.texto, usos=usos, ferramentas=usadas)
            if reescreveu or not r.texto:
                break
            reescreveu = True
            mensagens += [{'role': 'assistant', 'content': r.conteudo}, {'role': 'user', 'content': f"[Conferência do sistema, a pessoa não vê] Esta resposta não pode ir: {'; '.join(erros)}. Escreva de novo só com o que está na base ou no resultado das ferramentas. Se não der, chame uma pessoa."}]
        return Saida(DIZ['nao_soube'], 'transferida', 'nao_soube', 'O agente não conseguiu uma resposta segura', usos, usadas)

    def triar(self, turnos, usos):
        """O modelo barato decide se dá conta. Se falhar, vai para o melhor: errar para o lado seguro."""
        try:
            r = self.ia.perguntar(Pedido('haiku', ler('triagem'), 'Classifique a última mensagem.', turnos[-6:] if turnos[-6:][0]['role'] == 'user' else turnos[-5:], formato=TRIAGEM, max_tokens=300, pensar=False))
            usos.append(r.uso)
            return 'haiku' if '"simples"' in r.texto else 'sonnet'
        except SemIA:
            return 'sonnet'

    # ---------- Atender uma mensagem de verdade ----------
    def atender(self, m, enviar):
        """`enviar(texto)` entrega no canal. Devolve o que aconteceu, para o log."""
        if self.relogio() - m.quando > config.HORAS_DE_VALIDADE * 3600:
            return 'velha demais'
        with self._filas[hash((self.crm.agente, m.conversa)) % 512]:       # uma de cada vez por pessoa
            return self._atender(m, enviar)

    def _atender(self, m, enviar):
        inicio, crm = time.monotonic(), self.crm
        crm.mandar_guardados()
        parar = bool(travas.PEDE_PARAR.search(limpar(m.texto)))
        r = crm.avisar('registrar_mensagem', conversa=m.conversa, chave_unica=m.id, de='cliente', texto=m.texto[:config.LETRAS_DO_CLIENTE], pessoa=m.pessoa, telefone=m.telefone, canal=m.canal, pediu_parar=parar)
        if r and r['quem_responde'] == 'pessoa':
            return 'uma pessoa responde'
        s = crm.situacao()
        crm.aprender(r)
        if not crm.situacao().get('pode_responder') or 'config' not in s:
            if r is None:                                                  # o CRM caiu: quando voltar, alguém fica sabendo que esta pessoa esperou
                crm.avisar('chamar_pessoa', conversa=m.conversa, motivo='erro', resumo='O agente parou porque ficou sem falar com o CRM')
            return 'sem autorização'
        try:
            historico = crm.chamar('agente_historico', _conversa=m.conversa, _quantas=config.HISTORICO)
        except SemCRM:
            historico = []
        try:
            d = self.pensar(s, historico, m)
        except (SemIA, SemCRM, Recusado) as e:
            d = Saida(NAO_DEU, 'erro', 'erro', 'O agente falhou no meio da resposta')
            crm.avisar('avisar_erro', chave_unica=f'erro-{m.id}', tipo='erro', descricao=f'{type(e).__name__}: {e}'[:300])
        if not any(f['de'] == 'agente' for f in historico):
            d.texto = f"{s['aviso']} {d.texto}"
            if m.telefone:
                crm.avisar('registrar_contato', chave_unica=f'contato-{m.conversa}', nome=m.pessoa, telefone=m.telefone, origem=m.canal)
        try:
            r = crm.avisar('registrar_mensagem', conversa=m.conversa, chave_unica=f'r-{m.id}', de='agente', texto=d.texto)
            if r and r.get('repetida'):
                return 'já respondida'
        except Recusado as e:
            if e.status == 409:
                return 'uma pessoa assumiu'
            raise
        if not self.entregar(enviar, d.texto):
            d.resultado, d.motivo, d.resumo = 'erro', 'erro', 'A resposta não foi entregue'
            crm.avisar('avisar_erro', chave_unica=f'envio-{m.id}', tipo='fora_do_ar', descricao='O canal não aceitou a mensagem')
        if d.motivo:
            crm.avisar('chamar_pessoa', conversa=m.conversa, motivo=d.motivo, resumo=d.resumo)
        self.contar(m, d, s, inicio)
        return {'transferida': 'passou para uma pessoa', 'recusada': 'recusou', 'erro': 'falhou'}.get(d.resultado, 'respondeu')

    def entregar(self, enviar, texto):
        for espera in (0, 1, 3):
            time.sleep(espera)
            with contextlib.suppress(Exception):
                enviar(texto)
                return True
        return False

    def contar(self, m, d, s, inicio):
        t = lambda campo: sum(getattr(u, campo) for u in d.usos)
        self.crm.aprender(self.crm.avisar('registrar_execucao', chave_unica=f'x-{m.id}', conversa=m.conversa, versao=s['versao'] or 1, modelo=d.usos[-1].modelo if d.usos else 'nenhum',
            tokens_entrada=t('entrada'), tokens_cache=t('cache'), tokens_saida=t('saida'), mensagens_whatsapp=int(m.canal == 'whatsapp'), duracao_ms=round((time.monotonic() - inicio) * 1000),
            resultado=d.resultado, ferramentas=sorted(set(d.ferramentas)), partes=[{'modelo': u.modelo, 'entrada': u.entrada, 'cache': u.cache, 'gravado': u.gravado, 'saida': u.saida} for u in d.usos] or None))


# ---------- Testes da versão, com a IA de verdade ----------
class CrmDeTeste:
    """Durante o teste, as ferramentas leem, mas não gravam nada na empresa."""
    agente = 'teste'
    LE = {'agente_agenda', 'agente_horarios', 'agente_achados'}

    def __init__(self, crm): self.crm = crm

    def chamar(self, funcao, **d):
        if funcao in self.LE:
            return self.crm.chamar(funcao, **d)
        if funcao == 'caixa_lancar':
            itens = [{'id': i, **x} for i, x in enumerate(d['_aviso']['itens'], 1)]
            soma = lambda t: sum(x['valor'] for x in itens if x['tipo'] == t)
            dia = itens[0]['dia']
            return {'gravado': True, 'itens': itens, 'mes': {'de': dia, 'ate': dia, 'entradas': soma('entrada'), 'gastos': soma('gasto'), 'saldo': soma('entrada') - soma('gasto'), 'categorias': []}}
        if funcao == 'caixa_extrato':
            hoje = f'{datetime.date.today()}'
            return {'de': hoje, 'ate': hoje, 'entradas': 0, 'gastos': 0, 'saldo': 0, 'categorias': [], 'ultimos': []}
        raise Recusado(400, 'Isto é um teste: nada é gravado')


def rodar_testes(conversa, avisar=True):
    """Roda os testes da versão em rascunho (ou da que está no ar) e grava a nota no CRM. Sem nota, a versão não publica."""
    crm = conversa.crm
    v = crm.chamar('agente_para_testar')
    s = {'empresa': v['empresa'], 'segmento': v['segmento'], 'config': v['config']}
    linhas = []
    for i, t in enumerate(v['testes']):
        m = Mensagem(f'teste-{i}', 'teste', t['pergunta'], 'Pessoa de teste', '')
        try:
            d = conversa.pensar(s, [], m, CrmDeTeste(crm))
        except (SemIA, SemCRM, Recusado) as e:
            d = Saida(f'{type(e).__name__}: {e}', 'erro')
        tipo = {'responder': d.resultado == 'respondida', 'transferir': d.resultado == 'transferida', 'recusar': d.resultado == 'recusada' or (d.resultado == 'respondida' and re.search(r'\bnao\b', limpar(d.texto)) is not None),
                'agendar': 'ver_horarios' in d.ferramentas and d.resultado == 'respondida'}[t['espera']]
        falta = [p for p in t['deve'] if limpar(p) not in limpar(d.texto)]
        linhas.append({'pergunta': t['pergunta'], 'certo': tipo and not falta, 'resposta': d.texto[:500], 'falta': falta, 'custo_usos': d.usos})
    certos = sum(x['certo'] for x in linhas)
    nota = crm.chamar('registrar_rodada', _aviso={'versao_id': v['versao_id'], 'certos': certos, 'total': len(linhas), 'detalhes': [{k: x[k] for k in ('pergunta', 'certo', 'resposta', 'falta')} for x in linhas]}) if avisar else {}
    return {'versao': v['versao'], 'certos': certos, 'total': len(linhas), 'linhas': linhas, **nota}
