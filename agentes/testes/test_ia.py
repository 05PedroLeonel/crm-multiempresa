"""A biblioteca de verdade da Anthropic falando com um servidor local que imita a API. Não gasta nada.

Confere o que vai no pedido e como a resposta é lida. Que a API aceita o pedido, só a API de verdade diz:
`python -m ln_agentes conversar exemplos/clinica.json`, com uma chave.
"""
import http.server, json, threading, unittest
import falso  # noqa: F401
from ln_agentes import config
from ln_agentes.ia import Claude, Pedido, SemIA, Uso, custo

try: import anthropic
except ImportError: anthropic = None

CONTEUDO = [{'type': 'thinking', 'thinking': '', 'signature': 'assinatura'}, {'type': 'text', 'text': 'Olá'}]
class Api(http.server.BaseHTTPRequestHandler):
    pedidos, fila = [], []
    def log_message(self, *a): pass
    def do_POST(self):
        Api.pedidos.append((self.path, json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        status, extra = Api.fila.pop(0) if Api.fila else (200, {})
        corpo = {'id': 'msg_1', 'type': 'message', 'role': 'assistant', 'model': 'x', 'content': CONTEUDO, 'stop_reason': 'end_turn', 'stop_sequence': None, 'usage': {'input_tokens': 100, 'cache_read_input_tokens': 900, 'cache_creation_input_tokens': 50, 'output_tokens': 20}, **extra}
        self.send_response(status); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(json.dumps(corpo).encode())


@unittest.skipUnless(anthropic, 'pip install anthropic')
class ComABiblioteca(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Api); threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        cls.ia = Claude(anthropic.Anthropic(api_key='de-mentira', base_url=f'http://127.0.0.1:{cls.s.server_port}', max_retries=1))
    @classmethod
    def tearDownClass(cls): cls.s.shutdown(); cls.s.server_close()
    def setUp(self): Api.pedidos.clear(); Api.fila.clear()

    def pedir(self, modelo='haiku', **k): return self.ia.perguntar(Pedido(modelo, 'regras', 'agora', [{'role': 'user', 'content': 'oi'}], **k))

    def test_pedido(self):
        r = self.pedir(ferramentas=[{'name': 'x', 'description': 'x', 'input_schema': {'type': 'object', 'properties': {}}}]); caminho, p = Api.pedidos[0]
        self.assertEqual((caminho, p['model'], p['output_config']), ('/v1/messages', 'claude-haiku-5-5', {'effort': 'low'})); self.assertEqual(p['system'][0], {'type': 'text', 'text': 'regras', 'cache_control': {'type': 'ephemeral'}}); self.assertNotIn('cache_control', p['system'][1])
        self.assertNotIn('tool_choice', p); self.assertNotIn('temperature', p); self.assertEqual((r.texto, vars(r.uso)), ('Olá', {'modelo': 'claude-haiku-5-5', 'entrada': 1050, 'cache': 900, 'gravado': 50, 'saida': 20}))

    def test_raciocinio(self):
        self.pedir(pensar=False); self.pedir('sonnet', pensar=False); self.assertEqual(Api.pedidos[0][1]['thinking'], {'type': 'disabled'}); self.assertNotIn('thinking', Api.pedidos[1][1])     # o melhor modelo não aceita desligar

    def test_campos(self):
        self.pedir(formato={'type': 'object'}); self.assertEqual(Api.pedidos[0][1]['output_config']['format'], {'type': 'json_schema', 'schema': {'type': 'object'}})

    def test_devolve_o_raciocinio_inteiro_com_a_ferramenta(self):
        Api.fila.append((200, {'content': [CONTEUDO[0], {'type': 'tool_use', 'id': 't1', 'name': 'x', 'input': {'a': 1}}], 'stop_reason': 'tool_use'})); r = self.pedir(); self.assertEqual((r.chamadas[0].nome, r.chamadas[0].dados), ('x', {'a': 1}))
        self.ia.perguntar(Pedido('haiku', 'r', 'v', [{'role': 'user', 'content': 'oi'}, {'role': 'assistant', 'content': r.conteudo}, {'role': 'user', 'content': [{'type': 'tool_result', 'tool_use_id': 't1', 'content': 'ok'}]}]))
        volta = Api.pedidos[1][1]['messages'][1]['content']; self.assertEqual((volta[0]['type'], volta[0]['signature'], volta[1]['id']), ('thinking', 'assinatura', 't1'))

    def test_quando_da_errado(self):
        for motivo in ('max_tokens', 'refusal', 'model_context_window_exceeded'):
            Api.fila.append((200, {'stop_reason': motivo}))
            with self.assertRaisesRegex(SemIA, motivo): self.pedir()
        Api.fila += [(500, {'type': 'error', 'error': {'type': 'api_error', 'message': 'segredo do cliente'}})] * 2
        with self.assertRaises(SemIA) as e: self.pedir()
        self.assertNotIn('segredo', str(e.exception)); n = len(Api.pedidos)
        with self.assertRaisesRegex(SemIA, 'grande demais'): self.ia.perguntar(Pedido('haiku', 'a' * (config.LETRAS_DO_PEDIDO + 1), '', []))
        self.assertEqual(len(Api.pedidos), n)


class Custo(unittest.TestCase):
    def test_conta(self): self.assertAlmostEqual(custo([Uso('claude-sonnet-5-6', 1_000_000, 0, 0, 0)], dolar=1), 2.0); self.assertAlmostEqual(custo([Uso('claude-haiku-5-5', 1_000_000, 500_000, 100_000, 1_000_000)], dolar=1), (500_000 + 25_000) * 0.1 / 1e6 + 0.005 + 0.5)


if __name__ == '__main__': unittest.main()
