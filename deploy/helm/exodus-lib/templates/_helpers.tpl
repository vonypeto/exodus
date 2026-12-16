{{/* Name of one workload: "<chart>" for the app mode, "<chart>-<workload>" otherwise. */}}
{{- define "exodus.workloadName" -}}
{{- $root := index . 0 -}}{{- $key := index . 1 -}}
{{- if eq $key "app" -}}{{ $root.Chart.Name }}{{- else -}}{{ printf "%s-%s" $root.Chart.Name $key }}{{- end -}}
{{- end }}

{{- define "exodus.labels" -}}
{{- $root := index . 0 -}}{{- $key := index . 1 }}
helm.sh/chart: {{ printf "%s-%s" $root.Chart.Name $root.Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
app.kubernetes.io/name: {{ include "exodus.workloadName" (list $root $key) }}
app.kubernetes.io/instance: {{ $root.Release.Name }}
app.kubernetes.io/version: {{ $root.Values.image.tag | default $root.Chart.AppVersion | quote }}
app.kubernetes.io/component: {{ $key }}
app.kubernetes.io/part-of: exodus
app.kubernetes.io/managed-by: {{ $root.Release.Service }}
{{- end }}

{{- define "exodus.selector" -}}
{{- $root := index . 0 -}}{{- $key := index . 1 }}
app.kubernetes.io/name: {{ include "exodus.workloadName" (list $root $key) }}
app.kubernetes.io/instance: {{ $root.Release.Name }}
{{- end }}

{{- define "exodus.image" -}}
{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}
{{- end }}

{{/* Non-secret settings shared by every workload of the chart. */}}
{{- define "exodus.configMap" -}}
{{- if .Values.env }}
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ .Chart.Name }}-env
  labels:
    {{- include "exodus.labels" (list . "config") | nindent 4 }}
data:
  {{- range $name, $value := .Values.env }}
  {{ $name }}: {{ $value | quote }}
  {{- end }}
{{- end }}
{{- end }}

{{- define "exodus.envFrom" -}}
{{- if .Values.env }}
- configMapRef:
    name: {{ .Chart.Name }}-env
{{- end }}
{{- with .Values.existingSecret }}
- secretRef:
    name: {{ . }}
{{- end }}
{{- end }}

{{/* Runs as the image's `node` user (uid 1000) with no extra privileges. */}}
{{- define "exodus.securityContext" -}}
allowPrivilegeEscalation: false
runAsNonRoot: true
runAsUser: 1000
runAsGroup: 1000
capabilities:
  drop: ["ALL"]
seccompProfile:
  type: RuntimeDefault
{{- end }}
