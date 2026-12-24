# Kubernetes deployment

The manifests deploy MongoDB, RabbitMQ, the backend, and the frontend into the
`kubernetes-assignment` namespace. Each workload runs as a single replica.
MongoDB and RabbitMQ store their data in persistent volumes.

Manifests are grouped by purpose: `workloads/` contains Deployments, Services,
and the RabbitMQ StatefulSet; `configmaps/` contains runtime configuration;
`secrets/` contains local credential manifests; and each config/secret folder
has an `examples/` subfolder with tracked templates.

## Secrets and configuration

The ignored local files `secrets/rabbitmq-secret.yaml` and
`secrets/mongodb-secret.yaml` contain credentials for RabbitMQ and the
in-cluster MongoDB. Do not commit them. The tracked files under
`secrets/examples/` are templates only. Kubernetes Secrets are not encrypted in
these YAML files; restrict cluster access and enable encryption at rest for
Secrets in your cluster.

The backend uses `configmaps/backend-configmap.yaml` for non-sensitive settings
and reads `MONGODB_URI` from `secrets/mongodb-secret.yaml`. Its RabbitMQ
username and password come from the same `rabbitmq-credentials` Secret used by
the RabbitMQ StatefulSet. The frontend ConfigMap points nginx at the in-cluster
`backend` Service.

MongoDB is a single-node standalone instance with an application user limited
to the `order_processing` database. The ignored MongoDB Secret file is generated
with random credentials; the backend URI uses the in-cluster `mongodb` Service.
MongoDB initialization scripts run only when the persistent data directory is
empty. Changing the Secret later does not automatically rotate users in an
already-initialized database.

The MongoDB Service uses port `27017` inside the cluster only. The MongoDB
workload does not use `hostPort`, `hostNetwork`, or `NodePort`, so it does not
bind your machine's port `27017` and will not conflict with the MongoDB already
installed there. The in-cluster database is separate and starts empty; no data
is copied from or written to the MongoDB on your machine.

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
kubectl apply -f kubernetes/secrets/mongodb-secret.yaml
kubectl apply -f kubernetes/configmaps/backend-configmap.yaml
kubectl apply -f kubernetes/configmaps/frontend-configmap.yaml
kubectl apply -f kubernetes/configmaps/mongodb-init-configmap.yaml
kubectl apply -f kubernetes/workloads/rabbitmq.yaml
kubectl apply -f kubernetes/workloads/mongodb.yaml
kubectl apply -f kubernetes/workloads/backend.yaml
kubectl apply -f kubernetes/workloads/frontend.yaml
```

The frontend is exposed through a `NodePort` Service at
`http://<node-ip>:30081` (Service port `80`). NodePort `30080` is already
assigned in the current cluster, so the frontend uses `30081`. The backend
remains internal on port `8080`. The cluster needs a default `ReadWriteOnce`
StorageClass for the MongoDB and RabbitMQ persistent volumes.
