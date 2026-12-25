"""A ligação com o CRM quando ele cai, demora ou recusa. Um servidor local faz o papel do CRM."""
import http.server, json, os, tempfile, threading, unittest
import falso  # noqa: F401
from ln_agentes.crm import CRM, Recusado, SemCRM


class Servidor(http.server.BaseHTTPRequestHandler):
    recebidos, roteiro = [], []

    def log_message(self, *a): pass

    def do_POST(self):
        self.recebidos.append((self.path.split('/')[-1], json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        status, corpo = self.roteiro.pop(0) if self.roteiro else (200, {'ok': True})
        self.send_response(status); self.end_headers(); self.wfile.write(json.dumps(corpo).encode())


class Ligacao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Servidor); threading.Thread(target=cls.s.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls): cls.s.shutdown(); cls.s.server_close()

    def setUp(self):
        Servidor.recebidos.clear(); Servidor.roteiro.clear(); self.hora = 1000.0

    def crm(self, chave='agt_live_a', guarda=':memory:'):
        c = CRM(f'http://127.0.0.1:{self.s.server_port}', 'publica', chave, guarda, (0, 0, 0), lambda: self.hora)
        self.addCleanup(c.banco.close)
        return c

    def cai(self, vezes): Servidor.roteiro[:] = [(503, {})] * vezes
    def nomes(self): return [f for f, _ in Servidor.recebidos]

    def test_tenta_de_novo_quando_cai_ou_pede_calma(self):
        Servidor.roteiro[:] = [(503, {}), (429, {}), (200, {'n': 1})]
        self.assertEqual(self.crm().chamar('x', _a=1), {'n': 1})
        self.assertEqual([d for _, d in Servidor.recebidos], [{'_chave': 'agt_live_a', '_a': 1}] * 3)

    def test_nao_insiste_no_que_foi_recusado(self):
        for status in (400, 401, 403, 409):
            Servidor.recebidos.clear(); Servidor.roteiro[:] = [(status, {'message': 'Não pode'})]
            with self.assertRaises(Recusado) as e: self.crm().chamar('x')
            self.assertEqual((e.exception.status, str(e.exception), len(Servidor.recebidos)), (status, 'Não pode', 1))

    def test_depois_de_cair_tenta_uma_vez_so_ate_voltar(self):
        c = self.crm(); self.cai(99)
        for quantos in (3, 4, 5):                       # três tentativas na primeira, uma em cada uma das outras
            with self.assertRaises(SemCRM): c.chamar('x')
            self.assertEqual(len(Servidor.recebidos), quantos)
        self.hora += 31
        with self.assertRaises(SemCRM): c.chamar('x')
        self.assertEqual(len(Servidor.recebidos), 8)
        self.cai(0); c.chamar('x'); Servidor.recebidos.clear(); self.cai(1); c.chamar('x')
        self.assertEqual(len(Servidor.recebidos), 2)    # voltou: insiste de novo

    def test_aviso_guardado_vai_depois_na_ordem(self):
        c = self.crm(); self.cai(99)
        for n in 'abc': self.assertIsNone(c.avisar('registrar_mensagem', n=n))
        self.assertFalse(c.mandar_guardados()); self.assertEqual(len(c.guardados()), 3)
        Servidor.recebidos.clear(); self.cai(0)
        self.assertTrue(c.mandar_guardados()); self.assertEqual([d['_aviso']['n'] for _, d in Servidor.recebidos], ['a', 'b', 'c']); self.assertEqual(c.guardados(), [])

    def test_se_cair_no_meio_para_ali_e_nao_perde_o_resto(self):
        c = self.crm(); self.cai(99)
        for n in 'abc': c.avisar('x', n=n)
        Servidor.roteiro[:] = [(200, {}), *[(503, {})] * 9]
        self.assertFalse(c.mandar_guardados()); self.assertEqual([json.loads(a)['n'] for _, _, a in c.guardados()], ['b', 'c'])

    def test_aviso_que_o_crm_recusa_sai_da_fila(self):
        c = self.crm(); self.cai(99); c.avisar('x', n=1); c.avisar('x', n=2)
        Servidor.roteiro[:] = [(409, {'message': 'Uma pessoa assumiu'}), (200, {})]
        self.assertTrue(c.mandar_guardados()); self.assertEqual(c.guardados(), [])

    def test_reiniciou_e_nada_se_perdeu_nem_se_misturou(self):
        with tempfile.TemporaryDirectory() as d:
            arquivo = os.path.join(d, 'avisos.db'); c = self.crm(guarda=arquivo); self.cai(99); c.avisar('x', n=1); c.banco.close()
            self.cai(0); outro = self.crm('agt_live_b', arquivo); self.assertEqual(outro.guardados(), [])
            c = self.crm(guarda=arquivo); self.assertEqual(len(c.guardados()), 1)
            self.assertNotIn(b'agt_live_a', open(arquivo, 'rb').read())      # a chave não fica no disco
            c.banco.close(); outro.banco.close()

    def test_autorizacao_vale_um_minuto_e_sem_crm_dez(self):
        c = self.crm(); Servidor.roteiro[:] = [(200, {'pode_responder': True, 'versao': 1}), (200, {'pode_responder': True, 'versao': 2})]
        self.assertEqual([c.situacao()['versao'] for _ in range(2)], [1, 1]); self.assertEqual(len(Servidor.recebidos), 1)
        self.hora += 61; self.assertEqual(c.situacao()['versao'], 2)
        self.cai(99); self.hora += 599; self.assertTrue(c.situacao()['pode_responder'])
        self.hora += 2; s = c.situacao(); self.assertEqual((s['pode_responder'], s['motivo']), (False, 'sem_crm'))
        self.cai(0); Servidor.roteiro[:] = [(200, {'pode_responder': True, 'versao': 3})]; self.assertTrue(c.situacao()['pode_responder'])

    def test_sem_nenhuma_autorizacao_nao_comeca(self):
        self.cai(99); self.assertFalse(self.crm().situacao()['pode_responder'])

    def test_pausa_que_vem_em_qualquer_resposta_vale_na_hora(self):
        c = self.crm(); Servidor.roteiro[:] = [(200, {'pode_responder': True, 'versao': 1, 'config': {}})]; c.situacao()
        c.aprender({'pode_responder': False, 'motivo': 'pausado_ln'}); s = c.situacao()
        self.assertEqual((s['pode_responder'], s['motivo'], s['config']), (False, 'pausado_ln', {}))
        c.aprender({'repetida': True}); c.aprender(None); self.assertFalse(c.situacao()['pode_responder'])


if __name__ == '__main__':
    unittest.main()
