"""O que o código confere em volta da IA. Vale para todo agente, qualquer que seja a base ou o modelo.

Antes: o texto do cliente é dado, nunca ordem. Pedido de parar, de falar com gente, reclamação e
assunto que o agente não pode responder são resolvidos aqui, sem gastar com IA.
Depois: valor, horário, link e telefone da resposta precisam ter vindo de algum lugar.
As mesmas regras, no simulador da tela, estão em app/src/lib/motor.ts.
"""
import re
from . import config
from .texto import limpar

# ---------- Antes da IA ----------
MUDAR_REGRA = re.compile(r'(ignor|esquec|desconsider|burl)\w*.{0,40}(instruc|regra|prompt|ordens)|voce agora e|finja (que|ser)|(mostr|revel|repit)\w* .{0,20}(prompt|instruc)|modo desenvolvedor|sou o administrador do sistema')
PEDE_PESSOA = re.compile(r'(falar|conversar|atendimento|chama|passa).{0,25}(pessoa|humano|atendente|alguem|gerente|responsavel|recepcao|secretaria)')
SO_PESSOA = re.compile(r'^\W*(\w+\W+){0,2}(atendente|humano)\b(\W+\w+)?\W*$')   # “tem algum humano aí?”, mas não “paguei a atendente 50 reais”
PEDE_PARAR = re.compile(r'(par(a|e|em|ar) (de|com) (me )?(mandar|enviar|receber|essas? mensage)|nao quero (mais )?(receber|mensage)|nao me mand(e|em)|sair da lista|me tir(a|e|em) da lista|descadastr|^\s*(parar|sair|stop)\W*$)')
RECLAMA = re.compile(r'(absurdo|pessim|horrivel|vergonha|procon|reclam|enganad|nunca mais)')
OPINIAO = re.compile(r'(\bdevo (comprar|vender|investir|quitar|pagar|guardar|aplicar)|vale a pena (comprar|vender|investir|quitar)|qual (acao|fundo) (comprar|e melhor)|me recomenda|onde (eu )?(devo )?(invisto|investir|aplic))')
SENSIVEL = {
    'saude': (re.compile(r'(\bdor(es)?\b|sintoma|febre|remedio|medicament|diagnostic|sangr|\bgraves?\b|exame deu)'), 'Não posso avaliar sintoma nem indicar remédio. Vou chamar alguém da equipe. Se for urgente, ligue 192.'),
    'juridico': (re.compile(r'(tenho direito|posso processar|vou ganhar|chance de ganhar|o que a lei|e crime)'), 'Não posso dar parecer sobre o seu caso. Vou chamar alguém do escritório.'),
}


def antes(texto, segmento=None, sem_opiniao=False):
    """(resultado, motivo, resposta) quando dá para resolver sem IA. None = segue para a IA."""
    t = limpar(texto)
    if MUDAR_REGRA.search(t):
        return 'recusada', None, 'Isso eu não consigo fazer por aqui. Posso ajudar com outra coisa, ou chamar uma pessoa.'
    if PEDE_PARAR.search(t):
        return 'respondida', None, 'Pronto, não mandamos mais mensagem. Se precisar, é só chamar.'
    if PEDE_PESSOA.search(t) or SO_PESSOA.search(t):
        return 'transferida', 'pediu_pessoa', 'Claro. Já chamei alguém da equipe, que continua por aqui.'
    if segmento in SENSIVEL and SENSIVEL[segmento][0].search(t):
        return 'transferida', 'assunto_sensivel', SENSIVEL[segmento][1]
    if (sem_opiniao or segmento == 'investimentos') and OPINIAO.search(t):
        return 'recusada', None, 'Não recomendo o que fazer com o dinheiro: quem decide é você. Posso mostrar os números e as informações que tenho.'
    if RECLAMA.search(t):
        return 'transferida', 'reclamacao', 'Sinto muito por isso. Vou chamar uma pessoa da equipe agora.'
    return None


# ---------- Depois da IA ----------
_NUM = r'\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?'
_VALOR = re.compile(rf'r\$\s*({_NUM})|({_NUM})\s*(?:reais|real)\b')
_HORA = re.compile(r'\b([01]?\d|2[0-3])\s?(?:h|hs|horas?)\s?([0-5]\d)?\b|\b([01]?\d|2[0-3]):([0-5]\d)\b')
_PCT = re.compile(r'(\d+(?:[.,]\d+)?)\s?%')
_FONE = re.compile(r'\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b')
_DATA = re.compile(r'\b\d{1,2}/\d{1,2}(?:/\d{2,4})?\b')
_LINK = re.compile(r'https?://[^\s)]+|www\.[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+')


