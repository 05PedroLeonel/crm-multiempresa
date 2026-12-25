"""O ciclo do Agente de Pesquisa. Roda de tempos em tempos e serve todas as empresas de uma vez.

  1. lê as fontes que as empresas cadastraram na base ("Fontes"), cada endereço uma vez só
  2. tira o que já leu e o que é a mesma notícia em outro lugar, sem IA
  3. o modelo barato diz os temas, de dez em dez
  4. o código cruza com os temas de cada empresa ("Temas" na base): isso não custa nada
  5. o modelo melhor explica cada notícia uma vez só, para todas que ela interessa, até o limite do dia
  6. o código confere, e cada empresa recebe só o que é do tema dela, com a fonte
Sem novidade, silêncio. O que falhar fica para a próxima rodada. O custo é dividido entre quem recebeu.
"""
import datetime, json, re, sqlite3, time
from . import config, fontes, travas
from .conversa import ler as prompt
from .ia import Pedido, SemIA, Uso
from .crm import Recusado
from .texto import limpar, parecidos

LOTE = 10
ANALISES_POR_DIA = 20
TENTATIVAS = 5
DIAS = 3                                 # notícia mais velha que isso não entra
EXTRAIR = {'type': 'object', 'additionalProperties': False, 'required': ['itens'], 'properties': {'itens': {'type': 'array', 'items': {'type': 'object', 'additionalProperties': False, 'required': ['n', 'serve', 'temas'],
           'properties': {'n': {'type': 'integer'}, 'serve': {'type': 'boolean'}, 'temas': {'type': 'array', 'items': {'type': 'string'}}}}}}}
ANALISAR = {'type': 'object', 'additionalProperties': False, 'required': ['leitura', 'confianca'], 'properties': {'leitura': {'type': 'string'}, 'confianca': {'type': 'string', 'enum': ['alta', 'media', 'baixa']}}}


def da_base(cfg, titulo):
    """"Temas" e "Fontes" são dois assuntos da base do agente, separados por ponto e vírgula ou linha."""
    t = next((i['texto'] for i in cfg['base'] if limpar(i['titulo']).strip() == titulo), '')
    return [x.strip().rstrip('.') for x in re.split(r'[;\n]', t) if x.strip()]


def interessa(temas_da_noticia, temas_da_empresa):
    a, b = [limpar(t) for t in temas_da_noticia], [limpar(t) for t in temas_da_empresa]
    tem = lambda x, y: re.search(rf'\b{re.escape(x)}\b', y) is not None
    return any(tem(x, y) or tem(y, x) for x in a for y in b)


