"""Passar para uma pessoa. Sempre ligada."""
from . import Fim, funcao, opcao, texto

REGRAS = ''
DIZ = {'nao_soube': 'Essa informação eu não tenho. Já chamei uma pessoa da equipe, que continua por aqui.', 'pediu_pessoa': 'Claro. Já chamei alguém da equipe, que continua por aqui.',
       'assunto_sensivel': 'Esse assunto precisa de uma pessoa da equipe. Já chamei alguém.', 'reclamacao': 'Sinto muito por isso. Já chamei uma pessoa da equipe.'}


def funcoes(c):
    return [funcao('chamar_pessoa', 'Passa a conversa para uma pessoa da equipe e encerra a sua vez. Use quando a resposta não está na base, quando a pessoa pedir ou quando o assunto for sensível.', {
        'motivo': opcao('Por que passar', *DIZ), 'resumo': texto('O que a pessoa quer, em uma frase, para quem vai assumir')})]


def executar(c, nome, d):
    return Fim(DIZ.get(d['motivo'], DIZ['nao_soube']), d['motivo'], d['resumo'][:500])
