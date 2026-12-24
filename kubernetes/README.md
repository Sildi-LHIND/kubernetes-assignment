# RabbitMQ

The RabbitMQ StatefulSet runs one replica and stores broker data in a persistent
volume. It expects a `rabbitmq-credentials` Secret with `username` and
`password` keys. Set your own credentials in the ignored local file
`rabbitmq-secret.yaml` (use `rabbitmq-secret.example.yaml` as a reference), then
create the Secret in the namespace where RabbitMQ will run:

```sh
kubectl apply -f kubernetes/rabbitmq-secret.yaml
```

Then apply the RabbitMQ manifest:

```sh
kubectl apply -f kubernetes/rabbitmq.yaml
```

The headless `rabbitmq` service provides in-cluster access on port `5672` for
AMQP and port `15672` for the management UI. Configure the backend with
`SPRING_RABBITMQ_HOST=rabbitmq`, `SPRING_RABBITMQ_PORT=5672`, and the same
username and password stored in the Secret.

The cluster must have a default StorageClass capable of provisioning
`ReadWriteOnce` volumes, or a suitable StorageClass must be set on the PVC
template.
