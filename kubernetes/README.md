# Kubernetes deployment

Runs the frontend, backend, MongoDB, and RabbitMQ on Minikube or K3s. MongoDB
and RabbitMQ use persistent volumes; MongoDB has scheduled backups on Minikube.

Run the commands below from the repository root.

## Contents

- [Project layout](#project-layout)
- [Secrets and configuration](#secrets-and-configuration)
- [Deploy on Minikube](#run-on-minikube)
- [Deploy on K3s](#run-on-k3s)
- [MongoDB backup and restore](#mongodb-backup-and-restore)
- [Verify network isolation](#verify-network-isolation)
- [Local GitHub Actions deployment](#local-github-actions-deployment)
- [Access the services](#access-the-services)

## Project layout

| Directory | Contents |
| --- | --- |
| `services/` | Kubernetes Services |
| `workloads/` | Deployments, StatefulSets, and CronJobs |
| `configmaps/` | Runtime configuration and MongoDB initialization |
| `secrets/` | Local Secret manifests; examples are in `secrets/examples/` |
| `network-policies.yaml` | Namespace isolation and allowed application traffic |

Application Deployments and StatefulSets run as single replicas.

## Secrets and configuration

Each component has its own namespace. Real Secret files stay local and are
ignored by Git; tracked files in `secrets/examples/` are templates. Kubernetes
Secret YAML is readable (base64 is only encoding), so restrict cluster access
and enable encryption at rest.

For an optional local encrypted copy, install `age`, generate a key once, and
keep both the key and encrypted copy outside the repository:

```sh
brew install age
mkdir -p "$HOME/.config/age" "$HOME/kubernetes-assignment-secrets"
age-keygen -o "$HOME/.config/age/kubernetes-assignment.key"
chmod 600 "$HOME/.config/age/kubernetes-assignment.key"
```

Encrypt and later decrypt the MongoDB Secret with that key (change filenames
for RabbitMQ):

```sh
age -r "$(age-keygen -y "$HOME/.config/age/kubernetes-assignment.key")" \
  -o "$HOME/kubernetes-assignment-secrets/mongodb-secret.yaml.age" \
  kubernetes/secrets/mongodb-secret.yaml
age -d -i "$HOME/.config/age/kubernetes-assignment.key" \
  -o kubernetes/secrets/mongodb-secret.yaml \
  "$HOME/kubernetes-assignment-secrets/mongodb-secret.yaml.age"
```

The private key is required to decrypt; back it up securely. Decrypt before
deploying. Never commit the key, plaintext Secret, or encrypted copy.

The backend gets non-sensitive settings from `configmaps/backend-configmap.yaml`
and credentials from the MongoDB and RabbitMQ Secrets. The frontend's nginx
proxy uses the in-cluster `backend` Service. MongoDB is a standalone instance;
its application user is limited to `order_processing`. Initialization scripts
run only for an empty data directory, and changing a Secret does not rotate
credentials in an initialized database.

MongoDB requires TLS. NetworkPolicies allow database access from the backend
and the scheduled backup Job (read-only database user); RabbitMQ accepts AMQP
traffic from the backend only. These policies require a NetworkPolicy-capable
cluster network plugin.

## Run on Minikube

Use the `minikube` kubectl context. Run commands from the repository root.

### 1. Start Minikube

Start Minikube and check that its nodes are ready:

```sh
minikube start
kubectl config use-context minikube
kubectl get nodes
```

MongoDB and RabbitMQ require a default `ReadWriteOnce` StorageClass.
Enable NetworkPolicy enforcement in Minikube before deploying:

```sh
minikube addons enable network-policy -p minikube
```

### 2. Assign workloads to the nodes

Workloads use the existing node labels; the backup job runs on `minikube`:

| Node | Role | Workloads |
| --- | --- | --- |
| `minikube-m03` | `worker-assignment-a` | Frontend and backend |
| `minikube-m04` | `worker-assignment-b` | MongoDB and RabbitMQ |
| `minikube` | `control-plane` | MongoDB backup jobs |

Check the labels and taint the workers. The workload manifests select the
matching `role` and tolerate these taints:

```sh
kubectl get nodes -L role
kubectl taint nodes minikube-m03 workload=application:NoSchedule
kubectl taint nodes minikube-m04 workload=data:NoSchedule
```

`deploy.sh` does not manage these taints. Remove them with:

```sh
kubectl taint nodes minikube-m03 workload-
kubectl taint nodes minikube-m04 workload-
```

Choose MongoDB and RabbitMQ placement before provisioning their claims; local
volumes may be tied to a node. Before moving a StatefulSet, check PV node
affinity and back up needed data. The backup CronJob is pinned to `minikube`
because its `hostPath` mount is node-local.

### 3. Prepare the local backup folder

Prepare the host folder and Minikube mount (the deploy script does this too):

```sh
/bin/sh kubernetes/scripts/mongodb-backup.sh --ensure-mount
```

Keep the mount running for backups. Its log is at
`$HOME/.minikube/kubernetes-assignment-backup-mount.log`. A marker prevents
writing backups to Minikube storage if the host mount is missing.

### 4. Create credentials

Create the ignored Secret manifests from the templates and replace the
placeholders. Keep each `metadata.namespace` as shown in its template:

```sh
cp kubernetes/secrets/examples/rabbitmq-secret.example.yaml kubernetes/secrets/rabbitmq-secret.yaml
cp kubernetes/secrets/examples/mongodb-secret.example.yaml kubernetes/secrets/mongodb-secret.yaml
cp kubernetes/secrets/examples/backend-secret.example.yaml kubernetes/secrets/backend-secret.yaml
```

Set the same app password in `mongodb-secret.yaml` and the backend URI; make
the backend RabbitMQ username/password match `rabbitmq-secret.yaml`. The MongoDB
Secret also needs a distinct backup user and TLS-enabled `MONGO_BACKUP_URI`.
Never commit the real Secret files.

Generate the MongoDB TLS certificate and apply the TLS Secrets to the selected
cluster:

```sh
bash kubernetes/scripts/prepare-mongodb-tls.sh
```

The private CA files are stored under `$HOME/.kubernetes-assignment/mongodb-tls`,
outside the repository. The script refuses to overwrite an existing CA.

### 5. Build the application images

Build both images on all nodes so worker pods can use them without a registry:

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

### 6. Deploy

```sh
./kubernetes/deploy.sh
```

The script checks the context, images, and Secrets, then deploys the database
and application workloads in dependency order. Existing installations from the
old shared namespace must be migrated first; see [Migrate an existing Minikube
deployment](#migrate-an-existing-minikube-deployment) before running it.

### Verify network isolation

The backend's working order flow verifies that it can use MongoDB over TLS and
publish to RabbitMQ. To verify that a frontend-labeled pod cannot bypass the
backend and reach either service:

```sh
kubectl run network-policy-check -n frontend \
  --image=busybox:1.36 \
  --labels=app.kubernetes.io/name=frontend \
  --restart=Never --command -- sleep 3600
kubectl exec -n frontend network-policy-check -- \
  nc -z -w 2 mongodb.mongodb.svc.cluster.local 27017
kubectl exec -n frontend network-policy-check -- \
  nc -z -w 2 rabbitmq.rabbitmq.svc.cluster.local 5672
kubectl delete pod network-policy-check -n frontend
```

Both `nc` checks should fail; the application order flow should still work.
The short-lived backup Job is the only additional MongoDB network client and
uses a separate read-only MongoDB account. These results are meaningful only
when the cluster's CNI enforces NetworkPolicies.

## Run on K3s

`kubernetes/deploy.sh` and the backup mount are Minikube-specific; use the
manual apply steps below for K3s. Start the K3s service, configure kubectl to
use its kubeconfig, and verify the cluster. On the K3s server:

```sh
sudo systemctl enable --now k3s
mkdir -p "$HOME/.kube"
sudo install -m 600 -o "$(id -u)" -g "$(id -g)" \
  /etc/rancher/k3s/k3s.yaml "$HOME/.kube/k3s.yaml"
export KUBECONFIG="$HOME/.kube/k3s.yaml"
kubectl get nodes
kubectl get storageclass
```

For a remote K3s cluster, use a kubeconfig with a server address reachable
from this machine. MongoDB and RabbitMQ require a default `ReadWriteOnce`
StorageClass; K3s normally provides `local-path`. Confirm that the cluster's
network plugin enforces NetworkPolicies before applying them.

The workloads expect an application node labeled `role=worker-assignment-a`
and a data node labeled `role=worker-assignment-b`. Label the nodes (use actual
K3s node names):

```sh
kubectl label node <app-node> role=worker-assignment-a
kubectl label node <data-node> role=worker-assignment-b
```

For a single-node cluster, adjust or remove the `nodeSelector` fields in the
workload manifests so both roles can schedule on that node.

Build the images and import each into every K3s node where the app pods may
run. For a local K3s server:

```sh
docker build -t kubernetes-assignment-backend:latest \
  -f kubernetes-assignment-backend/Containerfile kubernetes-assignment-backend
docker save -o /tmp/kubernetes-assignment-backend.tar kubernetes-assignment-backend:latest
sudo k3s ctr images import /tmp/kubernetes-assignment-backend.tar

docker build -t kubernetes-assignment-frontend:latest \
  -f kubernetes-assignment-frontend/Containerfile kubernetes-assignment-frontend
docker save -o /tmp/kubernetes-assignment-frontend.tar kubernetes-assignment-frontend:latest
sudo k3s ctr images import /tmp/kubernetes-assignment-frontend.tar
```

For remote worker nodes, transfer and import the same image archives on those
nodes, or use a registry accessible to the cluster. Create the local Secrets
as described above and generate the TLS Secrets for the selected K3s context:

```sh
bash kubernetes/scripts/prepare-mongodb-tls.sh
kubectl apply -f kubernetes/namespace.yaml
kubectl apply -f kubernetes/secrets/rabbitmq-secret.yaml \
  -f kubernetes/secrets/mongodb-secret.yaml \
  -f kubernetes/secrets/backend-secret.yaml
kubectl apply -f kubernetes/configmaps/backend-configmap.yaml \
  -f kubernetes/configmaps/frontend-configmap.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml
kubectl apply -f kubernetes/network-policies.yaml
kubectl apply -f kubernetes/services/
kubectl apply -f kubernetes/workloads/rabbitmq.yaml \
  -f kubernetes/workloads/mongodb.yaml
kubectl rollout status statefulset/rabbitmq -n rabbitmq --timeout=5m
kubectl rollout status statefulset/mongodb -n mongodb --timeout=5m
kubectl apply -f kubernetes/workloads/backend.yaml \
  -f kubernetes/workloads/frontend.yaml
kubectl rollout status deployment/backend -n backend --timeout=5m
kubectl rollout status deployment/frontend -n frontend --timeout=5m
```

The MongoDB backup CronJob is not included in this K3s deployment: it is pinned
to the Minikube hostname and writes through Minikube's host mount. Configure a
K3s-appropriate backup destination and node path before enabling it. The
frontend is available at `http://<k3s-node-ip>:30081`. Access RabbitMQ
management only through `kubectl port-forward -n rabbitmq svc/rabbitmq-management 15672:15672`.

## MongoDB backup and restore

### How backups work

The persistent volume survives restarts and redeployments, but is lost with
the Minikube cluster. A daily CronJob runs `mongodump` for `order_processing`
and writes compressed archives to `$HOME/kubernetes-assignment-backups` on the
Mac. Keep this folder outside the repository and synced folders; archives are
not automatically deleted.

The CronJob runs at **02:00 Europe/Berlin** on `minikube` while the cluster and
host mount are available. A run missed by up to 24 hours may start when the
cluster returns. A mount marker prevents writing to Minikube storage by
mistake. The deployment publishes `scripts/mongodb-backup.sh` as a read-only
`mongodb-backup-script` ConfigMap.

### Run a backup now

Create a one-time Job from the CronJob template (the cluster and host mount
must be running):

```sh
JOB="mongodb-backup-manual-$(date -u +%Y%m%d%H%M%S)"
kubectl create job "$JOB" \
  --from=cronjob/mongodb-backup \
  -n mongodb

kubectl wait --for=condition=complete "job/$JOB" \
  -n mongodb --timeout=5m
kubectl logs "job/$JOB" -n mongodb
ls -lt "$HOME/kubernetes-assignment-backups"
```

The log confirms success; the archive filename includes a UTC timestamp.

### Migrate an existing Minikube deployment

The security update moves MongoDB and RabbitMQ to new namespaces and therefore
creates new PVCs. Back up MongoDB before deploying; the old PVC is kept until
you remove the old namespace. RabbitMQ queue files are not migrated. Pending
orders are re-enqueued from MongoDB after restore; parked order status remains
in MongoDB, but old parking-queue messages are not retained.

1. Stop order writes and create a backup using the old deployment:

   ```sh
   kubectl scale deployment/backend --replicas=0 -n kubernetes-assignment
   JOB="mongodb-backup-migration-$(date -u +%Y%m%d%H%M%S)"
   kubectl create job "$JOB" \
     --from=cronjob/mongodb-backup \
     -n kubernetes-assignment
   kubectl wait --for=condition=complete "job/$JOB" \
     -n kubernetes-assignment --timeout=5m
   kubectl logs "job/$JOB" -n kubernetes-assignment
   ```

2. Confirm the new archive exists. Scale down the old statefulsets to preserve
   their PVCs, and remove old NodePort Services to free their ports:

   ```sh
   ls -lt "$HOME/kubernetes-assignment-backups"
   kubectl scale statefulset/mongodb statefulset/rabbitmq --replicas=0 \
     -n kubernetes-assignment
   kubectl scale deployment/frontend --replicas=0 -n kubernetes-assignment
   kubectl delete service frontend rabbitmq-management -n kubernetes-assignment
   ```

3. Update the ignored local Secret manifests to match the new example
   namespaces and keys. Create `backend-secret.yaml`; keep the app and RabbitMQ
   credentials unchanged. Run the TLS preparation script, then apply only the
   new MongoDB resources:

   ```sh
   bash kubernetes/scripts/prepare-mongodb-tls.sh
   kubectl apply -f kubernetes/network-policies.yaml
   kubectl apply -f kubernetes/secrets/mongodb-secret.yaml \
     -f kubernetes/configmaps/mongodb-init-configmap.yaml \
     -f kubernetes/services/mongodb.yaml \
     -f kubernetes/workloads/mongodb.yaml
   kubectl rollout status statefulset/mongodb -n mongodb --timeout=5m
   ```

4. Restore the archive using the steps below. Before starting the new backend,
   reset `publishedAt` on pending orders so the publisher re-enqueues them to
   the empty RabbitMQ instance:

   ```sh
   kubectl exec -n mongodb mongodb-0 -- sh -c \
     'mongosh --quiet --host localhost --tls --tlsCAFile /etc/mongodb-tls/ca.crt --username "$MONGO_APP_USERNAME" --password "$MONGO_APP_PASSWORD" --authenticationDatabase order_processing order_processing --eval "db.orders.updateMany({status: \"PENDING\"}, {\$unset: {publishedAt: \"\"}})"'
   ```

5. Run `./kubernetes/deploy.sh`, verify orders and services, and only then
   remove the old `kubernetes-assignment` namespace. Deleting it also deletes
   its old PVCs and data.

### Restore a backup

Start Minikube, select its context, and choose an archive. The host mount is
not needed; `kubectl cp` copies the local file to the MongoDB pod:

```sh
minikube start
kubectl config use-context minikube
ls -lh "$HOME/kubernetes-assignment-backups"
```

> **Warning:** Restore only into a fresh, empty database. Applying a StatefulSet
> does not empty an existing database, and `mongorestore` does not remove old
> collections. Existing data may remain or cause duplicate-key errors.

Apply the MongoDB resources and wait for the pod. The MongoDB Secret must
contain the credentials used by the initialization script:

```sh
kubectl apply -f kubernetes/namespace.yaml
bash kubernetes/scripts/prepare-mongodb-tls.sh
kubectl apply -f kubernetes/network-policies.yaml
kubectl apply -f kubernetes/secrets/mongodb-secret.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml \
  -f kubernetes/services/mongodb.yaml \
  -f kubernetes/workloads/mongodb.yaml
kubectl rollout status statefulset/mongodb -n mongodb --timeout=5m
```

Set `ARCHIVE` to the selected filename and copy it to the pod:

```sh
ARCHIVE="$HOME/kubernetes-assignment-backups/order_processing-YYYYMMDDTHHMMSSZ.archive.gz"
test -s "$ARCHIVE"
kubectl cp "$ARCHIVE" \
  mongodb/mongodb-0:/tmp/order_processing.archive.gz
```

Restore the archive into the empty `order_processing` database:

```sh
kubectl exec -n mongodb mongodb-0 -- sh -c \
  'mongorestore --host mongodb.mongodb.svc.cluster.local --tls --tlsCAFile /etc/mongodb-tls/ca.crt --username "$MONGO_APP_USERNAME" --password "$MONGO_APP_PASSWORD" --authenticationDatabase order_processing --db order_processing --archive=/tmp/order_processing.archive.gz --gzip'
```

Verify the restored data, then run `./kubernetes/deploy.sh` to deploy the
remaining workloads. Credentials come from the local Secret.

## Local GitHub Actions deployment

`local-minikube-cicd.yml` runs on pushes to `main` and manual dispatches. A
self-hosted Mac runner labeled `minikube` runs backend tests, frontend lint and
build, builds commit-tagged images on all nodes, and deploys after successful
builds. Register it under **Settings > Actions > Runners** and run it as the
Minikube owner.

`pull-request-checks.yml` runs backend tests, frontend lint/build, manifest
validation, and image builds on GitHub-hosted runners; it does not deploy.
After merging the workflow, require its **Validate** check in branch
protection.

For deployment, Minikube, the backup mount, the three component Secrets, and
the MongoDB TLS Secrets must be available. Local Secret files are applied when
present; otherwise the script checks the target namespaces. Secret values are
not stored in GitHub Actions. Do not run untrusted pull-request workflows on
the self-hosted runner; workflow code can access the Mac and Minikube.

Inspect the deployed image tags (which include the commit SHA):

```sh
kubectl get deployment backend -n backend \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
kubectl get deployment frontend -n frontend \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
```

## Access the services

The frontend is exposed on NodePort `30081` (Service port `80`):

```sh
minikube service frontend -n frontend
```

With the Podman driver on macOS, Minikube provides access through a local
tunnel; keep the command running while using the frontend. Press `Ctrl+C` to
stop it.

RabbitMQ management is internal-only. Forward its port for temporary local
access:

```sh
kubectl port-forward -n rabbitmq svc/rabbitmq-management 15672:15672
```

Keep that command running and open `http://localhost:15672`; sign in with the
credentials from `rabbitmq-credentials`. Stop the forwarding with `Ctrl+C`.
Only the frontend is exposed through a NodePort; backend, RabbitMQ (including
its management interface), and MongoDB remain cluster-internal.
