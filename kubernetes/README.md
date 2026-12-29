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

The MongoDB StatefulSet's persistent volume survives pod restarts and normal
redeployments, but it belongs to Minikube and is not a backup if the cluster is
deleted. A daily CronJob writes compressed `mongodump` archives to
`$HOME/kubernetes-assignment-backups` on the Mac through a Minikube host mount.
Keep that folder outside the repository and any synced folder. Backups are not
automatically deleted, so monitor the folder's disk usage.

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

### 2. Assign workloads to the nodes

The workers are dedicated using their existing `role` labels. The backup job
runs on the primary `minikube` node:

| Node | Role | Workloads |
| --- | --- | --- |
| `minikube-m03` | `worker-assignment-a` | Frontend and backend |
| `minikube-m04` | `worker-assignment-b` | MongoDB and RabbitMQ |
| `minikube` | `control-plane` | MongoDB backup jobs |

The worker workload manifests select the appropriate `role` and tolerate a
matching `NoSchedule` taint. A toleration allows a pod onto a tainted node; the
node selector chooses which node it uses. Confirm the labels, then taint the
workers:

```sh
kubectl get nodes -L role
kubectl taint nodes minikube-m03 workload=application:NoSchedule
kubectl taint nodes minikube-m04 workload=data:NoSchedule
```

The taints are cluster configuration and are not applied by
`kubernetes/deploy.sh`. If you need to remove them, run:

```sh
kubectl taint nodes minikube-m03 workload-
kubectl taint nodes minikube-m04 workload-
```

MongoDB and RabbitMQ use persistent volumes. Choose their worker placement
before their claims are provisioned: a locally provisioned volume may be tied
to the node where it was created. Before moving an existing StatefulSet, check
the bound PV's node affinity and back up any data you need to keep.

The backup CronJob is pinned to the primary `minikube` node with a hostname
selector. The `minikube mount` command exposes the Mac backup folder to that
node, and `hostPath` is node-local; the directory would not be available if the
CronJob ran on `minikube-m04`.

### 3. Prepare the local MongoDB backup folder

The deploy script calls `scripts/mongodb-backup.sh --ensure-mount` to create
the host folder and marker and start `minikube mount` in the background when
needed. It waits for the mount before applying workloads. The mount process
must remain alive while Minikube is expected to create backups; its log is
written to `$HOME/.minikube/kubernetes-assignment-backup-mount.log`. The same
script's default mode runs `mongodump` inside the backup CronJob.

```sh
./kubernetes/deploy.sh
```

The marker makes the backup job fail rather than accidentally writing archives
to Minikube's own filesystem when the host folder is not mounted. The CronJob
runs daily at 02:00 Europe/Berlin time, but only while Minikube and this mount
are running. A run missed by up to 24 hours can start when the cluster returns.

### 4. Prepare credentials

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

### 5. Build the application images in Minikube

Build the images on all Minikube nodes so the Deployments can use them without
a remote registry. The application pods run on worker nodes, so building only
on the control-plane node would leave those workers without the images:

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

### 6. Deploy the application

```sh
./kubernetes/deploy.sh
```

The script checks the Minikube context, required images, and local Secret files.
It applies the namespace, configuration, and Services first, then deploys the
database workloads and waits for RabbitMQ and MongoDB to become ready before
deploying the backend and frontend.

The script also applies the MongoDB backup CronJob. To run a backup immediately
instead of waiting for the next scheduled run:

```sh
kubectl create job \
  "mongodb-backup-manual-$(date -u +%Y%m%d%H%M%S)" \
  --from=cronjob/mongodb-backup \
  -n kubernetes-assignment
```

Check for a completed job with `kubectl get jobs -n kubernetes-assignment` and
confirm that a timestamped `.archive.gz` file appeared in
`$HOME/kubernetes-assignment-backups`.

The backup logic lives in `kubernetes/scripts/mongodb-backup.sh`. The deploy
script publishes it as the `mongodb-backup-script` ConfigMap, which the
CronJob mounts read-only and invokes with `/bin/sh`.

### Restore a backup