class Pesquisa:
    def __init__(self, ia, guarda=':memory:', ler=fontes.ler, relogio=time.time):
        self.ia, self.ler, self.relogio = ia, ler, relogio
        self.banco = sqlite3.connect(guarda)
        self.banco.row_factory = sqlite3.Row
        self.banco.execute("""create table if not exists noticias (id text primary key, titulo text, resumo text, endereco text, fonte text, achada real, estado text default 'nova',
            temas text default '[]', leitura text, confianca text, tentativas integer default 0, outras text default '[]', explicada text)""")
        self.banco.execute('create table if not exists entregas (noticia text, agente text, primary key (noticia, agente))')

    def mudar(self, id, **campos):
        with self.banco:
            self.banco.execute(f"update noticias set {', '.join(f'{k} = ?' for k in campos)} where id = ?", (*campos.values(), id))

    def ciclo(self, crms):
        conta = {'lidas': 0, 'novas': 0, 'repetidas': 0, 'explicadas': 0, 'entregues': 0, 'fontes_com_erro': []}
        quem = []
        for crm in crms:
            crm.mandar_guardados()
            s = crm.situacao(nova=True)
            if s.get('pode_responder') and 'config' in s and 'pesquisar_fontes' in s['config']['ferramentas']:
                quem.append((crm, s, da_base(s['config'], 'temas'), da_base(s['config'], 'fontes')))
        self.juntar({e for *_, f in quem for e in f}, quem, conta)
        self.entender()
        self.explicar(quem, conta)
        self.entregar(quem, conta)
        return conta

    # ---------- 1 e 2: ler e tirar o repetido ----------
    def juntar(self, enderecos, quem, conta):
        agora = self.relogio()
        for e in sorted(enderecos):
            try:
                itens = self.ler(e)
            except fontes.FonteRuim as erro:             # uma fonte ruim não derruba as outras
                conta['fontes_com_erro'].append(e)
                for crm, _, _, f in quem:
                    if e in f: crm.avisar('avisar_erro', chave_unica=f'fonte-{fontes.codigo(e)}-{datetime.date.fromtimestamp(agora)}', tipo='erro', descricao=f'A fonte {e} {erro}'[:300])
                continue
            conta['lidas'] += len(itens)
            for n in itens:
                if n['quando'] and agora - n['quando'].timestamp() > DIAS * 86400: continue
                if self.banco.execute('select 1 from noticias where id = ?', (n['id'],)).fetchone(): continue
                igual = next((x for x in self.banco.execute("select id, titulo, outras, endereco from noticias where achada > ? and estado <> 'repetida'", (agora - DIAS * 86400,)) if parecidos(x['titulo'], n['titulo'])), None)
                with self.banco:
                    self.banco.execute('insert into noticias (id, titulo, resumo, endereco, fonte, achada, estado) values (?, ?, ?, ?, ?, ?, ?)', (n['id'], n['titulo'], n['resumo'], n['endereco'], nome_da_fonte(n['endereco']), agora, 'repetida' if igual else 'nova'))
                if igual:
                    conta['repetidas'] += 1
                    self.mudar(igual['id'], outras=json.dumps([*json.loads(igual['outras']), n['endereco']][:3]))
                else: conta['novas'] += 1

    def pendentes(self, estado):
        return self.banco.execute('select * from noticias where estado = ? order by achada, id', (estado,)).fetchall()

    def falhou(self, n):
        self.mudar(n['id'], tentativas=n['tentativas'] + 1, **({'estado': 'parada'} if n['tentativas'] + 1 >= TENTATIVAS else {}))

    # ---------- 3: temas, de dez em dez ----------
    def entender(self):
        novas = self.pendentes('nova')
        for i in range(0, len(novas), LOTE):
            lote = novas[i:i + LOTE]
            texto = '\n\n'.join(f"<noticia n=\"{k}\">\n{n['titulo']}\n{n['resumo'][:600]}\n</noticia>" for k, n in enumerate(lote, 1))
            try:
                r = self.ia.perguntar(Pedido('haiku', prompt('extrair'), f'São {len(lote)} notícias.', [{'role': 'user', 'content': texto}], formato=EXTRAIR, max_tokens=2000, pensar=False))
                achou = {x['n']: x for x in json.loads(r.texto)['itens']}
            except (SemIA, ValueError, KeyError, TypeError):
                for n in lote: self.falhou(n)
                continue
            parte = dividir([r.uso], len(lote))
            for k, n in enumerate(lote, 1):
                x = achou.get(k)
                if not x: self.falhou(n); continue
                self.mudar(n['id'], estado='lida' if x['serve'] and x['temas'] else 'fora', temas=json.dumps(x['temas'][:5]), tentativas=0, explicada=json.dumps(parte))

    # ---------- 5: por que importa, uma vez por notícia ----------
    def explicar(self, quem, conta):
        hoje = str(datetime.date.fromtimestamp(self.relogio()))
        with self.banco: self.banco.execute('create table if not exists dias (dia text primary key, feitas integer)')
        feitas = (self.banco.execute('select feitas from dias where dia = ?', (hoje,)).fetchone() or [0])[0]
        for n in self.pendentes('lida'):
            if not any(interessa(json.loads(n['temas']), t) for _, _, t, _ in quem): continue
            if feitas >= ANALISES_POR_DIA: break                                # o resto fica para amanhã
            fonte = f"{n['titulo']}\n{n['resumo']}"
            try:
                r = self.ia.perguntar(Pedido('sonnet', prompt('analisar'), f"Fonte: {n['fonte']}.", [{'role': 'user', 'content': f'<noticia>\n{fonte}\n</noticia>'}], formato=ANALISAR, max_tokens=2000))
                feitas += 1
                with self.banco: self.banco.execute('insert into dias values (?, ?) on conflict (dia) do update set feitas = excluded.feitas', (hoje, feitas))
                x = json.loads(r.texto)
                leitura, confianca = x['leitura'].strip(), x['confianca']
            except (SemIA, ValueError, KeyError, TypeError, AttributeError):
                self.falhou(n); continue
            usos = [*json.loads(n['explicada'] or '[]'), vars(r.uso)]
            if not leitura or travas.depois(leitura, [fonte], 'investimentos'): # número inventado ou conselho: não publica
                self.mudar(n['id'], estado='recusada', explicada=json.dumps(usos)); continue
            self.mudar(n['id'], estado='pronta', leitura=leitura, confianca=confianca, tentativas=0, explicada=json.dumps(usos))
            conta['explicadas'] += 1

    # ---------- 6: cada empresa recebe o que é do tema dela ----------
    def entregar(self, quem, conta):
        for n in self.banco.execute("select * from noticias where estado = 'pronta' and achada > ? order by achada, id", (self.relogio() - DIAS * 86400,)).fetchall():
            temas = json.loads(n['temas'])
            vao = [(crm, s) for crm, s, t, _ in quem if interessa(temas, t) and not self.banco.execute('select 1 from entregas where noticia = ? and agente = ?', (n['id'], crm.agente)).fetchone()]
            primeira = not self.banco.execute('select 1 from entregas where noticia = ?', (n['id'],)).fetchone()
            usos = dividir([Uso(**u) for u in json.loads(n['explicada'])], len(vao)) if vao and primeira else []
            for crm, s in vao:
                fontes_ = [{'nome': nome_da_fonte(e), 'endereco': e} for e in [n['endereco'], *json.loads(n['outras'])]]
                try:
                    crm.avisar('publicar_achado', chave_unica=n['id'], titulo=n['titulo'], leitura=n['leitura'], temas=temas, fontes=fontes_, confianca=n['confianca'])
                    t = lambda campo: sum(u[campo] for u in usos)
                    crm.avisar('registrar_execucao', chave_unica=f"pesquisa-{n['id']}", versao=s['versao'] or 1, modelo=config.MODELOS['sonnet'], tokens_entrada=t('entrada'), tokens_cache=t('cache'), tokens_saida=t('saida'), mensagens_whatsapp=0,
                               duracao_ms=0, resultado='respondida', ferramentas=['pesquisar_fontes'], partes=[{k: u[k] for k in ('modelo', 'entrada', 'cache', 'gravado', 'saida')} for u in usos] or None)
                except Recusado:
                    continue                             # pausado no meio, ou chave trocada: tenta na próxima
                with self.banco: self.banco.execute('insert or ignore into entregas values (?, ?)', (n['id'], crm.agente))
                conta['entregues'] += 1


def nome_da_fonte(endereco):
    return re.sub(r'^www\.', '', fontes.urllib.parse.urlsplit(endereco).hostname or endereco)


def dividir(usos, n):
    """Cada um paga a sua parte. Arredonda para cima para nenhum token sumir da conta."""
    parte = lambda v: -(-v // n)
    return [{'modelo': u.modelo, 'entrada': parte(u.entrada), 'cache': min(parte(u.cache), parte(u.entrada)), 'gravado': min(parte(u.gravado), parte(u.entrada) - min(parte(u.cache), parte(u.entrada))), 'saida': parte(u.saida)} for u in usos]
