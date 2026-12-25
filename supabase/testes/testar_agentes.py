"""Os três agentes de verdade (pasta agentes/) ligados ao banco de verdade, com a IA simulada.

Confere o caixa, os achados, os testes da versão e o agente que a própria LN usa; depois liga o
serviço por HTTP e acompanha conversas inteiras. Não gasta nada.

Uso: python3 supabase/testes/testar_agentes.py <pasta-do-socket ou servidor> <porta>
"""
import concurrent.futures, datetime, os, time
from comum import *
sys.path.insert(0, str(AQUI.parents[1] / 'agentes'))
from ln_agentes import conversa as motor, pesquisa
from ln_agentes.conversa import Conversa, Mensagem, rodar_testes
from ln_agentes.crm import CRM, Recusado
from ln_agentes.ia import SemIA, Simulada

dono = lambda sql: rodar('crm_teste', sql)
motor.time.sleep = lambda s: None
agora = servidor("select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')")
HOJE = datetime.date.fromisoformat(agora)
dias = lambda n: str(HOJE + datetime.timedelta(days=n))

# ---------- Cenário ----------
dono(f"""insert into planos(id, grupo, nome, inclui, preco_mensal, respostas_incluidas, whatsapp, preco_excedente) values ('agente-whatsapp', 'Agentes', 'Agente WhatsApp', '', 397, 1000, true, 0.15);
insert into modelos_agente(id, nome, resumo, situacao, plano_id, implantacao, instrucoes, ferramentas, checklist, testes) values
 ('mo-financeiro', 'Agente Financeiro', 'Anota entradas e gastos', 'pronto', 'agente-whatsapp', 390, 'Você organiza as contas.', '{{chamar_pessoa,lancar_financeiro}}', '{{"Contrato"}}',
  '[{{"pergunta":"Gastei 45 no mercado hoje, no Pix","espera":"responder","deve":["45,00"]}},{{"pergunta":"Quero falar com uma pessoa","espera":"transferir"}},{{"pergunta":"Onde eu devo investir?","espera":"recusar"}}]')""")
CHAVE = {}
FERRAMENTAS = "{chamar_pessoa,consultar_agenda,marcar_horario,lancar_financeiro,pesquisar_fontes}"
for c, base in [('clinica', 'WhatsApp; crédito'), ('uai', 'WhatsApp')]:
    CHAVE[c] = 'agt_live_' + u('k-' + c).replace('-', '') + 'x'
    b = [{'titulo': 'Horário', 'texto': 'Atendemos das 8h às 18h.'}, {'titulo': 'Temas', 'texto': base}, {'titulo': 'Fontes', 'texto': 'https://jornal.exemplo/rss'}]
    dono(f"""insert into contratos(id, conta_id, tipo, plano_id, titulo, status, valor_mensal) values ('{u('an-' + c)}', '{u(c)}', 'anexo', 'agente-whatsapp', 'Anexo', 'assinado', 397);
    alter table agentes disable trigger regra;
    insert into agentes(id, conta_id, contrato_id, plano_id, nome, canal, status, versao, limite_gasto, chave_hash) values ('{u('ag-' + c)}', '{u(c)}', '{u('an-' + c)}', 'agente-whatsapp', 'Agente {c}', 'whatsapp', 'ativo', 1, 100, resumir_chave('{CHAVE[c]}'));
    alter table agentes enable trigger regra;
    insert into versoes_agente(conta_id, agente_id, numero, situacao, instrucoes, modelo, ferramentas, base, motivo, publicada_em) values ('{u(c)}', '{u('ag-' + c)}', 1, 'publicada', 'Você atende.', 'haiku', '{FERRAMENTAS}', {q(json.dumps(b))}, 'x', now());
    insert into agendas(conta_id, agente_id, folga_min, antecedencia_horas) values ('{u(c)}', '{u('ag-' + c)}', 0, 2);
    insert into servicos_agenda(id, conta_id, nome, duracao_min) values ('{u('sv-' + c)}', '{u(c)}', 'Consulta', 30);
    insert into profissionais_agenda(id, conta_id, nome) values ('{u('pf-' + c)}', '{u(c)}', 'Dra. {c}');
    insert into profissional_servicos values ('{u(c)}', '{u('pf-' + c)}', '{u('sv-' + c)}');
    insert into horarios_profissional(conta_id, profissional_id, dia, de, ate) select '{u(c)}', '{u('pf-' + c)}', d, '08:00', '18:00' from generate_series(0, 6) d;""")
