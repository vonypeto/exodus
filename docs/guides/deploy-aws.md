# Deploying on AWS (EKS)

Everything AWS-specific is optional configuration: unset, the services run as they do locally.

| Piece | AWS service | How exodus uses it |
|---|---|---|
| Kubernetes | EKS | Helm charts in `apps/<service>/helm` (one chart per service, one Deployment per mode) |
| Images | ECR | `image.repository` per chart; nodes pull without `imagePullSecrets`. arm64 (Graviton): `docker buildx build --platform linux/arm64` |
| Secrets | Secrets Manager | External Secrets Operator writes the Secret named by `existingSecret`: [`deploy/aws/external-secret.example.yaml`](../../deploy/aws/external-secret.example.yaml) |
| HTTP entry | ALB | Optional `ingress:` block per chart (off by default); example annotations in [`deploy/aws/values-aws.yaml`](../../deploy/aws/values-aws.yaml) |
| Kafka | MSK | `KAFKA_SSL=true` + `KAFKA_SASL_MECHANISM=scram-sha-512`, `KAFKA_SASL_USERNAME`, `KAFKA_SASL_PASSWORD` (SASL/SCRAM listener, port 9096) |
| Redis | ElastiCache | `rediss://host:port` endpoints turn TLS on; `REDIS_USERNAME` / `REDIS_PASSWORD` for AUTH |
| MongoDB | MongoDB Atlas on AWS | TLS in the URI (`mongodb+srv://…`). DocumentDB is not recommended: the event store relies on MongoDB transactions and driver behaviour it only partly supports |
| PostgreSQL | RDS / Aurora | `*_POSTGRES_URI` + `POSTGRES_SSL_CA_PATH` (RDS CA bundle) |
| Logs | CloudWatch | `LOG_FORMAT=json` to stdout, collected by Fluent Bit / Container Insights |

## Deploy

```bash
# once per cluster: AWS Load Balancer Controller, External Secrets Operator, metrics-server (HPA)
kubectl apply -f deploy/aws/external-secret.example.yaml      # edited for your account/region
helm upgrade --install migration apps/migration/helm --wait --wait-for-jobs \
  --set image.repository=<ecr>/exodus-migration --set image.tag=<sha>
helm upgrade --install account apps/account/helm --wait \
  -f deploy/aws/values-aws.yaml --set image.repository=<ecr>/exodus-account --set image.tag=<sha>
```

Repeat the last step for `auth`, `report` and `web` (`<ecr>/exodus-web`, the nginx image). With the web app,
expose only `web` through the ALB: it serves the SPA and forwards `/api/*` to the services inside the cluster.
NetworkPolicy needs the VPC CNI network-policy feature enabled.

## Not covered yet

- MSK IAM authentication (KafkaJS needs a third-party mechanism plugin); use SASL/SCRAM.
- CI pipeline that builds, pushes to ECR and deploys ([feature 010](../planning/features/010-deployment-and-environments/spec.md)).
