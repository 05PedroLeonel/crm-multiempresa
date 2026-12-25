"""Agenda: quem calcula horário livre, segura e marca é o banco. A IA só conversa.

A IA nunca vê código interno: usa o nome do serviço e do profissional, o dia e a hora. O código traduz.
"""
import datetime, zoneinfo
from ..crm import Recusado, SemCRM
from ..texto import limpar, por_extenso
from . import Fim, funcao, talvez, texto

REGRAS = 'agenda'
FORA = {'fora_do_ar': True, 'fuso': 'America/Sao_Paulo', 'politica': '', 'servicos': [], 'profissionais': [], 'meus': []}


def dados(c):
    if 'agenda' not in c.vistos:
        try:
            c.vistos['agenda'] = c.crm.chamar('agente_agenda', _telefone=c.telefone)
        except SemCRM:                              # sem o CRM ele ainda responde o que está na base, só não promete horário
            c.vistos['agenda'] = FORA
    return c.vistos['agenda']


def funcoes(c):
    a = dados(c)
    servico = {'type': 'string', 'enum': [s['nome'] for s in a['servicos']] or ['nenhum'], 'description': 'O serviço que a pessoa quer'}
    return [
        funcao('ver_horarios', 'Horários livres, calculados pelo sistema. Só ofereça o que vier daqui.', {'servico': servico, 'de': talvez(f'Primeiro dia, AAAA-MM-DD. Hoje é {c.agora:%Y-%m-%d}. null = a partir de hoje'), 'ate': talvez('Último dia, ou null'),
               'periodo': {'type': 'string', 'enum': ['manha', 'tarde', 'qualquer'], 'description': 'Parte do dia'}, 'profissional': talvez('Nome, se a pessoa pediu alguém. null = qualquer um')}),
        funcao('segurar_horario', 'Reserva por alguns minutos o horário que a pessoa escolheu. Depois repita serviço, profissional e data completa e peça para ela confirmar.', {'servico': servico, 'profissional': texto('O nome que veio em ver_horarios'), 'dia': texto('AAAA-MM-DD'), 'hora': texto('HH:MM')}),
        funcao('confirmar_horario', 'Confirma o horário que está segurado para esta pessoa. Só depois que ela disser que sim.', {}),
        funcao('cancelar_horario', 'Cancela um horário marcado desta pessoa.', {'dia': texto('AAAA-MM-DD'), 'hora': texto('HH:MM')}),
    ]


def executar(c, nome, d):
    a, fuso = dados(c), zoneinfo.ZoneInfo(dados(c)['fuso'])
    local = lambda iso: datetime.datetime.fromisoformat(iso).astimezone(fuso)
    diz = lambda h: f"{h['servico']}, {por_extenso(local(h['inicio']))}, com {h['com']}"
    fora = Fim('A agenda está fora do ar agora, então não vou prometer horário. Anotei o seu pedido e já chamei uma pessoa.', 'erro', 'Agenda fora do ar')
    if a['fora_do_ar']:
        return fora
    servico = next((s for s in a['servicos'] if s['nome'] == d.get('servico')), None)
    prof = next((p for p in a['profissionais'] if d.get('profissional') and limpar(d['profissional']) in limpar(p['nome'])), None)
    try:
        if nome == 'ver_horarios':
            if d['profissional'] and not prof: return 'Não há profissional com esse nome. Os que existem: ' + ', '.join(p['nome'] for p in a['profissionais'])
            r = c.crm.chamar('agente_horarios', _servico=servico['id'], _de=d['de'], _ate=d['ate'], _profissional=prof and prof['id'], _periodo=d['periodo'])
            if r.get('fora_do_ar'): return fora
            if not r['horarios']: return 'Nenhum horário livre nesse período. Ofereça procurar em outro dia.'
            return 'Livres:\n' + '\n'.join(f"- {por_extenso(local(h['inicio']))}, com {h['com']} (dia {local(h['inicio']):%Y-%m-%d}, hora {local(h['inicio']):%H:%M})" for h in r['horarios'][:12])
        if nome == 'segurar_horario':
            if not prof: return 'Diga o nome do profissional como veio em ver_horarios.'
            inicio = datetime.datetime.fromisoformat(f"{d['dia']}T{d['hora']}").replace(tzinfo=fuso)
            r = c.crm.chamar('agente_segurar', _servico=servico['id'], _profissional=prof['id'], _inicio=inicio.isoformat(), _pessoa=c.pessoa, _telefone=c.telefone)
            c.vistos.pop('agenda')                      # o próximo passo precisa enxergar a reserva
            if not r['segurou']: return f"Não segurou: {r['motivo']}. Consulte os horários de novo e ofereça outro."
            return f"Segurado até {local(r['segura_ate']):%H:%M}: {servico['nome']}, {por_extenso(inicio)}, com {prof['nome']}. Repita estes dados e pergunte se pode confirmar."
        if nome == 'confirmar_horario':
            h = next((x for x in a['meus'] if x['status'] == 'reservado'), None)
            if not h: return 'Não há horário segurado para esta pessoa. Consulte os horários de novo.'
            r = c.crm.chamar('agente_confirmar', _horario=h['id'])
            return f"Marcado: {diz(h)}. {a['politica']}".strip() if r['marcado'] else f"Não marcou: {r['motivo']}"
        h = next((x for x in a['meus'] if x['status'] != 'reservado' and f"{local(x['inicio']):%Y-%m-%dT%H:%M}" == f"{d['dia']}T{d['hora']}"), None)
        if not h: return 'Esta pessoa não tem horário marcado nesse dia e hora. Os dela: ' + ('; '.join(diz(x) for x in a['meus']) or 'nenhum')
        r = c.crm.chamar('agente_cancelar', _horario=h['id'])
        return f'Cancelado: {diz(h)}.' if r['cancelado'] else Fim('Já passou o prazo para cancelar por aqui. Chamei uma pessoa da equipe para ver isso com você.', 'pediu_pessoa', f'Quer cancelar fora do prazo: {diz(h)}')
    except ValueError:
        return 'Dia ou hora que não dá para ler. Use os que vieram em ver_horarios.'
    except Recusado as e:
        return f'O sistema recusou: {e}. Consulte os horários de novo e ofereça outro.'