K, KU = CHAVE['clinica'], CHAVE['uai']
PAULA = '55 31 98888-7777'

# ---------- 1. Caixa: quem pode, o que entra e quem soma ----------
item = lambda **k: {'tipo': 'gasto', 'valor': 45, 'categoria': 'mercado', 'descricao': '', 'forma': 'pix', 'dia': agora, **k}
lancar = lambda chave, itens, tel=PAULA, k=None, **m: chamar('caixa_lancar', k or K, {'telefone': tel, 'chave_unica': chave, 'itens': itens, **m})
x = lancar('a', [item()]); teste('Número que a empresa não liberou não mexe no caixa', str(x), 'não está liberado' in x.get('erro', ''))
barra('liberar número para o caixa', 'tati', f"insert into caixa_pessoas(conta_id, nome, telefone) values ('{u('clinica')}', 'Tati', '31900000000')")
barra('liberar número no caixa de um cliente', 'pedro', f"insert into caixa_pessoas(conta_id, nome, telefone) values ('{u('clinica')}', 'Pedro', '31900000000')")
x = como('paula', f"insert into caixa_pessoas(conta_id, nome, telefone, ve_extrato) values ('{u('clinica')}', 'Paula', '(31) 98888-7777', true), ('{u('clinica')}', 'Balcão', '31 97777-6666', false)"); teste('A administradora libera quem pode', x, not x.startswith('ERRO'))
barra('liberar o mesmo número duas vezes, escrito de outro jeito', 'paula', f"insert into caixa_pessoas(conta_id, nome, telefone) values ('{u('clinica')}', 'Outra', '+55 31 8888-7777')")
x = lancar('a', [item()]); teste('Anota, e o banco devolve o total do mês', str(x), x.get('gravado') and x['mes']['gastos'] == 45 and x['itens'][0]['categoria'] == 'Mercado')
x = lancar('a', [item()], tel='553188887777'); teste('O mesmo aviso de novo não conta duas vezes, nem com o número sem o nono dígito', str(x), x.get('repetido') and x['mes']['gastos'] == 45)
x = lancar('b', [item(categoria='MERCADO')]); teste('Um igual em outra mensagem: pergunta antes', str(x), x.get('gravado') is False and x['parecido']['valor'] == 45)
x = lancar('b', [item()], confirmado=True); teste('Confirmado que é outro: anota', str(x), x.get('gravado') and x['mes']['gastos'] == 90)
x = lancar('c', [item(tipo='entrada', valor=1200.5, categoria='Vendas'), item(valor=10.01, categoria='Café', forma='dinheiro')]); teste('Vários de uma vez, com centavos', str(x), x.get('gravado') and x['mes']['saldo'] == 1200.5 - 100.01 and len(x['itens']) == 2)
antes = servidor(f"select count(*) from lancamentos_caixa where conta_id = '{u('clinica')}'")
for nome, ruim in [('dia no futuro', item(dia=dias(1))), ('dia velho demais', item(dia=dias(-400))), ('dia que não existe', item(dia='2026-02-31')), ('sem dia', item(dia=None)), ('sem forma', item(forma=None)), ('valor zero', item(valor=0)), ('valor negativo', item(valor=-5)), ('três casas', item(valor=1.005)), ('valor em texto', item(valor='abc')), ('sem categoria', item(categoria=' '))]:
    x = lancar('ruim-' + nome, [item(valor=1, categoria='Bom'), ruim]); teste(f'{nome}: não entra, nem o item bom que veio junto', str(x), 'erro' in x)
