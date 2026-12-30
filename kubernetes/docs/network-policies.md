# Network policies

Policies in `kubernetes/network-policies/` are grouped by namespace. Each
namespace has a default-deny policy and allows only the application traffic
needed for its workloads:

- Frontend accepts HTTP and can reach the backend and cluster DNS.
- Backend accepts traffic from the frontend and can reach MongoDB, RabbitMQ,
  and cluster DNS.
- MongoDB accepts traffic from the backend and the backup Job. Its egress is
  limited to itself and cluster DNS.
- RabbitMQ accepts AMQP from the backend and can reach cluster DNS.

MongoDB uses TLS. The backup Job connects with a separate read-only MongoDB
account. RabbitMQ management is not allowed from the backend and remains for
operator access only.

NetworkPolicies require a cluster network plugin that enforces them. On
Minikube, enable enforcement before deploying:

```sh
minikube addons enable network-policy -p minikube
```

On K3s, confirm the installed CNI enforces NetworkPolicies; do not assume every
cluster network configuration does. The deployment script and manual K3s
instructions apply all policies with:

```sh
kubectl apply -f kubernetes/network-policies/
```

## Test frontend access

The frontend is allowed to call the backend, but it should **not** connect
directly to MongoDB or RabbitMQ. This test starts a temporary pod with the
frontend's namespace and label, then tries those direct connections. The
connection attempts are expected to be blocked by the policies.

First make sure MongoDB and RabbitMQ are running; otherwise a failed connection
would not prove that the NetworkPolicies blocked it.

```sh
kubectl get pods -n mongodb -l app.kubernetes.io/name=mongodb
kubectl get pods -n rabbitmq -l app.kubernetes.io/name=rabbitmq

kubectl run network-policy-check -n frontend \
  --image=busybox:1.36 \
  --labels=app.kubernetes.io/name=frontend \
  --restart=Never --command -- sleep 3600
kubectl wait --for=condition=Ready pod/network-policy-check \
  -n frontend --timeout=60s

# DNS should work; the policies allow frontend pods to use cluster DNS.
kubectl exec -n frontend network-policy-check -- \
  nslookup mongodb.mongodb.svc.cluster.local
kubectl exec -n frontend network-policy-check -- \
  nslookup rabbitmq.rabbitmq.svc.cluster.local
```

If either DNS lookup fails, fix DNS before interpreting the connection tests.

```sh
# Each connection should be blocked. A successful connection means isolation failed.
if kubectl exec -n frontend network-policy-check -- \
  nc -z -w 2 mongodb.mongodb.svc.cluster.local 27017; then
  echo "ERROR: frontend pod reached MongoDB"
else
  echo "Expected: frontend pod cannot reach MongoDB"
fi
if kubectl exec -n frontend network-policy-check -- \
  nc -z -w 2 rabbitmq.rabbitmq.svc.cluster.local 5672; then
  echo "ERROR: frontend pod reached RabbitMQ"
else
  echo "Expected: frontend pod cannot reach RabbitMQ"
fi

kubectl delete pod network-policy-check -n frontend
```

Then use the frontend normally to confirm its allowed path through the backend
still works. These tests are meaningful only if the cluster's CNI enforces
NetworkPolicies; otherwise the direct connections may succeed.
