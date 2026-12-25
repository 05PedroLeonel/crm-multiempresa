"""Uso, dentro da pasta agentes/:

  python -m ln_agentes conversar exemplos/clinica.json   conversa no terminal, com a IA de verdade e sem CRM (gasta centavos)
  python -m ln_agentes ligacao                           confere a chave e a ligação com o CRM, sem gastar
  python -m ln_agentes testar                            roda os testes da versão e grava a nota no CRM
  python -m ln_agentes pesquisar                         um ciclo do Agente de Pesquisa

As chaves vêm do cofre de segredos: ANTHROPIC_API_KEY, CRM_URL, CRM_CHAVE_PUBLICA e CRM_CHAVE_AGENTE
(para vários agentes, uma por linha).
"""
import json, os, pathlib, sys
from .conversa import Conversa, Mensagem, rodar_testes
from .crm import CRM, Recusado, SemCRM
from .ia import Claude, SemIA, custo


def ligar():
    try:
        chaves = os.environ['CRM_CHAVE_AGENTE'].split()
        return [CRM(os.environ['CRM_URL'], os.environ['CRM_CHAVE_PUBLICA'], k, os.environ.get('LN_GUARDA', 'avisos.db')) for k in chaves]
    except KeyError as e:
        sys.exit(f'Falta {e.args[0]} nas variáveis de ambiente')


def conversar(arquivo):
    s = json.loads(pathlib.Path(arquivo).read_text(encoding='utf-8'))
    c, historico, total = Conversa(None, Claude()), [], 0
    c.crm = SemEmpresa()
    print(f"{s['empresa']}. Escreva como se fosse o cliente. Enter vazio sai.\n")
    while texto := input('Você: ').strip():
        historico.append({'de': 'cliente', 'texto': texto})
        try:
            d = c.pensar(s, historico, Mensagem(f'local-{len(historico)}', 'local', texto, 'Você', ''))
        except SemIA as e:
            print(f'       (a IA não respondeu: {e})'); historico.pop(); continue
        historico.append({'de': 'agente', 'texto': d.texto})
        total += custo(d.usos)
        print(f"Agente: {d.texto}\n        ({d.resultado}{', ' + d.motivo if d.motivo else ''}; até aqui, cerca de R$ {total:.4f})\n")


class SemEmpresa:
    """No terminal não há CRM: só dá para experimentar o que está na base."""
    agente = 'local'
    def chamar(self, funcao, **d): raise Recusado(400, 'Sem CRM, esta ferramenta não funciona no terminal')


def principal(args):
    try:
        match args:
            case ['conversar', arquivo]: conversar(arquivo)
            case ['ligacao']:
                for crm in ligar():
                    s = crm.chamar('agente_situacao')
                    print(f"{s['empresa']}: {'pode trabalhar' if s['pode_responder'] else 'parado (' + str(s['motivo']) + ')'}, versão {s['versao']}, {len(crm.guardados())} avisos esperando")
            case ['testar']:
                for crm in ligar():
                    r = rodar_testes(Conversa(crm, Claude()))
                    for x in r['linhas']: print('certo ' if x['certo'] else 'ERROU ', x['pergunta'], '->', x['resposta'][:120])
                    print(f"v{r['versao']}: {r['certos']} de {r['total']}.", 'Pode publicar.' if r['pode_publicar'] else r['motivo'])
            case ['pesquisar']:
                from .pesquisa import Pesquisa
                print(json.dumps(Pesquisa(Claude(), os.environ.get('LN_NOTICIAS', 'noticias.db')).ciclo(ligar()), ensure_ascii=False, indent=1))
            case _: print(__doc__)
    except Recusado as e: sys.exit(f'O CRM recusou ({e.status}): {e}')
    except SemCRM as e: sys.exit(str(e))


principal(sys.argv[1:])