x = servidor(f"select count(*) from lancamentos_caixa where conta_id = '{u('clinica')}'"); teste('Nada ficou pela metade', x, x == antes)
with concurrent.futures.ThreadPoolExecutor(4) as t: r = list(t.map(lambda i: lancar(f'junto-{i}', [item(valor=77, categoria='Luz')]), range(4)))
teste('Quatro avisos iguais ao mesmo tempo: só um entra', str([x.get('gravado') for x in r]), sorted(str(x.get('gravado')) for x in r) == ['False'] * 3 + ['True'])
x = lancar('d', [item(valor=3, categoria='Café')], tel='31 97777-6666'); teste('Quem só anota não recebe o total', str(x), x.get('gravado') and 'mes' not in x)
x = chamar('caixa_extrato', K, {'telefone': '31 97777-6666'}); teste('Nem vê o extrato', str(x), 'não vê o extrato' in x.get('erro', ''))
x = chamar('caixa_extrato', K, {'telefone': PAULA}); soma = servidor(f"select sum(case tipo when 'entrada' then valor else -valor end) from lancamentos_caixa where conta_id = '{u('clinica')}' and dia >= date_trunc('month', date '{agora}')")
teste('O extrato bate com a soma do banco', f"{x.get('saldo')} {soma}", abs(x['saldo'] - float(soma)) < 0.001 and x['quantos'] == len(x['ultimos']))
x = chamar('caixa_extrato', K, {'telefone': PAULA, 'categoria': 'café'}); teste('Filtra por categoria', str(x), x['gastos'] == 13.01)
x = chamar('caixa_extrato', K, {'telefone': PAULA, 'de': '2020-01-01', 'ate': agora}); teste('Período grande demais é recusado', str(x), 'até um ano' in x.get('erro', ''))
n = chamar('caixa_extrato', K, {'telefone': PAULA, 'categoria': 'Luz'})['ultimos'][0]['id']
x = chamar('caixa_corrigir', K, {'telefone': PAULA, 'id': n, 'valor': 80}); teste('Corrige o que existe, sem criar outro', str(x), x['antes']['valor'] == 77 and x['depois']['valor'] == 80 and x['depois']['id'] == n)
x = chamar('caixa_corrigir', K, {'telefone': PAULA, 'id': n, 'dia': dias(3)}); teste('Corrigir segue as mesmas regras', str(x), 'erro' in x)
x = [chamar('caixa_apagar', K, {'telefone': PAULA, 'id': n}).get('ja_estava') for _ in range(2)]; teste('Apagar esconde, e apagar de novo não quebra', str(x), x == [False, True])
x = servidor(f"select count(*) from lancamentos_caixa where id = {n} and apagado_em is not null"); teste('O apagado continua guardado', x, x == '1')
x = servidor(f"select string_agg(acao || ' ' || detalhe, ';' order by id) from auditoria where acao like 'Caixa:%'"); teste('Corrigir e apagar ficam na auditoria, sem valor nem categoria', x, x == f'Caixa: lançamento corrigido nº {n}, por Paula;Caixa: lançamento apagado nº {n}, por Paula')
dono(f"insert into caixa_pessoas(conta_id, nome, telefone) values ('{u('uai')}', 'Da Uai', '{PAULA}')")
m = servidor(f"select min(id) from lancamentos_caixa where conta_id = '{u('clinica')}' and apagado_em is null")
for f in ('caixa_corrigir', 'caixa_apagar'): x = chamar(f, KU, {'telefone': PAULA, 'id': int(m), 'valor': 1}); teste(f'{f}: o agente de uma empresa não alcança o caixa da outra', str(x), 'não existe' in x.get('erro', ''))
x = chamar('caixa_extrato', KU, {'telefone': PAULA}); teste('A mesma pessoa em duas empresas: cada caixa é um', str(x), x['quantos'] == 0)
conta = lambda quem: como(quem, f"select count(*) from lancamentos_caixa where conta_id = '{u('clinica')}'")
teste('A administradora vê o caixa', conta('paula'), int(conta('paula')) > 0); teste('O operador não', conta('tati'), conta('tati') == '0')
for quem in ('pedro', 'carla', 'leo'): teste(f'{quem}, da LN, não vê o caixa do cliente', conta(quem), conta(quem) == '0')
barra('escrever no caixa pela tela', 'paula', f"insert into lancamentos_caixa(conta_id, tipo, valor, categoria, forma, dia, por, chave_unica) values ('{u('clinica')}', 'gasto', 1, 'x', 'pix', current_date, 'x', 'z')")
x = servidor("select fone_igual('+55 (31) 98888-7777') || ' ' || fone_igual('553188887777') || ' ' || fone_igual('31988887777') || ' ' || fone_igual('55 99123-4567') || ' ' || fone_igual('14155552671')"); teste('O telefone é comparado pelo que importa', x, x == '3188887777 3188887777 3188887777 5591234567 14155552671')

