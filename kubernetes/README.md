# Kubernetes deployment

The manifests deploy RabbitMQ, the backend, and the frontend into the
`kubernetes-assignment` namespace. RabbitMQ and both application components
run as single replicas. RabbitMQ stores its data in a persistent volume.

Manifests are grouped by purpose: `workloads/` contains Deployments, Services,
and the RabbitMQ StatefulSet; `configmaps/` contains runtime configuration;
`secrets/` contains local credential manifests; and each config/secret folder
has an `examples/` subfolder with tracked templates.

## Secrets and configuration

The ignored local files `secrets/rabbitmq-secret.yaml` and
`secrets/backend-secret.yaml` contain the credentials migrated from the local
backend environment file. Do not commit them. The tracked files under
`secrets/examples/` are templates only. Kubernetes Secrets are not encrypted in
these YAML files; restrict cluster access and enable encryption at rest for
Secrets in your cluster.

The backend uses `configmaps/backend-configmap.yaml` for non-sensitive settings
and reads `MONGODB_URI` from `secrets/backend-secret.yaml`. Its RabbitMQ
username and password come from the same `rabbitmq-credentials` Secret used by
the RabbitMQ StatefulSet. The frontend ConfigMap points nginx at the in-cluster
`backend` Service.

The existing MongoDB URI is copied from the local backend environment file.
Make sure its hostname is reachable from Kubernetes pods; a host-only name such
as `host.containers.internal` may not resolve in your cluster.

## Build and deploy

Build the images from their respective directories and make them available to
your Kubernetes cluster (push them to a registry or load them into the local
cluster):

```sh
(cd kubernetes-assignment-backend && podman build -t kubernetes-assignment-backend:latest -f Containerfile .)
(cd kubernetes-assignment-frontend && podman build -t kubernetes-assignment-frontend:latest -f Containerfile .)
```

Apply the Secrets and ConfigMaps before the workloads:

```sh
kubectl apply -f kubernetes/namespace.yaml
kubectl apply -f kubernetes/secrets/rabbitmq-secret.yaml
kubectl apply -f kubernetes/secrets/backend-secret.yaml
kubectl apply -f kubernetes/configmaps/backend-configmap.yaml
kubectl apply -f kubernetes/configmaps/frontend-configmap.yaml
kubectl apply -f kubernetes/workloads/rabbitmq.yaml
kubectl apply -f kubernetes/workloads/backend.yaml
kubectl apply -f kubernetes/workloads/frontend.yaml
```

The frontend is exposed through a `LoadBalancer` Service on port `80`. The
backend remains internal on port `8080`. The cluster needs a default
`ReadWriteOnce` StorageClass for RabbitMQ's persistent volume.
