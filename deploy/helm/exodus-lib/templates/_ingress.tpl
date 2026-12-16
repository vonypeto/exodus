{{/*
Optional Ingress for the `app` workload (off unless `.Values.ingress.enabled`).
On EKS set `className: alb` and the AWS Load Balancer Controller annotations in values.
Usage in a service chart: {{ include "exodus.ingress" . }}
*/}}
{{- define "exodus.ingress" -}}
{{- if and .Values.ingress .Values.ingress.enabled .Values.workloads.app.enabled }}
{{- $name := include "exodus.workloadName" (list . "app") }}
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list . "app") | nindent 4 }}
  {{- with .Values.ingress.annotations }}
  annotations:
    {{- toYaml . | nindent 4 }}
  {{- end }}
spec:
  {{- with .Values.ingress.className }}
  ingressClassName: {{ . }}
  {{- end }}
  {{- with .Values.ingress.tls }}
  tls:
    {{- toYaml . | nindent 4 }}
  {{- end }}
  rules:
    {{- range .Values.ingress.hosts }}
    - host: {{ .host | quote }}
      http:
        paths:
          {{- range (.paths | default (list "/")) }}
          - path: {{ . }}
            pathType: Prefix
            backend:
              service:
                name: {{ $name }}
                port:
                  name: http
          {{- end }}
    {{- end }}
{{- end }}
{{- end }}
