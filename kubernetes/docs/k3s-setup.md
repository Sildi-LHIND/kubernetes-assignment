# K3s setup

`kubernetes/deploy.sh` and the local backup mount are Minikube-specific. This
guide applies the manifests manually to K3s. Run commands from the repository
root.

## 1. Start K3s and configure kubectl

On the K3s server:

```sh
sudo systemctl enable --now k3s
mkdir -p "$HOME/.kube"
sudo install -m 600 -o "$(id -u)" -g "$(id -g)" \
  /etc/rancher/k3s/k3s.yaml "$HOME/.kube/k3s.yaml"
export KUBECONFIG="$HOME/.kube/k3s.yaml"
kubectl get nodes
kubectl get storageclass
```

For a remote K3s cluster, use a kubeconfig whose server address is reachable
from this machine. MongoDB and RabbitMQ need a default `ReadWriteOnce`
StorageClass; K3s normally provides `local-path`. Confirm that the cluster's
network plugin enforces NetworkPolicies.

## 2. Label workload nodes

The workloads expect an application node and a separate data node. Use actual
K3s node names:

```sh
kubectl label node <app-node> role=worker-assignment-a
kubectl label node <data-node> role=worker-assignment-b
kubectl get nodes -L role
```

For a single-node cluster, adjust or remove the `nodeSelector` fields in the
workload manifests so both roles can schedule on that node.

## 3. Build and import images

Build each image and import it into every K3s node where its pods can run. For
a local K3s server:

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
nodes, or use a registry available to the cluster.

## 4. Create Secrets and deploy

Create and fill in the ignored Secret manifests as described in the
[Kubernetes README](../README.md#secrets-and-configuration). Generate TLS
material for the selected K3s context:

```sh
bash kubernetes/scripts/prepare-mongodb-tls.sh
```

Apply the namespace, Secrets, ConfigMaps, policies, Services, and workloads:

```sh
kubectl apply -f kubernetes/namespace.yaml
kubectl apply -f kubernetes/secrets/rabbitmq-secret.yaml \
  -f kubernetes/secrets/mongodb-secret.yaml \
  -f kubernetes/secrets/backend-secret.yaml
kubectl apply -f kubernetes/configmaps/backend-configmap.yaml \
  -f kubernetes/configmaps/frontend-configmap.yaml \
  -f kubernetes/configmaps/mongodb-init-configmap.yaml
kubectl apply -f kubernetes/network-policies/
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

The MongoDB backup CronJob is not included: it is pinned to the Minikube
hostname and uses Minikube's host mount. Configure a K3s-appropriate backup
destination and node path before enabling it. For policy verification, see
[Network policies](./network-policies.md).

## Access the services

The frontend is available at `http://<k3s-node-ip>:30081`. Access RabbitMQ
management through a temporary port forward:

```sh
kubectl port-forward -n rabbitmq svc/rabbitmq-management 15672:15672
```

Open <http://localhost:15672>. MongoDB and the backend remain cluster-internal.
