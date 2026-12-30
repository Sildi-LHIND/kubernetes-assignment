# Minikube setup

Run commands from the repository root. This guide creates a three-node
Minikube cluster, assigns the app and data workloads to separate workers, then
builds and deploys the application.

## 1. Start Minikube

Create one control-plane node and two workers:

```sh
minikube start --nodes=3
kubectl config use-context minikube
kubectl get nodes
```

If the profile already exists with only its control-plane node, add two
workers instead:

```sh
minikube node add -p minikube
minikube node add -p minikube
kubectl get nodes
```

MongoDB and RabbitMQ require a default `ReadWriteOnce` StorageClass. Enable
NetworkPolicy enforcement before deploying:

```sh
kubectl get storageclass
minikube addons enable network-policy -p minikube
```

## 2. Assign workloads to workers

The backup CronJob is pinned to the control-plane node `minikube`. The frontend
and backend share one application worker; MongoDB and RabbitMQ share a separate
data worker. A fresh `minikube start --nodes=3` typically names the workers
`minikube-m02` and `minikube-m03`; use the actual names from `kubectl get nodes`.

```sh
APP_NODE=minikube-m02
DATA_NODE=minikube-m03

kubectl label node "$APP_NODE" role=worker-assignment-a --overwrite
kubectl label node "$DATA_NODE" role=worker-assignment-b --overwrite
kubectl taint node "$APP_NODE" workload=application:NoSchedule --overwrite
kubectl taint node "$DATA_NODE" workload=data:NoSchedule --overwrite
kubectl get nodes -L role
kubectl get nodes -o custom-columns=NAME:.metadata.name,TAINTS:.spec.taints
```

For the currently provisioned cluster, set `APP_NODE=minikube-m03` and
`DATA_NODE=minikube-m04`. The workload manifests select these role labels and
tolerate the matching taints. `deploy.sh` does not manage node labels or
taints. To remove the taints, use the same node variables:

```sh
kubectl taint node "$APP_NODE" workload-
kubectl taint node "$DATA_NODE" workload-
```

Choose MongoDB and RabbitMQ placement before provisioning their claims. Local
volumes may be tied to a node; before moving a StatefulSet, check PV node
affinity and back up needed data. The backup CronJob runs on `minikube` because
its `hostPath` is node-local.

## 3. Prepare credentials and MongoDB TLS

Create the ignored Secret manifests from the templates and replace every
placeholder. Keep the namespaces specified in the templates:

```sh
cp kubernetes/secrets/examples/rabbitmq-secret.example.yaml kubernetes/secrets/rabbitmq-secret.yaml
cp kubernetes/secrets/examples/mongodb-secret.example.yaml kubernetes/secrets/mongodb-secret.yaml
cp kubernetes/secrets/examples/backend-secret.example.yaml kubernetes/secrets/backend-secret.yaml
```

Use the same app password in the MongoDB Secret and backend URI. The backend's
RabbitMQ credentials must match the RabbitMQ Secret. MongoDB also needs a
distinct backup user and TLS-enabled `MONGO_BACKUP_URI`. Never commit the real
Secret files.

Generate the MongoDB TLS certificate and apply the TLS Secrets to Minikube:

```sh
bash kubernetes/scripts/prepare-mongodb-tls.sh
```

The private CA files are stored under
`$HOME/.kubernetes-assignment/mongodb-tls`, outside the repository. The script
refuses to overwrite an existing CA.

## 4. Prepare the backup mount

The deploy script performs this step too. To start or verify the mount
separately:

```sh
/bin/sh kubernetes/scripts/mongodb-backup.sh --ensure-mount
```

Keep the mount process alive while Minikube is expected to create backups. Its
log is at `$HOME/.minikube/kubernetes-assignment-backup-mount.log`.

## 5. Build images and deploy

Build both application images on all Minikube nodes so worker pods can use
them without a registry:

```sh
minikube image build \
  --all \
  --tag kubernetes-assignment-backend:latest \
  --file Containerfile \
  kubernetes-assignment-backend

minikube image build \
  --all \
  --tag kubernetes-assignment-frontend:latest \
  --file Containerfile \
  kubernetes-assignment-frontend
```

Deploy from the repository root:

```sh
./kubernetes/deploy.sh
```

The script checks the context, backup mount, images, and Secrets, then deploys
database and application workloads in dependency order. Existing installations
in the old shared namespace must be migrated first; see
[MongoDB backup and restore](./mongodb-backup-restore.md#migrate-an-existing-minikube-deployment).

Check readiness:

```sh
kubectl get nodes -L role
kubectl get pods,services,pvc -n frontend
kubectl get pods,services,pvc -n backend
kubectl get pods,services,pvc -n mongodb
kubectl get pods,services,pvc -n rabbitmq
```

For NetworkPolicy checks, see [Network policies](./network-policies.md).

## Access the services

The frontend is a NodePort Service on port `30081`:

```sh
minikube service frontend -n frontend
```

With the Podman driver on macOS, keep the command running while using its
printed local URL. Press `Ctrl+C` to stop it.

RabbitMQ management is internal-only. Forward it temporarily:

```sh
kubectl port-forward -n rabbitmq svc/rabbitmq-management 15672:15672
```

Open <http://localhost:15672> and sign in with the credentials in
`rabbitmq-credentials`. Stop the forward with `Ctrl+C`. MongoDB and the backend
are cluster-internal.
