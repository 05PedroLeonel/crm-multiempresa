"""Roda o schema num Postgres de teste e confere quem consegue fazer o quê.

Uso: python3 supabase/testes/testar_acessos.py <pasta-do-socket> <porta>
Precisa de um Postgres local vazio (nada a ver com o Supabase de verdade).
Os acessos das equipes vêm de equipes.json, exportado da maquete.
"""
import json, pathlib, subprocess, sys, uuid

HOST, PORTA = sys.argv[1], sys.argv[2]
AQUI = pathlib.Path(__file__).parent
BASE = ['psql', '-h', HOST, '-p', PORTA, '-U', 'postgres', '-q', '-tA', '-v', 'ON_ERROR_STOP=1']
u = lambda n: str(uuid.uuid5(uuid.NAMESPACE_DNS, n))
q = lambda s: "'" + s.replace("'", "''") + "'"

def rodar(banco, sql=None, arquivo=None):
    r = subprocess.run(BASE + ['-d', banco] + (['-f', str(arquivo)] if arquivo else ['-c', sql]), capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

rodar('postgres', 'drop database if exists crm_teste')
rodar('postgres', 'create database crm_teste')
# O que o Supabase já traz pronto
rodar('crm_teste', """
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $f$;
grant usage on schema auth, public to anon, authenticated;
""")
rodar('crm_teste', arquivo=AQUI.parent / 'schema.sql')

sql = []
for c, t, n in [('ln', 'principal', 'LN'), ('clinica', 'cliente', 'Clínica'), ('uai', 'parceiro', 'uAIInvest')]:
    sql.append(f"insert into contas(id, nome, tipo, status, desconto) values ('{u(c)}', {q(n)}, '{t}', 'ativa', 0.1);")
equipes = json.loads((AQUI / 'equipes.json').read_text())
for k, e in equipes.items():
    sql.append(f"insert into equipes(id, nome, protegida, fila, acessos) values ('{u(k)}', {q(e['nome'])}, {e['protegida']}, {q(json.dumps(e['fila'])) if e['fila'] else 'null'}, {q(json.dumps(e['acessos']))}::jsonb);")
sql += [f"insert into equipe_envia values ('{u(k)}', '{u(d)}');" for k, e in equipes.items() for d in e['enviaPara']]
sql.append(f"insert into configuracoes(sla, politicas) values ('{{}}', {q(json.dumps({'ajuda_para': [u('eq-central'), u('eq-n2')]}))});")
PESSOAS = {'pedro': ['eq-diretoria'], 'helena': ['eq-diretoria'], 'livia': ['eq-marketing'], 'rafael': ['eq-comercial'], 'bruna': ['eq-comercial'], 'marina': ['eq-juridico'], 'davi': ['eq-atendimento', 'eq-central'],
           'julia': ['eq-atendimento'], 'bruno': ['eq-n2'], 'leo': ['eq-ia', 'eq-n2'], 'carla': ['eq-financeiro']}
for n, eqs in PESSOAS.items():
    sql.append(f"insert into auth.users values ('{u('auth-' + n)}', '{n}@ln.exemplo');")
    sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, admin) values ('{u(n)}', '{u('auth-' + n)}', '{u('ln')}', 'interno', '{n}', '{n}@ln.exemplo', 'ativo', {n == 'pedro'});")
    sql += [f"insert into membro_equipes values ('{u(n)}', '{u(e)}');" for e in eqs]
sql.append(f"update contas set dono_id = '{u('rafael')}' where id = '{u('clinica')}';")
for n, papel in [('paula', 'admin_cliente'), ('tati', 'operador')]:
    sql.append(f"insert into auth.users values ('{u('auth-' + n)}', '{n}@clinica.exemplo');")
    sql.append(f"insert into membros(id, user_id, conta_id, tipo, nome, email, status, papel) values ('{u(n)}', '{u('auth-' + n)}', '{u('clinica')}', 'cliente', '{n}', '{n}@clinica.exemplo', 'ativo', '{papel}');")
