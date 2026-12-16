{{/*
Optional ExternalSecret (External Secrets Operator), the counterpart of Opexa's InfisicalSecret:
fills `existingSecret` from the secret manager entry `<prefix>/<environment>/<chart>`,
so each environment reads its own secrets. Off unless `.Values.externalSecret.enabled`.
*/}}
{{- define "exodus.externalSecret" -}}
{{- with .Values.externalSecret }}
{{- if .enabled }}
---
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata:
  name: {{ $.Values.existingSecret }}
  labels:
    {{- include "exodus.labels" (list $ "secret") | nindent 4 }}
spec:
  refreshInterval: {{ .refreshInterval | default "1h" }}
  secretStoreRef:
    kind: {{ .storeKind | default "ClusterSecretStore" }}
    name: {{ .storeName }}
  target:
    name: {{ $.Values.existingSecret }}
  dataFrom:
    - extract:
        key: {{ printf "%s/%s/%s" (.keyPrefix | default "exodus") $.Values.environment $.Chart.Name }}
{{- end }}
{{- end }}
{{- end }}
