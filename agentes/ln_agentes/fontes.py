"""Ler notícia de um endereço que o cliente cadastrou, sem abrir porta para dentro da nossa rede.

Só https. O endereço é resolvido uma vez, conferido, e a ligação é feita para aquele número: não dá para
trocar no meio do caminho. Redirecionamento passa pela mesma conferência. Arquivo grande ou com DTD é recusado.
"""
import datetime, email.utils, hashlib, html, http.client, ipaddress, re, socket, ssl, urllib.parse
from xml.etree import ElementTree

LIMITE = 2_000_000
NAVEGADOR = 'LN-Pesquisa/1.0 (leitor de RSS)'


class FonteRuim(Exception):
    pass


def numero_publico(host):
    try:
        numeros = {x[4][0] for x in socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)}
    except OSError:
        raise FonteRuim('endereço não encontrado') from None
    if not numeros or not all(ipaddress.ip_address(n).is_global for n in numeros):
        raise FonteRuim('endereço de rede interna')
    return sorted(numeros)[0]


class _Ligacao(http.client.HTTPSConnection):
    def __init__(self, host, numero, **k):
        super().__init__(host, **k)
        self._numero = numero

    def connect(self):
        self.sock = self._context.wrap_socket(socket.create_connection((self._numero, 443), self.timeout), server_hostname=self.host)


def baixar(endereco, saltos=3):
    p = urllib.parse.urlsplit(endereco)
    if p.scheme != 'https' or not p.hostname or p.port not in (None, 443) or p.username:
        raise FonteRuim('só vale endereço https comum')
    c = _Ligacao(p.hostname, numero_publico(p.hostname), timeout=10, context=ssl.create_default_context())
    try:
        c.request('GET', (p.path or '/') + (f'?{p.query}' if p.query else ''), headers={'User-Agent': NAVEGADOR, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml'})
        r = c.getresponse()
        if r.status in (301, 302, 303, 307, 308):
            if not saltos: raise FonteRuim('redireciona demais')
            return baixar(urllib.parse.urljoin(endereco, r.getheader('Location', '')), saltos - 1)
        if r.status != 200: raise FonteRuim(f'respondeu {r.status}')
        dados = r.read(LIMITE + 1)
        if len(dados) > LIMITE: raise FonteRuim('arquivo grande demais')
        return dados
    except (OSError, http.client.HTTPException) as e:
        raise FonteRuim(f'não respondeu ({type(e).__name__})') from None
    finally:
        c.close()


def sem_marcas(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', html.unescape(t or '')))).strip()


def _quando(t):
    for ler in (email.utils.parsedate_to_datetime, lambda x: datetime.datetime.fromisoformat(x.replace('Z', '+00:00'))):
        try:
            d = ler(t.strip())
            return d if d.tzinfo else d.replace(tzinfo=datetime.timezone.utc)
        except (ValueError, TypeError, AttributeError):
            pass
    return None


def entender(dados):
    """RSS ou Atom -> [{id, titulo, resumo, endereco, quando}]"""
    if b'<!DOCTYPE' in dados[:4000].upper() or b'<!ENTITY' in dados.upper():
        raise FonteRuim('arquivo com DTD')
    try:
        raiz = ElementTree.fromstring(dados)
    except ElementTree.ParseError:
        raise FonteRuim('não é um RSS') from None
    nome = lambda e: e.tag.rsplit('}', 1)[-1]
    itens = []
    for e in raiz.iter():
        if nome(e) not in ('item', 'entry'): continue
        campo = lambda *l: next((x for n in l for x in e if nome(x) == n), None)
        texto = lambda *l: (lambda x: '' if x is None else ''.join(x.itertext()))(campo(*l))
        link = next((x.get('href') or (x.text or '') for x in e if nome(x) == 'link' and x.get('rel', 'alternate') == 'alternate'), '').strip()
        titulo = sem_marcas(texto('title'))[:300]
        if not titulo or not link.startswith('https://'): continue
        itens.append({'id': codigo(link), 'titulo': titulo, 'resumo': sem_marcas(texto('description', 'summary', 'content'))[:1500], 'endereco': link, 'quando': _quando(texto('pubDate', 'published', 'updated', 'date'))})
    return itens


def codigo(link):
    """O mesmo endereço, com ou sem os rabichos de propaganda, é a mesma notícia."""
    p = urllib.parse.urlsplit(link)
    resto = [(k, v) for k, v in urllib.parse.parse_qsl(p.query) if not re.match(r'utm_|fbclid|gclid|ref$', k)]
    return hashlib.sha256(f"{p.hostname}{p.path.rstrip('/')}?{urllib.parse.urlencode(sorted(resto))}".encode()).hexdigest()[:24]


def ler(endereco):
    return entender(baixar(endereco))