sql.append(f"insert into contratos(id, conta_id, tipo, titulo, status, valor_mensal) values ('{u('ct')}', '{u('clinica')}', 'mestre', 'Contrato', 'assinado', 494), ('{u('ct2')}', '{u('uai')}', 'mestre', 'Contrato', 'assinado', 0);")
sql.append(f"insert into projetos_mkt(id, nome) values ('{u('pj')}', 'Agente'); insert into marketing_config(teto_mensal, custo_lead_max) values (1200, 25);")
sql.append(f"insert into leads_mkt(id, nome, telefone, email, canal) values ('{u('lead')}', 'Fulano', '31999991234', 'fulano@x.com', 'whatsapp');")
sql.append(f"insert into oportunidades(id, titulo, empresa, dono_id) values ('{u('op-rafael')}', 'Venda', 'Loja', '{u('rafael')}');")
rodar('crm_teste', 'begin;' + '\n'.join(sql) + 'commit;')

def como(quem, comando):
    s = f"begin; set local role authenticated; set local request.jwt.sub = '{u('auth-' + quem)}'; {comando}; commit;"
    r = subprocess.run(BASE + ['-d', 'crm_teste', '-c', s], capture_output=True, text=True)
    return 'ERRO ' + r.stderr.strip().split('\n')[0].replace('ERROR:  ', '') if r.returncode else r.stdout.strip() or 'ok'

resultados = []
def teste(nome, obtido, certo):
    resultados.append(bool(certo))
    print('ok    ' if certo else 'FALHOU', nome, '' if certo else '-> ' + obtido)

NEGADO = lambda x: 'permission denied' in x

# Mudar: "pode" = pelo menos uma linha mudou · "barra" = deu erro ou nenhuma linha foi alcançada
def mudar(tabela, id, campos): return f"with x as (update {tabela} set {campos} where id = '{u(id)}' returning 1) select count(*) from x"
def pode(nome, quem, comando): x = como(quem, comando); teste(f'{quem} pode: {nome}', x, not x.startswith('ERRO') and x != '0')
def barra(nome, quem, comando): x = como(quem, comando); teste(f'{quem} é barrado: {nome}', x, x.startswith('ERRO') or x == '0')
def ve(nome, quem, tabela, id, sim=True): x = como(quem, f"select count(*) from {tabela} where id = '{u(id)}'"); teste(f"{quem} {'vê' if sim else 'não vê'}: {nome}", x, x == ('1' if sim else '0'))
x = como('helena', 'select resumo_empresa()'); teste('Diretoria vê o resumo geral', x, 'receita_mes' in x)
for quem in ('rafael', 'livia', 'paula'):
    x = como(quem, 'select resumo_empresa()'); teste(f'{quem} não vê o resumo geral', x, 'Sem acesso' in x)

c = u('campanha')
x = como('livia', f"insert into campanhas(id, nome, projeto_id, objetivo, destino, orcamento_diario, inicio, responsavel_id, status) values ('{c}', 'Teste', '{u('pj')}', 'leads', 'whatsapp', 20, current_date, '{u('livia')}', 'aprovacao')"); teste('Marketing cria campanha', x, x == 'ok')
x = como('livia', f"update campanhas set status = 'ativa' where id = '{c}'"); teste('Não vai ao ar sem aprovação', x, 'ainda não foi aprovada' in x)
x = como('livia', f"update campanhas set status = 'pronta', aprovada_por = '{u('livia')}' where id = '{c}'"); teste('Marketing não aprova a própria verba', x, 'não pode aprovar' in x)
x = como('helena', f"update campanhas set status = 'pronta', aprovada_por = '{u('helena')}' where id = '{c}' returning status"); teste('Diretoria aprova', x, x == 'pronta')
x = como('livia', f"update campanhas set status = 'ativa' where id = '{c}' returning status"); teste('Marketing publica depois de aprovada', x, x == 'ativa')
x = como('livia', f"update campanhas set orcamento_diario = 80 where id = '{c}'"); teste('Marketing não aumenta a verba sozinho', x, 'precisa de aprovação' in x)
x = como('livia', 'select orcamento_diario from v_campanhas'); teste('Marketing vê a verba pela tela', x, x == '20.00')
for quem in ('rafael', 'paula'):
    x = como(quem, 'select count(*) from campanhas'); teste(f'{quem} não lê campanhas', x, x == '0')
    x = como(quem, 'select count(*) from v_leads'); teste(f'{quem} não lê leads', x, x == '0')
