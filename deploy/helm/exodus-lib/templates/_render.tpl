{{/*
Values for the selected environment, Opexa-style: `values.yaml` holds the defaults plus
`development:`, `staging:` and `production:` blocks; `--set environment=<env>` picks one,
and only what differs goes in a block (it is merged over the defaults).
*/}}
{{- define "exodus.environmentValues" -}}
{{- $environment := .Values.environment | default "development" -}}
{{- if not (has $environment (list "development" "staging" "production")) -}}
{{- fail (printf "environment must be development, staging or production (got %q)" $environment) -}}
{{- end -}}
{{- $defaults := omit .Values "development" "staging" "production" -}}
{{- $overrides := index .Values $environment | default dict -}}
{{- toYaml (mergeOverwrite (deepCopy $defaults) (deepCopy $overrides)) -}}
{{- end }}

{{/* Everything a service chart renders: `{{ include "exodus.render" . }}`. */}}
{{- define "exodus.render" -}}
{{- $ctx := dict "Values" (include "exodus.environmentValues" . | fromYaml) "Chart" .Chart "Release" .Release -}}
{{- include "exodus.configMap" $ctx }}
{{ include "exodus.workloads" $ctx }}
{{ include "exodus.ingress" $ctx }}
{{ include "exodus.externalSecret" $ctx }}
{{- end }}