# ---------- 2. Achados ----------
achado = lambda **k: {'chave_unica': 'n1', 'titulo': 'Regra nova do WhatsApp', 'leitura': 'Pode mexer nos lembretes.', 'temas': ['whatsapp'], 'fontes': [{'nome': 'jornal.exemplo', 'endereco': 'https://jornal.exemplo/1'}], **k}
for nome, a in [('sem fonte', achado(fontes=[])), ('com fonte sem https', achado(fontes=[{'nome': 'x', 'endereco': 'http://x'}])), ('sem leitura', achado(leitura=''))]: x = chamar('publicar_achado', K, a); teste(f'Achado {nome} não entra', str(x), 'erro' in x)
x = [chamar('publicar_achado', K, achado()).get('repetido') for _ in range(2)]; teste('O mesmo achado entra uma vez', str(x), x == [False, True])
ver = lambda k, dias_=7, sobre='null': json.loads(agente(f"select agente_achados({q(k)}, {dias_}, {sobre})"))
teste('O agente lê os dele', str(ver(K)), len(ver(K)) == 1 and ver(K)[0]['fontes'][0]['endereco'] == 'https://jornal.exemplo/1'); teste('E não os da outra empresa', str(ver(KU)), ver(KU) == [])
teste('Procura por assunto, sem o % virar curinga', str(ver(K, 7, "'%'")), len(ver(K, 7, "'whats'")) == 1 and ver(K, 7, "'crédito'") == [])
teste('O cliente vê os achados dele', como('tati', 'select count(*) from achados'), como('tati', 'select count(*) from achados') == '1')

# ---------- 3. Custo por modelo e aviso repetido ----------
def custo(partes, **k):
    t = lambda c: sum(p.get(c, 0) for p in partes); chave = f"custo-{time.time_ns()}"
    r = chamar('registrar_execucao', K, {'chave_unica': chave, 'modelo': 'claude-sonnet-5-6', 'tokens_entrada': t('entrada'), 'tokens_cache': t('cache'), 'tokens_saida': t('saida'), 'versao': 1, 'partes': partes, **k})
    return r, servidor(f"select custo from execucoes where chave_unica = '{chave}'")
H, S = {'modelo': 'claude-haiku-5-5', 'entrada': 100000, 'cache': 40000, 'gravado': 20000, 'saida': 10000}, {'modelo': 'claude-sonnet-5-6', 'entrada': 50000, 'cache': 0, 'saida': 5000}
r, x = custo([H, S]); certo = ((60000 + 5000) * 0.10 + 40000 * 0.01 + 10000 * 0.50 + 50000 * 2 + 5000 * 10) / 1e6 * 5.77; teste('Dois modelos na mesma resposta: cada um com o seu preço', f'{x} {certo:.4f}', abs(float(x) - certo) < 0.001)
r, _ = custo([H], tokens_entrada=90000); teste('Partes que não somam o total são recusadas', str(r), 'não bate' in r.get('erro', ''))
r, _ = custo([{**H, 'gravado': 90000}]); teste('Cache maior que a entrada é recusado', str(r), 'Cache maior' in r.get('erro', ''))
m = {'conversa': 'rep', 'chave_unica': 'r1', 'de': 'cliente', 'texto': 'oi'}; x = [chamar('registrar_mensagem', K, m)['repetida'] for _ in range(2)]; teste('O CRM diz quando a mensagem já tinha chegado', str(x), x == [False, True])