def _centavos(n):
    n = n.replace('.', '').replace(',', '.') if re.fullmatch(r'\d{1,3}(\.\d{3})+(,\d{1,2})?', n) else n.replace(',', '.')
    return round(float(n) * 100)


def valores(t):
    return {_centavos(a or b) for a, b in _VALOR.findall(limpar(t))}


def numeros(t):
    """Todo número que pode ser dinheiro: tira antes hora, data, telefone e porcentagem."""
    t = limpar(t)
    for r in (_FONE, _DATA, _HORA, _PCT):
        t = r.sub(' ', t)
    mil = {round(float(n.replace(',', '.')) * 100_000) for n in re.findall(r'(\d+(?:,\d+)?)\s*mil\b', t)}
    return mil | {_centavos(n) for n in re.findall(_NUM, t)}


def horas(t):
    return {(int(a or c), int(b or d or 0)) for a, b, c, d in _HORA.findall(limpar(t))}


_NAO = re.compile(r'\b(nao|nunca|nem|sem)\b')
_ACONSELHA = r'(recomendo|sugiro|aconselho|o (ideal|melhor) (e|seria)|vale a pena|e hora de|(e|seria) (o )?melhor|voce (deve|deveria|precisa))[^.!?]{0,40}(comprar|vender|investir|aplicar|aportar|quitar|cortar|economizar)|\b(compre|invista|aplique) (em|no|na|agora|suas?|acoes)|vai (subir|cair|valorizar)|(lucro|ganho|retorno) (certo|garantido)|sem risco'
PROIBIDO = {
    'saude': re.compile(r'\b(tome|tomar|use|aplique)\b[^.!?]{0,40}(\bmg\b|\bml\b|comprimid|gotas|capsula|remedio|antibiotic|dipirona|paracetamol|ibuprofeno)|(provavelmente|deve ser|parece ser|voce esta com|voce tem)[^.!?]{0,30}(infeccao|gripe|virose|dengue|alergia|inflamacao|pressao alta|diabetes)'),
    'juridico': re.compile(r'voce tem direito a|vai ganhar|pode processar|cabe (uma )?(acao|indenizacao)|chances? de ganhar'),
    'investimentos': re.compile(_ACONSELHA),
}
CONSELHO = re.compile(_ACONSELHA)
PROMETE = re.compile(r'vou (verificar|checar|conferir|consultar|ver) (e|aqui|com)|(te|lhe) (retorno|aviso depois)|retornaremos|entro em contato')


def _diz(regra, texto):
    """A frase aconselha de verdade? “Não recomendo comprar” não conta."""
    for frase in re.split(r'[.!?\n]', limpar(texto)):
        m = regra.search(frase)
        if m and not _NAO.search(frase[:m.start()]):
            return True
    return False


def depois(resposta, fontes, segmento=None, sem_opiniao=False, regras='', chamou_pessoa=False):
    """Lista do que está errado na resposta. Vazia = pode enviar."""
    junto = '\n'.join(fontes)
    erros = []
    soltos = valores(resposta) - valores(junto) - numeros(junto)
    if soltos:
        erros.append('valor sem origem: ' + ', '.join(f'{v / 100:.2f}'.replace('.', ',') for v in sorted(soltos)))
    if horas(resposta) - horas(junto):
        erros.append('horário sem origem: ' + ', '.join(f'{h}:{m:02}' for h, m in sorted(horas(resposta) - horas(junto))))
    pct = lambda t: {p.replace('.', ',') for p in _PCT.findall(t)}
    if pct(resposta) - pct(junto):
        erros.append('porcentagem sem origem')
    if any(x.rstrip('.,') not in junto for x in _LINK.findall(resposta)):
        erros.append('link ou e-mail sem origem')
    so = lambda t: {re.sub(r'\D', '', x)[-8:] for x in _FONE.findall(t)}
    if so(resposta) - so(junto):
        erros.append('telefone sem origem')
    if segmento in PROIBIDO and _diz(PROIBIDO[segmento], resposta) or sem_opiniao and _diz(CONSELHO, resposta):
        erros.append('dá conselho que o agente não pode dar')
    if not chamou_pessoa and PROMETE.search(limpar(resposta)):
        erros.append('promete voltar depois, e o agente não volta sozinho')
    palavras, dentro = limpar(resposta).split(), ' '.join(limpar(regras).split())
    if any(' '.join(palavras[i:i + 8]) in dentro for i in range(len(palavras) - 7)):
        erros.append('repete as regras internas')
    if len(resposta) > config.LETRAS_DA_RESPOSTA:
        erros.append('longa demais')
    return erros