Start a fresh Minikube cluster and the host mount above. Apply the namespace,
MongoDB Secret, initialization ConfigMap, MongoDB Service, and MongoDB
StatefulSet, then wait for MongoDB:

```sh
kubectl apply -f kubernetes/namespace.yaml
kubectl apply -f kubernetes/secrets/mongodb-secret.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml \
  -f kubernetes/services/mongodb.yaml \
  -f kubernetes/workloads/mongodb.yaml
kubectl rollout status statefulset/mongodb -n kubernetes-assignment --timeout=5m
```

Copy the chosen archive into the MongoDB pod and restore it into the fresh,
empty database (replace the filename with the archive you want to restore):

```sh
kubectl cp "$HOME/kubernetes-assignment-backups/order_processing-YYYYMMDDTHHMMSSZ.archive.gz" \
  kubernetes-assignment/mongodb-0:/tmp/order_processing.archive.gz
kubectl exec -n kubernetes-assignment mongodb-0 -- sh -c \
  'mongorestore --host 127.0.0.1 --username "$MONGO_APP_USERNAME" --password "$MONGO_APP_PASSWORD" --authenticationDatabase order_processing --db order_processing --archive=/tmp/order_processing.archive.gz --gzip'
```

After verifying the restored data, run `./kubernetes/deploy.sh` to deploy the
remaining workloads. The database credentials are initialized from the local
Secret; the archive contains the `order_processing` data.

## Local GitHub Actions deployment

`.github/workflows/local-minikube-cicd.yml` runs backend tests, frontend lint
and build on manual dispatches, builds commit-tagged images on all Minikube
nodes, and deploys only after the image builds succeed. It runs on pushes to
`main` and manual workflow dispatches.

`.github/workflows/pull-request-checks.yml` runs backend tests, frontend lint
and build, strict Kubernetes manifest schema validation, and both container
image builds for pull requests targeting `main`. It uses a GitHub-hosted runner
and does not deploy to Minikube.

To block merges when these checks fail, configure a ruleset or branch protection
rule for `main` in **Settings > Rules > Rulesets** (or **Settings > Branches**):
require a pull request and require the **Validate** status check to pass. The
workflow must first be merged into `main`; then run it on a pull request so the
`Validate` check is available to select in the rule.

The workflow requires a GitHub Actions **self-hosted runner** on this Mac with
the custom `minikube` label. Register it from the repository's
**Settings > Actions > Runners** page and keep the runner online. Run it as the
same macOS user that owns the Minikube context and backup mount. The workflow
uses GitHub Actions to trigger and report the run, but tests, image builds, and
deployment execute on the local runner.

The cluster must already be running, the MongoDB backup mount must be active,
and both Kubernetes Secrets must already exist. The deploy script applies local
Secret files when present; otherwise it verifies the corresponding Secrets are
already in the cluster. Secret values are not stored in GitHub Actions.

The deployed image tags contain the full Git commit SHA, so you can inspect
which version is running with:

```sh
kubectl get deployments backend frontend -n kubernetes-assignment \
  -o custom-columns=NAME:.metadata.name,IMAGE:.spec.template.spec.containers[0].image
```

Protect `main` and do not run untrusted pull-request workflows on this
self-hosted runner: workflow code can access the local machine and Minikube.

The frontend is exposed on NodePort `30081` (Service port `80`). Get a URL
Minikube can reach from your machine with:

```sh
minikube service frontend --url -n kubernetes-assignment
```

Open the printed URL in a browser. The RabbitMQ management dashboard is exposed
on NodePort `31672` (Service port `15672`). Get its Minikube-accessible URL with:

```sh
minikube service rabbitmq-management --url -n kubernetes-assignment
```

Open the printed URL and sign in with the credentials in the
`rabbitmq-credentials` Secret. The backend remains internal on port `8080`; the
frontend's nginx proxy sends `/api` requests to it. RabbitMQ's AMQP port `5672`
and MongoDB's port `27017` remain internal to the cluster. MongoDB's port is not
bound on the host, so it does not conflict with a MongoDB installation on your
machine.