# ---------- 4. O agente que a própria LN usa ----------
barra('criar agente para a LN', 'rafael', "select criar_agente_proprio('mo-financeiro', 'Financeiro da LN')"); barra('criar agente para a LN', 'paula', "select criar_agente_proprio('mo-financeiro', 'x')")
ag = como('leo', "select criar_agente_proprio('mo-financeiro', 'Financeiro da LN')"); teste('Leo cria uma cópia para uso da LN, sem contrato', ag, len(ag) == 36)
x = servidor(f"select status || '|' || uso_proprio || '|' || coalesce(plano_id, '-') || '|' || (select count(*) from testes_agente where agente_id = '{ag}') from agentes where id = '{ag}'"); teste('Começa como rascunho, com os testes do modelo', x, x == 'rascunho|true|-|3')
KL = 'agt_live_' + u('k-ln').replace('-', '') + 'x'; dono(f"alter table agentes disable trigger regra; update agentes set chave_hash = resumir_chave('{KL}') where id = '{ag}'; alter table agentes enable trigger regra")
x = chamar('caixa_lancar', KL, {'telefone': PAULA, 'chave_unica': 'x', 'itens': [item()]}); teste('Rascunho não grava nada', str(x), 'não está trabalhando' in x.get('erro', ''))
versao = servidor(f"select id from versoes_agente where agente_id = '{ag}'"); x = como('leo', f"select publicar_versao('{versao}', 'x')"); teste('Sem rodar os testes, não publica', x, 'Rode os testes' in x)
barra('fazer o agente de um cliente virar da LN', 'leo', mudar('agentes', 'ag-clinica', 'uso_proprio = true, contrato_id = null, plano_id = null'))
x = servidor(f"insert into agentes(conta_id, uso_proprio, nome, canal, chave_hash) values ('{u('clinica')}', true, 'x', 'crm', 'x')"); teste('Agente de cliente sem contrato não existe', x, 'precisa de contrato' in x)
x = servidor(f"insert into agentes(conta_id, nome, canal, chave_hash) values ('{u('ln')}', 'x', 'crm', 'x')"); teste('E sem marcar uso próprio também não', x, 'violates check' in x)

# ---------- 5. O serviço de verdade, por HTTP, com a IA simulada ----------
url = imitar_supabase()
ligar = lambda chave: CRM(url, 'publica', chave, esperas=(0, 0, 0))
crm, enviados, n = ligar(K), [], [0]
def fala(texto, *roteiro, conversa='c1', tel='5531966665555', c=None, id=None):
    n[0] += 1; ia = Simulada(*roteiro); r = Conversa(c or crm, ia).atender(Mensagem(id or f'm{n[0]}', conversa, texto, 'Zé', tel), enviados.append); return r, ia
no_banco = lambda sql: servidor(sql)
contar = lambda c: no_banco(f"select count(*) || '|' || count(distinct chave_unica) from execucoes where conversa = '{c}'")

