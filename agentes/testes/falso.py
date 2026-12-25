"""Um CRM de mentira, na memória, para testar o agente sem internet. O banco de verdade é testado em supabase/testes/testar_agentes.py."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from ln_agentes.crm import Recusado  # noqa: E402

BASE = [{'titulo': 'Horário', 'texto': 'Atendemos de segunda a sexta, das 8h às 18h.'}, {'titulo': 'Consulta', 'texto': 'A consulta custa R$ 250,00 e dura 30 minutos.'}, {'titulo': 'Site', 'texto': 'https://clinica.exemplo e (31) 90000-1234'}]


class Falso:
    agente = 'falso'

    def __init__(self, ferramentas=('chamar_pessoa',), modelo='haiku', segmento=None, base=BASE, **respostas):
        self.s = {'pode_responder': True, 'motivo': None, 'versao': 2, 'empresa': 'Clínica Teste', 'segmento': segmento, 'canal': 'whatsapp', 'aviso': 'Oi! Sou o assistente virtual da Clínica Teste.',
                  'config': {'instrucoes': 'Você atende os clientes da clínica e tira dúvidas.', 'tom': 'Próximo', 'modelo': modelo, 'horario': 'Segunda a sexta, das 8h às 18h', 'transferir': 'Convênio', 'ferramentas': list(ferramentas), 'base': base}}
        self.falas, self.avisos, self.respostas, self.quem = [], [], respostas, 'agente'

    def situacao(self, nova=False): return self.s
    def aprender(self, r): pass
    def mandar_guardados(self): return True
    def avisar(self, funcao, **a): return self.chamar(funcao, _aviso=a)
    def feitos(self, funcao): return [d.get('_aviso', d) for f, d in self.avisos if f == funcao]

    def chamar(self, funcao, **d):
        self.avisos.append((funcao, d))
        r = self.respostas.get(funcao)
        if r is not None:
            r = r(d) if callable(r) else r
            if isinstance(r, Exception): raise r
            return r
        if funcao == 'agente_historico': return list(self.falas)
        if funcao == 'registrar_mensagem':
            a = d['_aviso']; repetida = any(f['chave'] == a['chave_unica'] for f in self.falas)
            if a['de'] == 'agente' and self.quem == 'pessoa': raise Recusado(409, 'Uma pessoa assumiu esta conversa')
            if not repetida: self.falas.append({'de': a['de'], 'texto': a['texto'], 'chave': a['chave_unica']})
            return {'quem_responde': self.quem, 'repetida': repetida, 'pode_responder': True}
        return {}
