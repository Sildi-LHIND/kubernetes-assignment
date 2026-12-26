# Kubernetes deployment

The manifests deploy MongoDB, RabbitMQ, the backend, and the frontend into the
`kubernetes-assignment` namespace. Each workload runs as a single replica.
MongoDB and RabbitMQ store their data in persistent volumes.

Manifests are grouped by purpose: `services/` contains Kubernetes Services;
`workloads/` contains Deployments and StatefulSets; `configmaps/` contains
runtime configuration; `secrets/` contains local credential manifests; and
each config/secret folder has an `examples/` subfolder with tracked templates.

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

## Run on Minikube

These steps assume you are running the Minikube cluster selected by the
`minikube` kubectl context. Run commands from the repository root.

### 1. Start the cluster

Start Minikube if it is not already running and select its kubectl context:

```sh
minikube start
kubectl config use-context minikube
kubectl get nodes
```

The cluster needs a default `ReadWriteOnce` StorageClass for the MongoDB and
RabbitMQ persistent volumes.

### 2. Prepare credentials

The real Secret manifests are ignored by Git. If they are missing (for example,
in a fresh clone), copy the templates and replace every placeholder before
applying them:

```sh
cp kubernetes/secrets/examples/rabbitmq-secret.example.yaml kubernetes/secrets/rabbitmq-secret.yaml
cp kubernetes/secrets/examples/mongodb-secret.example.yaml kubernetes/secrets/mongodb-secret.yaml
```

Keep `MONGO_APP_PASSWORD` and the password in `MONGODB_URI` identical. The
backend's RabbitMQ username and password must match the RabbitMQ Secret. Do not
commit the real Secret files.

### 3. Build the application images in Minikube

Build the images directly into Minikube so the Deployments can use them without
a remote registry:

```sh
minikube image build \
  --tag kubernetes-assignment-backend:latest \
  --file Containerfile \
  kubernetes-assignment-backend

minikube image build \
  --tag kubernetes-assignment-frontend:latest \
  --file Containerfile \
  kubernetes-assignment-frontend
```

### 4. Deploy the application

```sh
./kubernetes/deploy.sh
```

The script checks the Minikube context, required images, and local Secret files.
It applies the namespace, configuration, and Services first, then deploys the
database workloads and waits for RabbitMQ and MongoDB to become ready before
deploying the backend and frontend.

The frontend is exposed on NodePort `30081` (Service port `80`). Get a URL
Minikube can reach from your machine with:

```sh
minikube service frontend --url -n kubernetes-assignment
```

Open the printed URL in a browser. The backend remains internal on port `8080`;
the frontend's nginx proxy sends `/api` requests to it. MongoDB and RabbitMQ
remain internal to the cluster. MongoDB's port `27017` is not bound on the host,
so it does not conflict with a MongoDB installation on your machine.