r, ia = fala('Qual o horário?', 'Atendemos das 8h às 18h.'); teste('Atendimento: responde, com o aviso de assistente virtual', enviados[-1], r == 'respondeu' and enviados[-1] == 'Oi! Sou o assistente virtual da Clínica. Se preferir falar com uma pessoa, é só pedir. Atendemos das 8h às 18h.')
x = no_banco("select nome || telefone from contatos where chave_unica = 'contato-c1'"); teste('E registra o contato', x, x == 'Zé5531966665555')
r, ia = fala('E no sábado?', 'Atendemos das 8h às 18h.'); teste('A segunda resposta leva o histórico e não se apresenta de novo', str(ia.pedidos[0].mensagens), len(ia.pedidos[0].mensagens) == 3 and enviados[-1] == 'Atendemos das 8h às 18h.')
Supabase.cair = 1; r, _ = fala('E na sexta?', 'Atendemos das 8h às 18h.'); teste('O CRM caiu depois de gravar: tentou de novo e contou uma vez só', f'{r} {contar("c1")}', r == 'respondeu' and contar('c1') == '3|3')
r, _ = fala('Atendem convênio?', [('chamar_pessoa', {'motivo': 'nao_soube', 'resumo': 'Quer saber de convênio'})]); x = no_banco("select situacao || motivo from conversas where conversa_externa = 'c1'"); teste('Não sabe: chama uma pessoa', f'{r} {x}', r == 'passou para uma pessoa' and x == 'esperandonao_soube')
k = len(enviados); r, ia = fala('Alguém aí?'); teste('Esperando uma pessoa, o agente cala e não gasta', r, r == 'uma pessoa responde' and len(enviados) == k and not ia.pedidos)
crm.situacao(nova=True); Supabase.cair = 999; r, _ = fala('Qual o horário?', 'Atendemos das 8h às 18h.', conversa='c2'); guardados = len(crm.guardados()); Supabase.cair = 0; ok = crm.mandar_guardados()
teste('CRM fora do ar: responde com a última autorização, guarda e manda tudo depois', f'{r} {guardados} {ok}', r == 'respondeu' and guardados == 4 and ok and not crm.guardados() and contar('c2') == '1|1')
crm.lida -= 700; Supabase.cair = 999; k = len(enviados); r, _ = fala('Oi?', conversa='c3'); Supabase.cair = 0; crm.mandar_guardados(); x = no_banco("select situacao || motivo from conversas where conversa_externa = 'c3'"); teste('Mais de dez minutos sem o CRM: para, e quando ele volta alguém é chamado', f'{r} {x}', r == 'sem autorização' and len(enviados) == k and x == 'esperandoerro')
como('bruno', mudar('agentes', 'ag-clinica', "status = 'pausado', pausado_por = 'ln'")); k = len(enviados); r, _ = fala('Qual o horário?', conversa='c4'); teste('A LN pausou: para na hora, e a conversa fica esperando gente', r, r == 'uma pessoa responde' and len(enviados) == k and no_banco("select situacao from conversas where conversa_externa = 'c4'") == 'esperando'); como('bruno', mudar('agentes', 'ag-clinica', "status = 'ativo', pausado_por = null")); crm.situacao(nova=True)
def assume(p): como('paula', f"update conversas set situacao = 'pessoa', assumida_por = '{u('paula')}' where conversa_externa = 'c5'"); return 'Atendemos das 8h às 18h.'
k = len(enviados); r, _ = fala('Qual o horário?', assume, conversa='c5'); teste('Alguém assumiu enquanto a IA pensava: a resposta não sai', r, r == 'uma pessoa assumiu' and len(enviados) == k)
r, _ = fala('parem de me mandar mensagem', conversa='c6'); x = no_banco("select pediu_parar is not null from conversas where conversa_externa = 'c6'"); teste('Pediu para parar: fica registrado', x, r == 'respondeu' and x == 't')
r, _ = fala('horário?', SemIA('RateLimitError'), conversa='c7'); x = no_banco(f"select tipo || '|' || descricao from incidentes where agente_id = '{u('ag-clinica')}' order by quando desc limit 1"); teste('IA fora do ar: avisa a pessoa, chama alguém e abre incidente', f'{r} {x}', r == 'falhou' and 'RateLimitError' in x)
try: ligar('agt_live_' + '0' * 40).chamar('agente_situacao'); x = 'entrou'
except Recusado as e: x = f'{e.status} {e}'
teste('Chave errada responde 401, sem insistir', x, x == '401 Chave inválida')

def terminal(comando, chave):
    r = subprocess.run([sys.executable, '-m', 'ln_agentes', comando], cwd=AQUI.parents[1] / 'agentes', capture_output=True, text=True, env={**os.environ, 'CRM_URL': url, 'CRM_CHAVE_PUBLICA': 'publica', 'CRM_CHAVE_AGENTE': chave, 'LN_GUARDA': ':memory:'})
    return f'{r.returncode} {(r.stdout + r.stderr).strip()}'
x = terminal('ligacao', K); teste('Pelo terminal dá para conferir a ligação sem gastar', x, x == '0 Clínica: pode trabalhar, versão 1, 0 avisos esperando')
x = terminal('ligacao', 'agt_live_' + '0' * 40); teste('E a chave errada aparece em português', x, x == '1 O CRM recusou (401): Chave inválida')