x = como('livia', "insert into desempenho_anuncios(anuncio_id, data) values (gen_random_uuid(), current_date)"); teste('Resultado do Meta só entra pelo servidor', x, 'row-level security' in x)

x = como('livia', 'select telefone from v_leads'); teste('Marketing lê o telefone do lead', x, x == '31999991234')
x = como('helena', 'select telefone, email from v_leads'); teste('Diretoria lê mascarado', x, x == '••••1234|••••@x.com')
for tabela, coluna in [('leads_mkt', 'telefone'), ('campanhas', 'orcamento_diario'), ('contratos', 'valor_mensal'), ('oportunidades', 'valor_mensal'), ('faturas', 'valor'), ('contatos', 'telefone'), ('agentes', 'chave_hash'), ('planos', 'custo_estimado'), ('membros', 'email')]:
    x = como('pedro', f'select {coluna} from {tabela}'); teste(f'{tabela}.{coluna} não sai direto da tabela', x, NEGADO(x))
x = como('paula', 'select count(*), min(valor_mensal) from v_contratos'); teste('Cliente vê só o próprio contrato, com valor', x, x == '1|494.00')
x = como('davi', "select count(*) from v_contratos"); teste('Atendimento vê contratos conforme o nível', x, x.isdigit())
x = como('paula', 'select count(*) from v_membros'); teste('Cliente vê só a própria empresa', x, x == '2')
x = como('livia', "select count(*) from v_membros where tipo = 'cliente'"); teste('Marketing não vê usuário de cliente', x, x == '0')
x = como('livia', "select count(*), count(email) from v_membros where tipo = 'interno'"); teste('Colega aparece pelo nome, sem e-mail', x, x == '11|1')

