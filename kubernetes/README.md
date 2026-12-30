# Kubernetes deployment

Deploys the frontend, backend, MongoDB, and RabbitMQ to Minikube or K3s.
MongoDB and RabbitMQ use persistent volumes. The Minikube deployment includes
a scheduled MongoDB backup.

Run commands from the repository root.

## Prerequisites

Have `kubectl` and either Minikube with a working container driver or a
configured K3s cluster. MongoDB TLS setup also requires `openssl` and Java
`keytool`; building images requires the container tooling for the selected
cluster.

## Choose a guide

- [Set up Minikube](./docs/minikube-setup.md) — create nodes, label and taint
  workers, build images, and deploy.
- [Set up K3s](./docs/k3s-setup.md) — configure a K3s cluster and apply
  manifests manually.
- [Back up, restore, or migrate MongoDB](./docs/mongodb-backup-restore.md) —
  run scheduled or immediate backups, restore an archive, or migrate from the
  old shared namespace.
- [Configure and verify NetworkPolicies](./docs/network-policies.md) —
  understand the per-namespace rules and test isolation.
- [Configure local GitHub Actions](./docs/local-ci.md) — use a self-hosted
  Minikube runner and the GitHub-hosted pull-request workflow.

## Project layout

| Path | Contents |
| --- | --- |
| `services/` | Kubernetes Services |
| `workloads/` | Deployments, StatefulSets, and CronJobs |
| `configmaps/` | Runtime configuration and MongoDB initialization |
| `secrets/` | Local Secret manifests; templates are in `secrets/examples/` |
| `network-policies/` | Per-namespace isolation and allowed application traffic |
| `scripts/` | MongoDB TLS preparation and backup scripts |

Each component has its own namespace. Application Deployments and StatefulSets
are configured as single replicas. The frontend's nginx proxy uses the
in-cluster backend Service; MongoDB's application and backup users are scoped
to the `order_processing` database. MongoDB initialization scripts run only
for an empty data directory, and changing a Secret does not rotate credentials
in an initialized database.

## Secrets and configuration

Real Secret files are ignored by Git; the tracked files under
`secrets/examples/` are templates. Copy them to the ignored filenames, replace
all placeholders, and keep each template's `metadata.namespace`:

```sh
cp kubernetes/secrets/examples/rabbitmq-secret.example.yaml kubernetes/secrets/rabbitmq-secret.yaml
cp kubernetes/secrets/examples/mongodb-secret.example.yaml kubernetes/secrets/mongodb-secret.yaml
cp kubernetes/secrets/examples/backend-secret.example.yaml kubernetes/secrets/backend-secret.yaml
```

Use the same app password in the MongoDB Secret and backend URI. The backend's
RabbitMQ credentials must match the RabbitMQ Secret. MongoDB also needs a
distinct backup user and TLS-enabled `MONGO_BACKUP_URI`. Generate MongoDB TLS
material for the selected cluster with:

```sh
bash kubernetes/scripts/prepare-mongodb-tls.sh
```

The private CA files are stored outside the repository at
`$HOME/.kubernetes-assignment/mongodb-tls`. The script refuses to overwrite an
existing CA. Never commit the private key or real Secret files.

Kubernetes Secret YAML is readable (base64 is only encoding); restrict cluster
access and enable encryption at rest. For an optional encrypted local copy,
install `age` and generate a key:

```sh
brew install age
mkdir -p "$HOME/.config/age" "$HOME/kubernetes-assignment-secrets"
age-keygen -o "$HOME/.config/age/kubernetes-assignment.key"
chmod 600 "$HOME/.config/age/kubernetes-assignment.key"
```

Encrypt a Secret outside the repository (change filenames for other Secrets):

```sh
age -r "$(age-keygen -y "$HOME/.config/age/kubernetes-assignment.key")" \
  -o "$HOME/kubernetes-assignment-secrets/mongodb-secret.yaml.age" \
  kubernetes/secrets/mongodb-secret.yaml
age -d -i "$HOME/.config/age/kubernetes-assignment.key" \
  -o kubernetes/secrets/mongodb-secret.yaml \
  "$HOME/kubernetes-assignment-secrets/mongodb-secret.yaml.age"
```

Keep the private key and encrypted copies outside the repository and back up
the key securely. Decrypt before deploying. Do not commit the key, plaintext
Secret, or encrypted copy.