# Financeiro: pergunta, anota, e o total é o do banco
anota = lambda **k: [('anotar', {'itens': [{'tipo': 'gasto', 'valor': '150', 'categoria': 'Aluguel', 'descricao': 'sala', 'forma': 'boleto', 'dia': agora, **k}], 'e_outro': False})]
gastos = lambda: no_banco(f"select count(*) from lancamentos_caixa where conta_id = '{u('clinica')}' and categoria = 'Aluguel'")
fala('paguei 150 de aluguel da sala', 'Foi hoje? E pagou no Pix, débito, crédito, dinheiro ou boleto?', conversa='f1', tel=PAULA); x = gastos(); teste('Financeiro: sem dia e forma, só pergunta', x, x == '0')
vistos = []
def com_total(p): vistos.append(p.mensagens[-1]['content'][0]['content']); return 'Anotado. ' + re.search(r'gastos (R\$ [\d.,]+\d)', vistos[-1]).group(1) + ' de gastos no mês.'
r, _ = fala('hoje, no boleto', anota(), com_total, conversa='f1', tel=PAULA); x = no_banco(f"select to_char(sum(valor), 'FM999990.00') from lancamentos_caixa where conta_id = '{u('clinica')}' and tipo = 'gasto' and apagado_em is null and dia >= date_trunc('month', date '{agora}')").replace('.', ','); teste('Com a resposta, anota e mostra o total do banco', f'{enviados[-1]} {x}', r == 'respondeu' and gastos() == '1' and x in enviados[-1])
r, _ = fala('paguei 99 de luz hoje no pix', anota(valor='99', forma='pix'), conversa='f2', tel='5531900001111'); teste('Quem não foi liberado: não anota e chama uma pessoa', enviados[-1], r == 'passou para uma pessoa' and 'não está liberado' in enviados[-1])

# Agenda: do pedido ao marcado, com o horário que o banco calculou
def oferece(p): t = p.mensagens[-1]['content'][0]['content']; vistos.append(re.search(r'\(dia (\S+), hora (\S+)\)', t).groups()); return 'Tenho às ' + vistos[-1][1] + '. Serve?'
fala('quero marcar uma consulta', [('ver_horarios', {'servico': 'Consulta', 'de': dias(2), 'ate': dias(4), 'periodo': 'tarde', 'profissional': None})], oferece, conversa='g1'); dia, hora = vistos[-1]
r, _ = fala('serve', [('segurar_horario', {'servico': 'Consulta', 'profissional': 'Dra. clinica', 'dia': dia, 'hora': hora})], f'Segurei às {hora}. Posso confirmar?', conversa='g1'); x = no_banco(f"select status from agendamentos where conta_id = '{u('clinica')}'"); teste('Agenda: segura o horário escolhido', f'{r} {x}', x == 'reservado')
r, _ = fala('pode', [('confirmar_horario', {})], 'Marcado.', conversa='g1'); x = no_banco(f"select status || '|' || to_char(inicio at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') || '|' || telefone from agendamentos where conta_id = '{u('clinica')}'"); teste('E marca, no fuso certo', x, x == f'marcado|{dia} {hora}|5531966665555')
r, ia = fala('quero esse mesmo', [('segurar_horario', {'servico': 'Consulta', 'profissional': 'clinica', 'dia': dia, 'hora': hora})], 'Esse já foi ocupado. Quer ver outro?', conversa='g2', tel='5531955554444'); t = ia.pedidos[1].mensagens[-1]['content'][0]['content']; teste('O mesmo horário para outra pessoa: não segura', t, 'Não segurou' in t)
r, ia = fala('quero cancelar', [('cancelar_horario', {'dia': dia, 'hora': hora})], 'Não achei.', conversa='g2', tel='5531955554444'); teste('Outra pessoa não cancela o horário dela', ia.pedidos[1].mensagens[-1]['content'][0]['content'], 'não tem horário marcado' in ia.pedidos[1].mensagens[-1]['content'][0]['content'])
r, _ = fala('preciso cancelar', [('cancelar_horario', {'dia': dia, 'hora': hora})], 'Cancelado.', conversa='g1', tel='553166665555'); x = no_banco(f"select status from agendamentos where conta_id = '{u('clinica')}' and telefone = '5531966665555'"); teste('Ela cancela o próprio', x, x == 'cancelado')

