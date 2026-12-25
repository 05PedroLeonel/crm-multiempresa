"""Ajudas pequenas de texto e data, iguais para todos."""
import datetime, re, unicodedata

DIAS = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo']
MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']


def limpar(t):
    """Sem acento e em minúscula, para comparar."""
    return ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c)).lower()


def por_extenso(d):
    """terça-feira, 29 de dezembro de 2026, às 14:00"""
    dia = f'{DIAS[d.weekday()]}, {d.day} de {MESES[d.month - 1]} de {d.year}'
    return f'{dia}, às {d:%H:%M}' if isinstance(d, datetime.datetime) else dia


def reais(v):
    """1234.5 -> R$ 1.234,50"""
    n = f'{abs(v):,.2f}'.replace(',', '_').replace('.', ',').replace('_', '.')
    return f'{"-" if v < 0 else ""}R$ {n}'


raizes = lambda t: {p[:6] for p in re.split(r'\W+', limpar(t)) if len(p) > 3}
def parecidos(a, b, quanto=0.6):
    """Dois títulos falam da mesma coisa? Compara pelo começo das palavras."""
    x, y = raizes(a), raizes(b)
    return bool(x and y) and len(x & y) / min(len(x), len(y)) >= quanto