o = u('ocorrencia')
x = como('rafael', f"insert into chamados(id, conta_id, titulo, tipo, origem, canal, categoria, solicitante_id, equipe_id) values ('{o}', '{u('ln')}', 'Revisar contrato', 'interno', 'interno', 'interno', 'Revisar contrato', '{u('rafael')}', '{u('eq-juridico')}')"); teste('Vendas abre ocorrência para o Jurídico', x, x == 'ok')
x = como('marina', f"update chamados set responsavel_id = '{u('marina')}', status = 'desenvolvimento' where id = '{o}' returning status"); teste('Jurídico assume', x, x == 'desenvolvimento')
x = como('marina', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{o}', '{u('marina')}', 'nota', 'só para nós'), ('{o}', '{u('marina')}', 'resposta', 'Pode sim')"); teste('Jurídico responde e deixa nota', x, x == 'ok')
x = como('rafael', f"select string_agg(tipo || ': ' || texto, ' | ') from mensagens where chamado_id = '{o}'"); teste('Quem pediu vê a resposta, e não a nota', x, x == 'resposta: Pode sim')
x = como('livia', f"select count(*) from chamados where id = '{o}'"); teste('Outra área não vê a ocorrência', x, x == '0')
x = como('paula', 'select count(*) from chamados'); teste('Cliente não vê ocorrência interna', x, x == '0')

# ---------- Filas: o atendimento normal e o suporte técnico não se misturam ----------
def chamado(id, equipe, extra='', valores='', origem='externo', conta='clinica', quem='paula', tipo='suporte', canal='portal'):
    return f"insert into chamados(id, conta_id, titulo, tipo, origem, canal, solicitante_id, equipe_id{extra}) values ('{u(id)}', '{u(conta)}', 'Teste {id}', '{tipo}', '{origem}', '{canal}', '{u(quem)}', '{u(equipe)}'{valores})"
interna = lambda id, equipe, quem, extra='', valores='': chamado(id, equipe, extra, valores, 'interno', 'ln', quem, 'interno', 'interno')

pode('abrir chamado, que cai no atendimento', 'paula', chamado('c1', 'eq-atendimento'))
barra('abrir chamado direto no Jurídico', 'paula', chamado('cx', 'eq-juridico'))
barra('abrir chamado com perfil de operador', 'tati', chamado('cx', 'eq-atendimento', quem='tati'))
ve('chamado na fila dela', 'julia', 'chamados', 'c1'); ve('chamado do cliente dele', 'rafael', 'chamados', 'c1'); ve('tudo', 'helena', 'chamados', 'c1')
for n in ('bruno', 'livia', 'carla'): ve('chamado do atendimento normal', n, 'chamados', 'c1', False)
barra('assumir na fila do atendimento normal', 'bruno', mudar('chamados', 'c1', f"responsavel_id = '{u('bruno')}'"))
barra('assumir só porque o cliente é dele', 'rafael', mudar('chamados', 'c1', f"responsavel_id = '{u('rafael')}'"))
barra('mexer só com a leitura da Diretoria', 'helena', mudar('chamados', 'c1', "prioridade = 'alta'"))
pode('assumir', 'julia', mudar('chamados', 'c1', f"responsavel_id = '{u('julia')}', status = 'desenvolvimento'"))
pode('passar para colega da equipe', 'julia', mudar('chamados', 'c1', f"responsavel_id = '{u('davi')}'"))
barra('passar para quem não é da equipe', 'davi', mudar('chamados', 'c1', f"responsavel_id = '{u('bruno')}'"))
pode('aguardar o solicitante', 'davi', mudar('chamados', 'c1', "status = 'aguardando'"))
x = como('davi', f"select pausado_em is not null and primeira_resposta_em is not null from chamados where id = '{u('c1')}'"); teste('O prazo para sozinho', x, x == 't')
barra('mudar a prioridade', 'paula', mudar('chamados', 'c1', "prioridade = 'alta'"))
barra('fechar o próprio chamado', 'paula', mudar('chamados', 'c1', "status = 'entregue'"))
barra('escrever como se fosse a LN', 'paula', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{u('c1')}', '{u('paula')}', 'resposta', 'x')")
pode('responder', 'paula', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{u('c1')}', '{u('paula')}', 'cliente', 'segue'); " + mudar('chamados', 'c1', "status = 'desenvolvimento'"))
x = como('davi', f"select pausado_em is null and pausa > '0' from chamados where id = '{u('c1')}'"); teste('Respondeu: o prazo volta a correr, com a pausa descontada', x, x == 't')
barra('passar para equipe fora da lista (Marketing)', 'davi', mudar('chamados', 'c1', f"equipe_id = '{u('eq-marketing')}', responsavel_id = null"))
pode('escalar para o suporte técnico', 'davi', mudar('chamados', 'c1', f"equipe_id = '{u('eq-n2')}', responsavel_id = null, status = 'triagem', nivel = 2"))
ve('o que a equipe passou adiante', 'julia', 'chamados', 'c1')
barra('mexer depois de passar', 'julia', mudar('chamados', 'c1', "prioridade = 'alta'"))
pode('assumir na fila do suporte técnico', 'bruno', mudar('chamados', 'c1', f"responsavel_id = '{u('bruno')}', status = 'desenvolvimento'"))
pode('deixar nota interna', 'bruno', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{u('c1')}', '{u('bruno')}', 'nota', 'n') returning 1")
barra('responder chamado que não atende', 'carla', f"insert into mensagens(chamado_id, autor_id, tipo, texto) values ('{u('c1')}', '{u('carla')}', 'resposta', 'x')")
for n, certo in (('julia', '1'), ('rafael', '0'), ('paula', '0')):
    x = como(n, f"select count(*) from mensagens where chamado_id = '{u('c1')}' and tipo = 'nota'"); teste(f'Nota interna para {n}: {certo}', x, x == certo)
barra('dar a nota do próprio atendimento', 'bruno', mudar('chamados', 'c1', 'avaliacao = 5'))
pode('resolver', 'bruno', mudar('chamados', 'c1', "status = 'entregue'"))
pode('dar a nota', 'paula', mudar('chamados', 'c1', 'avaliacao = 4'))

# ---------- Criar e mandar para outra equipe só com permissão ----------
pode('mandar ocorrência para o Jurídico (liberado para o Comercial)', 'rafael', interna('o1', 'eq-juridico', 'rafael'))
barra('mandar para o Jurídico (não liberado para o suporte)', 'bruno', interna('ox', 'eq-juridico', 'bruno'))
barra('mandar para o Marketing (não liberado para o atendimento)', 'julia', interna('ox', 'eq-marketing', 'julia'))
pode('pedir ajuda ao suporte técnico (liberado a todos)', 'livia', interna('o2', 'eq-n2', 'livia'))
barra('abrir em nome de outra pessoa para equipe que não é dela', 'julia', interna('ox', 'eq-marketing', 'livia'))
barra('abrir já com alguém de outra equipe', 'julia', chamado('ox', 'eq-atendimento', ', responsavel_id', f", '{u('bruno')}'"))
pode('abrir chamado de cliente para a própria fila', 'julia', chamado('c2', 'eq-atendimento', ', responsavel_id', f", '{u('julia')}'"))
x = como('pedro', "select count(*) = count(distinct numero) and bool_and(numero ~ '^(CH|OC|PB)-[0-9]{4}$') from chamados"); teste('Cada chamado nasce numerado', x, x == 't')

# ---------- Problemas ----------
problema = lambda id, equipe, quem: f"insert into problemas(id, titulo, equipe_id, criado_por) values ('{u(id)}', 'Causa {id}', '{u(equipe)}', '{u(quem)}')"
pode('registrar problema para o suporte técnico', 'julia', problema('p1', 'eq-n2', 'julia'))
barra('registrar problema em nome de outro', 'julia', problema('px', 'eq-n2', 'bruno'))
barra('registrar problema sem ter o acesso', 'rafael', problema('px', 'eq-n2', 'rafael'))
ve('problema que registrou', 'julia', 'problemas', 'p1'); ve('problema da fila dele', 'bruno', 'problemas', 'p1'); ve('problema do suporte técnico', 'davi', 'problemas', 'p1', False)
barra('mexer em problema do suporte técnico', 'julia', mudar('problemas', 'p1', "causa = 'x'"))
pode('ligar o chamado ao problema', 'julia', mudar('chamados', 'c2', f"problema_id = '{u('p1')}'"))
ve('problema com ocorrência da equipe ligada', 'davi', 'problemas', 'p1')
barra('resolver problema do suporte técnico', 'julia', f"select resolver_problema('{u('p1')}')")
x = como('bruno', f"select resolver_problema('{u('p1')}')"); teste('Resolver o problema fecha a ocorrência ligada, mesmo na fila de outra equipe', x, x == '1')
x = como('julia', f"select status || '|' || (select count(*) from mensagens where chamado_id = c.id) from chamados c where id = '{u('c2')}'"); teste('E avisa quem pediu', x, x == 'entregue|1')

# ---------- O suporte técnico entrega acesso ----------
rodar('crm_teste', f"insert into membros(id, conta_id, tipo, nome, email, cargo, area_pedida) values ('{u('joana')}', '{u('ln')}', 'interno', 'Joana', 'joana@ln.exemplo', 'Vendas', 'Comercial')")
x = como('bruno', f"select titulo || '|' || categoria from chamados where membro_id = '{u('joana')}'"); teste('Cadastro novo vira ocorrência na fila do suporte técnico', x, x == 'Cadastro novo: Joana|Acesso a sistema')
entrar = lambda quem, equipe: f"insert into membro_equipes values ('{u(quem)}', '{u(equipe)}') returning 1"
sair = lambda quem, equipe: f"with x as (delete from membro_equipes where membro_id = '{u(quem)}' and equipe_id = '{u(equipe)}' returning 1) select count(*) from x"
individual = lambda quem, tabela, privilegio: mudar('membros', quem, "acessos = " + q(json.dumps({'apps': [], 'tabelas': {tabela: {privilegio: 3}}, 'campos': {}})))
for n in ('julia', 'helena', 'rafael'): barra('entregar acesso', n, entrar('joana', 'eq-comercial'))
pode('liberar cadastro novo', 'bruno', entrar('joana', 'eq-comercial') + '; ' + mudar('membros', 'joana', "status = 'ativo'"))
pode('entregar o acesso ao Financeiro', 'bruno', entrar('bruna', 'eq-financeiro'))
pode('tirar do Financeiro', 'bruno', sair('bruna', 'eq-financeiro'))
barra('colocar gente na Diretoria (protegida)', 'bruno', entrar('bruna', 'eq-diretoria'))
barra('colocar gente no Suporte Técnico (dá poder sobre os acessos)', 'bruno', entrar('bruna', 'eq-n2'))
barra('mudar o próprio acesso', 'bruno', entrar('bruno', 'eq-financeiro'))
barra('tirar alguém da Diretoria', 'bruno', sair('helena', 'eq-diretoria'))
barra('bloquear alguém da Diretoria', 'bruno', mudar('membros', 'helena', "status = 'bloqueado'"))
barra('tornar alguém administrador', 'bruno', mudar('membros', 'bruna', 'admin = true'))
pode('dar um acesso só, que outra equipe já tem', 'bruno', individual('bruna', 'faturas', 'ler'))
barra('dar acesso para entregar acesso', 'bruno', individual('bruna', 'usuarios', 'atribuir'))
barra('dar o geral da empresa', 'bruno', individual('bruna', 'iniciogeral', 'ler'))
barra('mudar o que uma equipe acessa', 'bruno', mudar('equipes', 'eq-comercial', "acessos = '{}'"))
barra('mudar para quem a equipe manda', 'bruno', f"insert into equipe_envia values ('{u('eq-n2')}', '{u('eq-juridico')}')")
barra('dar acesso a si mesma', 'bruna', individual('bruna', 'usuarios', 'atribuir'))
pode('colocar gente na Diretoria', 'pedro', entrar('bruna', 'eq-diretoria')); pode('desfazer', 'pedro', sair('bruna', 'eq-diretoria'))
pode('mudar para quem a equipe manda', 'pedro', f"insert into equipe_envia values ('{u('eq-n2')}', '{u('eq-juridico')}') returning 1")
barra('virar administradora da LN pelo portal', 'paula', mudar('membros', 'tati', 'admin = true'))
pode('trocar o perfil de colega', 'paula', mudar('membros', 'tati', "papel = 'gestor'"))

# ---------- Outras áreas ----------
venda = lambda id, dono: f"insert into oportunidades(id, titulo, empresa, dono_id) values ('{u(id)}', 'x', 'x', '{u(dono)}')"
pode('criar oportunidade', 'bruna', venda('v1', 'bruna')); barra('criar oportunidade', 'julia', venda('vx', 'julia')); barra('criar oportunidade para quem não é da equipe', 'bruna', venda('vx', 'julia'))
barra('mudar a venda de outra pessoa', 'bruna', mudar('oportunidades', 'op-rafael', "etapa = 'proposta'"))
pode('passar a venda para colega', 'rafael', mudar('oportunidades', 'op-rafael', f"dono_id = '{u('bruna')}'"))
barra('passar a venda para quem não vende', 'bruna', mudar('oportunidades', 'op-rafael', f"dono_id = '{u('davi')}'"))
barra('mudar o valor do contrato', 'marina', mudar('contratos', 'ct', 'valor_mensal = 1')); pode('encerrar contrato', 'marina', mudar('contratos', 'ct2', "status = 'encerrado'"))
painel = lambda id, sistema, dono, equipe='null': f"insert into paineis(id, nome, app, formato, colunas, sistema, dono_id, equipe_id) values ('{u(id)}', 'x', 'vendas', 'fila', 4, {sistema}, '{u(dono)}', {equipe})"
pode('criar painel só para si', 'rafael', painel('n1', 'false', 'rafael')); barra('criar painel para todos', 'rafael', painel('nx', 'true', 'rafael'))
barra('criar painel para a equipe', 'rafael', painel('nx', 'false', 'rafael', f"'{u('eq-comercial')}'")); pode('publicar painel para todos', 'leo', painel('n2', 'true', 'leo'))
ve('painel de todos', 'rafael', 'paineis', 'n2'); ve('painel dos outros', 'bruna', 'paineis', 'n1', False)

print(f'\n{sum(resultados)} de {len(resultados)} certos')
sys.exit(0 if all(resultados) else 1)