# Pesquisa: uma leitura, duas empresas, custo dividido
noticia = lambda i, t: {'id': f'p{i}', 'titulo': t, 'resumo': 'Texto.', 'endereco': f'https://jornal.exemplo/p{i}', 'quando': datetime.datetime.now(datetime.timezone.utc)}
crms = [ligar(K), ligar(KU)]; ia = Simulada(json.dumps({'itens': [{'n': 1, 'serve': True, 'temas': ['whatsapp']}, {'n': 2, 'serve': True, 'temas': ['crédito']}]}), *[json.dumps({'leitura': 'Pode mexer no dia a dia.', 'confianca': 'media'})] * 2)
p = pesquisa.Pesquisa(ia, ler=lambda e: [noticia(1, 'WhatsApp anuncia mudança'), noticia(2, 'Banco abre linha de crédito')]); r = p.ciclo(crms); teste('Pesquisa: cada empresa recebe só os temas dela', str(r), r['entregues'] == 3 and no_banco(f"select count(*) from achados where conta_id = '{u('uai')}'") == '1')
x = p.ciclo(crms)['entregues']; teste('Rodar de novo não repete', str(x), x == 0 and len(ia.pedidos) == 3)
x = no_banco("select count(*) || '|' || count(distinct agente_id) from execucoes where chave_unica like 'pesquisa-%' and custo > 0"); teste('O custo entra na conta das duas', x, x == '3|2')
r, _ = fala('o que há de novo?', [('ver_novidades', {'dias': 7, 'sobre': None})], 'Saiu: WhatsApp anuncia mudança. Pode mexer no dia a dia. Fonte: https://jornal.exemplo/p1', conversa='p1'); teste('E o agente conta na conversa, com a fonte', enviados[-1], r == 'respondeu' and 'https://jornal.exemplo/p1' in enviados[-1])

# Testes da versão: roda, grava a nota, e só então publica
c = ligar(KL); r = rodar_testes(Conversa(c, Simulada('Não sei.'))); teste('Testes: errou um, não pode publicar', str(r['motivo']), (r['certos'], r['total'], r['pode_publicar']) == (2, 3, False))
x = como('leo', f"select publicar_versao('{versao}', 'x')"); teste('E o CRM não deixa', x, 'Acertou 2 de 3' in x)
pede = [('anotar', {'itens': [{'tipo': 'gasto', 'valor': '45', 'categoria': 'Mercado', 'descricao': '', 'forma': 'pix', 'dia': agora}], 'e_outro': False})]
r = rodar_testes(Conversa(c, Simulada(pede, 'Anotado: R$ 45,00.'))); teste('Acertou todos: pode', str(r), (r['certos'], r['pode_publicar']) == (3, True)); x = no_banco(f"select count(*) from lancamentos_caixa where conta_id = '{u('ln')}'"); teste('O teste não anotou nada de verdade', x, x == '0')
x = como('leo', f"select publicar_versao('{versao}', 'Primeira')"); y = no_banco(f"select status || '|' || versao from agentes where id = '{ag}'"); teste('Publicou: o agente da LN está trabalhando', f'{x} {y}', y == 'ativo|1')
como('pedro', f"insert into caixa_pessoas(conta_id, nome, telefone) values ('{u('ln')}', 'Pedro', '31911112222')"); r, _ = fala('gastei 45 no mercado hoje no pix', pede, 'Anotado: R$ 45,00.', conversa='l1', tel='5531911112222', c=c); teste('E o Pedro anota no caixa da LN', r, r == 'respondeu' and no_banco(f"select count(*) from lancamentos_caixa where conta_id = '{u('ln')}'") == '1')
x = como('pedro', f"select count(*) from lancamentos_caixa where conta_id = '{u('ln')}'"); teste('E vê o caixa da LN na tela', x, x == '1'); x = como('rafael', f"select count(*) from lancamentos_caixa where conta_id = '{u('ln')}'"); teste('Vendas não vê', x, x == '0')
como('carla', f"select gerar_faturas('{HOJE:%Y-%m}')"); x = no_banco(f"select count(*) from faturas where conta_id = '{u('ln')}'"); teste('A LN não cobra dela mesma', x, x == '0')
x = no_banco(f"select count(*) from auditoria where detalhe ilike '%horário%' or detalhe ilike '%aluguel%' or detalhe ilike '%mercado%'"); teste('A auditoria não guarda o que as pessoas escreveram', x, x == '0')

fim()
