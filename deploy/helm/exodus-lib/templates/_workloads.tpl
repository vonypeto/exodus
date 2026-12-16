{{/*
Renders every enabled workload in `.Values.workloads` (one per service mode):
a Deployment, plus for HTTP workloads a Service, and optionally a
HorizontalPodAutoscaler, a PodDisruptionBudget and a NetworkPolicy.
Usage in a service chart: {{ include "exodus.workloads" . }}
*/}}
{{- define "exodus.workloads" -}}
{{- $root := . -}}
{{- range $key, $w := .Values.workloads }}
{{- if $w.enabled }}
{{- $name := include "exodus.workloadName" (list $root $key) }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list $root $key) | nindent 4 }}
spec:
  {{- if not (and $w.autoscaling $w.autoscaling.enabled) }}
  replicas: {{ $w.replicas | default 1 }}
  {{- end }}
  revisionHistoryLimit: 3
  selector:
    matchLabels:
      {{- include "exodus.selector" (list $root $key) | nindent 6 }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        {{- include "exodus.labels" (list $root $key) | nindent 8 }}
      annotations:
        # Restart pods when the non-secret settings change.
        checksum/env: {{ toJson $root.Values.env | sha256sum }}
    spec:
      {{- with $root.Values.imagePullSecrets }}
      imagePullSecrets:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      # Consumers finish their in-flight message before shutting down.
      terminationGracePeriodSeconds: {{ $w.terminationGracePeriodSeconds | default 30 }}
      securityContext:
        fsGroup: 1000
      containers:
        - name: {{ $name }}
          image: {{ include "exodus.image" $root }}
          imagePullPolicy: {{ $root.Values.image.pullPolicy | default "IfNotPresent" }}
          args:
            {{- toYaml $w.args | nindent 12 }}
          envFrom:
            {{- include "exodus.envFrom" $root | nindent 12 }}
          {{- with $w.extraEnv }}
          env:
            {{- range $envName, $envValue := . }}
            - name: {{ $envName }}
              value: {{ $envValue | quote }}
            {{- end }}
          {{- end }}
          {{- if $w.http }}
          ports:
            - name: http
              containerPort: {{ $w.http.port }}
          startupProbe:
            httpGet: { path: /health, port: http }
            periodSeconds: 5
            failureThreshold: 60
          readinessProbe:
            httpGet: { path: /health, port: http }
            periodSeconds: 10
          livenessProbe:
            httpGet: { path: /health, port: http }
            periodSeconds: 20
            failureThreshold: 3
          {{- else }}
          # Non-HTTP modes write ./health once connected (consumers, projections).
          startupProbe:
            exec: { command: ["test", "-f", "/app/health"] }
            periodSeconds: 5
            failureThreshold: 60
          readinessProbe:
            exec: { command: ["test", "-f", "/app/health"] }
            periodSeconds: 10
          {{- end }}
          resources:
            {{- toYaml $w.resources | nindent 12 }}
          securityContext:
            {{- include "exodus.securityContext" $root | nindent 12 }}
{{- if $w.http }}
---
apiVersion: v1
kind: Service
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list $root $key) | nindent 4 }}
spec:
  type: ClusterIP
  selector:
    {{- include "exodus.selector" (list $root $key) | nindent 4 }}
  ports:
    - name: http
      port: {{ $w.http.servicePort | default 80 }}
      targetPort: http
{{- end }}
{{- if and $w.autoscaling $w.autoscaling.enabled }}
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list $root $key) | nindent 4 }}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: {{ $name }}
  minReplicas: {{ $w.autoscaling.minReplicas }}
  maxReplicas: {{ $w.autoscaling.maxReplicas }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{ $w.autoscaling.targetCPUUtilization | default 75 }}
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
{{- end }}
{{- if and $w.podDisruptionBudget $w.podDisruptionBudget.enabled }}
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list $root $key) | nindent 4 }}
spec:
  maxUnavailable: {{ $w.podDisruptionBudget.maxUnavailable | default 1 }}
  selector:
    matchLabels:
      {{- include "exodus.selector" (list $root $key) | nindent 6 }}
{{- end }}
{{- if $root.Values.networkPolicy.enabled }}
---
# HTTP workloads accept traffic on their port only; consumers and projections accept none.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: {{ $name }}
  labels:
    {{- include "exodus.labels" (list $root $key) | nindent 4 }}
spec:
  podSelector:
    matchLabels:
      {{- include "exodus.selector" (list $root $key) | nindent 6 }}
  policyTypes: [Ingress]
  {{- if $w.http }}
  ingress:
    - ports:
        - port: {{ $w.http.port }}
  {{- else }}
  ingress: []
  {{- end }}
{{- end }}
{{- end }}
{{- end }}
{{- end }}
