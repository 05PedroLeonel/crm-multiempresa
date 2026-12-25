import datetime, json, unittest
from falso import Falso
from ln_agentes import fontes
from ln_agentes.ia import SemIA, Simulada
from ln_agentes.pesquisa import ANALISES_POR_DIA, TENTATIVAS, Pesquisa, dividir, interessa
from ln_agentes.ia import Uso

AGORA = 1798466400.0
def noticia(n, titulo, resumo='Texto da notícia com 24 horas.'): return {'id': f'n{n}', 'titulo': titulo, 'resumo': resumo, 'endereco': f'https://jornal.exemplo/{n}', 'quando': datetime.datetime.fromtimestamp(AGORA - 3600, datetime.timezone.utc)}
TITULOS = ['WhatsApp muda regra de mensagens fora da janela de 24 horas', 'WhatsApp altera regra para mensagem fora das 24 horas', 'Prefeitura abre linha de crédito para pequenos negócios', 'Campeonato regional começa no domingo']
def empresa(nome, temas, enderecos='https://a.exemplo/rss'):
    f = Falso(('chamar_pessoa', 'pesquisar_fontes'), base=[{'titulo': 'Temas', 'texto': temas}, {'titulo': 'Fontes', 'texto': enderecos}]); f.agente = nome; return f
def temas(*l): return json.dumps({'itens': [{'n': i, 'serve': bool(t), 'temas': t} for i, t in enumerate(l, 1)]})
def leitura(t='A regra das 24 horas mudou e pode mexer no custo dos lembretes.', c='alta'): return json.dumps({'leitura': t, 'confianca': c})


