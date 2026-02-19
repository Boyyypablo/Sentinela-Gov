# Kubernetes - Sentinela-Gov

Manifests para deploy em Kubernetes com foco em escalabilidade (meta: 500k usuários).

## Pré-requisitos

- Cluster Kubernetes 1.24+
- Ingress Controller (nginx)
- cert-manager (opcional, para TLS)
- Registry com as imagens Docker

## Build e Push das Imagens

```bash
docker build -t seu-registry/sentinela-gov-api:latest -f services/api/Dockerfile .
docker build -t seu-registry/sentinela-gov-etl:latest -f services/etl/Dockerfile .
docker build -t seu-registry/sentinela-gov-webapp:latest -f services/webapp/Dockerfile .
docker push seu-registry/sentinela-gov-api:latest
docker push seu-registry/sentinela-gov-etl:latest
docker push seu-registry/sentinela-gov-webapp:latest
```

## Secrets

Crie o Secret `sentinela-secrets` antes de aplicar:

```bash
kubectl create secret generic sentinela-secrets -n sentinela-gov \
  --from-literal=DATABASE_URL='postgresql://...' \
  --from-literal=REDIS_URL='redis://...' \
  --from-literal=JWT_SECRET='...' \
  --from-literal=PORTAL_TRANSPARENCIA_TOKEN='...'
```

## Aplicar

```bash
kubectl apply -f namespace.yaml
kubectl apply -f configmap.yaml
kubectl apply -f api-deployment.yaml
kubectl apply -f celery-worker-deployment.yaml
kubectl apply -f ingress.yaml
```

## Escalabilidade

- **API**: HPA por CPU (70%) e memória (80%), 2-20 réplicas
- **Celery Workers**: HPA por CPU (75%), 2-10 réplicas
- **CDN**: Configure CloudFlare ou similar na frente do Ingress para assets estáticos

## KEDA (opcional)

Para autoscaling baseado na fila Celery:

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: celery-queue-scaler
  namespace: sentinela-gov
spec:
  scaleTargetRef:
    name: sentinela-celery-worker
  minReplicaCount: 2
  maxReplicaCount: 10
  triggers:
    - type: redis
      metadata:
        address: redis-host:6379
        listName: celery
        listLength: "5"
```
