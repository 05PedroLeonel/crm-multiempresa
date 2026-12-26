#!/usr/bin/env bash
# Liga ao CRM os agentes que rodam em outro sistema, sem ninguém ver nem copiar chave.
# Cria uma chave por agente e guarda no cofre do Google. O outro sistema lê a chave de lá. O CRM recebe só o resumo, que não serve para entrar.
#
#   LEITORES="conta-1@projeto.iam.gserviceaccount.com conta-2@..." bash google/chaves-agentes.sh uai crm-agents support=ag-atendimento finance=ag-financeiro
#
#   uai          qual CRM recebe os avisos (uai ou ln)
#   crm-agents   nome do segredo com as chaves, em JSON: {"support":"agt_...","finance":"agt_..."}
#   support=...  nome que o outro sistema usa = código do agente no CRM
# Rodar de novo troca todas as chaves. Depois, publique o CRM e o outro sistema.
set -euo pipefail
CRM="${1:?diga qual CRM: uai ou ln}" COFRE="${2:?diga o nome do segredo}"; shift 2
[ $# -gt 0 ] || { echo "Diga os agentes: nome=codigo-no-crm"; exit 1; }
PROJETO="${PROJETO:-$(gcloud config get-value project 2> /dev/null)}" REGIAO="${REGIAO:-southamerica-east1}" ENV_CRM="crm-$CRM-env"
existe() { "$@" > /dev/null 2>&1; }

JSON="" RESUMOS=""
for par in "$@"; do
  chave="agt_$(openssl rand -hex 30)"
  JSON="$JSON${JSON:+,}\"${par%%=*}\":\"$chave\""
  RESUMOS="$RESUMOS${RESUMOS:+,}${par#*=}:$(printf %s "$chave" | sha256sum | cut -d' ' -f1)"
done

existe gcloud secrets describe "$COFRE" --project "$PROJETO" || gcloud secrets create "$COFRE" --project "$PROJETO" --replication-policy=user-managed --locations="$REGIAO" > /dev/null
printf '{%s}' "$JSON" | gcloud secrets versions add "$COFRE" --project "$PROJETO" --data-file=- > /dev/null
for conta in ${LEITORES:-}; do gcloud secrets add-iam-policy-binding "$COFRE" --project "$PROJETO" --member "serviceAccount:$conta" --role roles/secretmanager.secretAccessor > /dev/null; echo "  $conta pode ler as chaves."; done

# O resto do segredo do CRM fica igual
ATUAL="$(gcloud secrets versions access latest --secret "$ENV_CRM" --project "$PROJETO" | sed '/^CHAVES_AGENTES=/d')"
printf '%s\nCHAVES_AGENTES=%s\n' "$ATUAL" "$RESUMOS" | gcloud secrets versions add "$ENV_CRM" --project "$PROJETO" --data-file=- > /dev/null
echo "  Chaves de $# agentes guardadas em $COFRE. Agora publique: bash google/publicar.sh $CRM"