class Ciclo(unittest.TestCase):
    def pesquisa(self, *roteiro, titulos=TITULOS, relogio=lambda: AGORA):
        self.leituras = []
        def ler(e): self.leituras.append(e); return [noticia(i, t) for i, t in enumerate(titulos)]
        ia = Simulada(*roteiro); return Pesquisa(ia, ler=ler, relogio=relogio), ia

    def test_do_comeco_ao_fim_para_duas_empresas(self):
        a, b, c = empresa('a', 'WhatsApp; crédito'), empresa('b', 'whatsapp.'), empresa('c', 'agronegócio')
        p, ia = self.pesquisa(temas(['whatsapp', 'atendimento'], ['crédito', 'pequenos negócios'], []), leitura(), leitura('A linha pode ajudar quem precisa de caixa.', 'media'))
        r = p.ciclo([a, b, c])
        self.assertEqual({k: r[k] for k in ('lidas', 'novas', 'repetidas', 'explicadas', 'entregues')}, {'lidas': 4, 'novas': 3, 'repetidas': 1, 'explicadas': 2, 'entregues': 3})
        self.assertEqual(self.leituras, ['https://a.exemplo/rss'], 'a mesma fonte é lida uma vez só para todas')
        self.assertEqual([len(x.feitos('publicar_achado')) for x in (a, b, c)], [2, 1, 0]); self.assertEqual([p.modelo for p in ia.pedidos], ['haiku', 'sonnet', 'sonnet'])
        achado = b.feitos('publicar_achado')[0]; self.assertEqual([f['endereco'] for f in achado['fontes']], ['https://jornal.exemplo/0', 'https://jornal.exemplo/1'])
        # Rodar de novo não repete nada nem gasta de novo
        r = p.ciclo([a, b, c]); self.assertEqual((r['novas'], r['entregues'], len(ia.pedidos)), (0, 0, 3))
        # Empresa que chega depois recebe o que já foi explicado, sem gastar
        d = empresa('d', 'crédito'); p.ciclo([d]); self.assertEqual((len(d.feitos('publicar_achado')), len(ia.pedidos)), (1, 3))

    def test_custo_dividido_sem_sumir(self):
        a, b = empresa('a', 'whatsapp'), empresa('b', 'whatsapp'); p, _ = self.pesquisa(temas(['whatsapp'], [], []), leitura()); p.ciclo([a, b])
        xs = [e.feitos('registrar_execucao')[0] for e in (a, b)]; self.assertGreaterEqual(sum(x['tokens_entrada'] for x in xs), 2000 + 2000 // 3); self.assertEqual(xs[0]['tokens_entrada'], sum(p['entrada'] for p in xs[0]['partes']))
        for u in dividir([Uso('m', 10, 9, 1, 3)], 7): self.assertLessEqual(u['cache'] + u['gravado'], u['entrada'])

    def test_conselho_e_numero_inventado_nao_saem(self):
        a = empresa('a', 'whatsapp; crédito'); p, _ = self.pesquisa(temas(['whatsapp'], ['crédito'], []), leitura('É hora de comprar ações da empresa.'), leitura('A linha tem R$ 900 milhões.')); r = p.ciclo([a]); self.assertEqual((r['explicadas'], a.feitos('publicar_achado')), (0, []))

    def test_falha_fica_para_a_proxima_e_para_na_quinta(self):
        a = empresa('a', 'whatsapp'); p, ia = self.pesquisa(SemIA('x'), temas(['whatsapp'], [], []), SemIA('x'), leitura()); p.ciclo([a]); self.assertEqual(a.feitos('publicar_achado'), []); p.ciclo([a]); p.ciclo([a]); self.assertEqual(len(a.feitos('publicar_achado')), 1)
        p, ia = self.pesquisa(*[SemIA('x')] * TENTATIVAS); [p.ciclo([a]) for _ in range(TENTATIVAS + 2)]; self.assertEqual(len(ia.pedidos), TENTATIVAS)

    def test_limite_do_dia(self):
        n = ANALISES_POR_DIA + 5; dia = [AGORA]; titulos = [f'{i:06} {i + 1000:06} {i + 2000:06}' for i in range(n)]
        p, ia = self.pesquisa(*[temas(*[['whatsapp']] * k) for k in (10, 10, 5)], *[leitura('Importa.')] * n, titulos=titulos, relogio=lambda: dia[0]); a = empresa('a', 'whatsapp')
        self.assertEqual(p.ciclo([a])['explicadas'], ANALISES_POR_DIA); self.assertEqual(p.ciclo([a])['explicadas'], 0); dia[0] += 86400; self.assertEqual(p.ciclo([a])['explicadas'], 5)

    def test_fonte_ruim_nao_derruba_as_outras(self):
        a = empresa('a', 'whatsapp', 'https://ruim.exemplo/rss; https://a.exemplo/rss'); p, _ = self.pesquisa(temas(['whatsapp'], [], []), leitura()); boa = p.ler
        def ler(e):
            if 'ruim' in e: raise fontes.FonteRuim('respondeu 500')
            return boa(e)
        p.ler = ler; r = p.ciclo([a]); self.assertEqual((r['fontes_com_erro'], r['entregues'], len(a.feitos('avisar_erro'))), (['https://ruim.exemplo/rss'], 1, 1))

    def test_pausado_nao_recebe(self):
        a = empresa('a', 'whatsapp'); a.s = {**a.s, 'pode_responder': False}; p, ia = self.pesquisa(); r = p.ciclo([a]); self.assertEqual((r['lidas'], ia.pedidos), (0, []))

    def test_temas(self):
        for a, b, sim in [(['whatsapp'], ['WhatsApp Business'], True), (['crédito rural'], ['crédito'], True), (['ia'], ['Hungria'], False), (['futebol'], ['imposto'], False), ([], ['x'], False)]: self.assertEqual(interessa(a, b), sim, (a, b))


RSS = b'''<?xml version="1.0"?><rss version="2.0"><channel><title>Jornal</title>
<item><title>Um &amp;amp; dois</title><link>https://j.exemplo/a?utm_source=x</link><description>&lt;p&gt;Texto &lt;b&gt;forte&lt;/b&gt;&lt;/p&gt;</description><pubDate>Mon, 28 Dec 2026 10:00:00 -0300</pubDate></item>
<item><title>Sem https</title><link>http://j.exemplo/b</link></item><item><title></title><link>https://j.exemplo/c</link></item></channel></rss>'''
ATOM = b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom</title><link rel="self" href="https://x.exemplo/self"/><link href="https://x.exemplo/1"/><summary>Resumo</summary><updated>2026-12-28T10:00:00Z</updated></entry></feed>'


class Fontes(unittest.TestCase):
    def test_rss_e_atom(self):
        i, = fontes.entender(RSS); self.assertEqual((i['titulo'], i['resumo'], i['quando'].hour), ('Um & dois', 'Texto forte', 10))
        i, = fontes.entender(ATOM); self.assertEqual((i['titulo'], i['endereco'], i['resumo']), ('Atom', 'https://x.exemplo/1', 'Resumo'))
        self.assertEqual(fontes.codigo('https://j.exemplo/a?utm_source=x'), fontes.codigo('https://j.exemplo/a/')); self.assertNotEqual(fontes.codigo('https://j.exemplo/a?id=1'), fontes.codigo('https://j.exemplo/a?id=2'))

    def test_arquivo_perigoso(self):
        for d in (b'<!DOCTYPE lol [<!ENTITY a "x">]><rss/>', b'nada disso', b'<html><body>'):
            with self.assertRaises(fontes.FonteRuim): fontes.entender(d)

    def test_endereco_perigoso(self):
        for e in ('http://jornal.exemplo/rss', 'file:///etc/passwd', 'https://jornal.exemplo:8443/', 'https://usuario:senha@jornal.exemplo/', 'https:///x', 'ftp://x.exemplo'):
            with self.assertRaisesRegex(fontes.FonteRuim, 'https comum'): fontes.baixar(e)
        antes = fontes.socket.getaddrinfo
        try:
            for n in ('127.0.0.1', '10.0.0.5', '169.254.169.254', '192.168.0.1', '::1', 'fd00::1', '0.0.0.0'):
                fontes.socket.getaddrinfo = lambda *a, n=n, **k: [(0, 0, 0, '', ('93.184.215.14', 443)), (0, 0, 0, '', (n, 443))]
                with self.assertRaisesRegex(fontes.FonteRuim, 'rede interna'): fontes.baixar('https://parece-normal.exemplo/rss')
        finally: fontes.socket.getaddrinfo = antes


if __name__ == '__main__': unittest.main()
