# MongoDB backup and restore

These instructions apply to Minikube. The K3s guide does not install the
backup CronJob because it relies on Minikube's node and host mount.

## Backup overview

- MongoDB data lives on a persistent volume. It survives pod restarts, but not
  deletion of the Minikube cluster.
- A CronJob backs up `order_processing` daily at **02:00 Europe/Berlin**.
- Archives are written to `$HOME/kubernetes-assignment-backups` on the Mac.
- The backup Job runs on `minikube`; the cluster and host mount must be up.
  A missed run may start when the cluster returns, for up to 24 hours.
- Archives are not automatically deleted. Monitor the backup folder.

The deployment publishes `kubernetes/scripts/mongodb-backup.sh` as a
read-only ConfigMap. Its mount marker prevents writing archives to Minikube's
own storage by mistake.

## Create a backup now

Start the host mount if needed, then create a one-time Job from the CronJob:

```sh
/bin/sh kubernetes/scripts/mongodb-backup.sh --ensure-mount

JOB="mongodb-backup-manual-$(date -u +%Y%m%d%H%M%S)"
kubectl create job "$JOB" --from=cronjob/mongodb-backup -n mongodb
kubectl wait --for=condition=complete "job/$JOB" -n mongodb --timeout=5m
kubectl logs "job/$JOB" -n mongodb
ls -lt "$HOME/kubernetes-assignment-backups"
```

The Job log reports the archive path; its filename contains a UTC timestamp.

## Restore a backup

> **Warning:** This replaces collections in the selected archive. Keep
> MongoDB running, but stop the backend to prevent writes during restore.

Run the following steps in the **same terminal** so the original backend
replica count is preserved.

1. Prepare the mount, save the replica count, and stop the backend:

   ```sh
   /bin/sh kubernetes/scripts/mongodb-backup.sh --ensure-mount
   BACKEND_REPLICAS="$(kubectl get deployment backend -n backend -o jsonpath='{.spec.replicas}')"
   kubectl scale deployment/backend -n backend --replicas=0
   kubectl wait --for=delete pod -l app.kubernetes.io/name=backend \
     -n backend --timeout=2m
   ```

2. Create a safety backup of the current data:

   ```sh
   JOB="mongodb-backup-before-restore-$(date -u +%Y%m%d%H%M%S)"
   kubectl create job "$JOB" --from=cronjob/mongodb-backup -n mongodb
   kubectl wait --for=condition=complete "job/$JOB" -n mongodb --timeout=5m
   kubectl logs "job/$JOB" -n mongodb
   ```

3. Choose an archive and copy it to the MongoDB pod. Replace the example
   timestamp with the file you want:

   ```sh
   ls -lt "$HOME/kubernetes-assignment-backups"
   ARCHIVE="$HOME/kubernetes-assignment-backups/order_processing-YYYYMMDDTHHMMSSZ.archive.gz"
   test -s "$ARCHIVE"
   kubectl cp "$ARCHIVE" \
     mongodb/mongodb-0:/tmp/order_processing-restore.archive.gz
   ```

4. Validate the archive with a dry run. This does not change database data:

   ```sh
   kubectl exec -n mongodb mongodb-0 -- sh -c '
   mongorestore --dryRun --verbose \
     --host 127.0.0.1 \
     --ssl --sslCAFile=/etc/mongodb-tls/ca.crt \
     --username "$MONGO_APP_USERNAME" \
     --password "$MONGO_APP_PASSWORD" \
     --authenticationDatabase order_processing \
     --db order_processing \
     --drop \
     --archive=/tmp/order_processing-restore.archive.gz \
     --gzip
   '
   ```

5. If the dry run succeeds and the archive is correct, restore it:

   ```sh
   kubectl exec -n mongodb mongodb-0 -- sh -c '
   mongorestore \
     --host 127.0.0.1 \
     --ssl --sslCAFile=/etc/mongodb-tls/ca.crt \
     --username "$MONGO_APP_USERNAME" \
     --password "$MONGO_APP_PASSWORD" \
     --authenticationDatabase order_processing \
     --db order_processing \
     --drop \
     --archive=/tmp/order_processing-restore.archive.gz \
     --gzip
   '
   ```

   `--drop` replaces each collection in the archive before restoring it.
   Collections not present in the archive are left alone.

6. Verify the data and restart the backend at its original replica count:

   ```sh
   kubectl exec -n mongodb mongodb-0 -- sh -c '
   mongosh --quiet --host 127.0.0.1 \
     --tls --tlsCAFile /etc/mongodb-tls/ca.crt \
     --username "$MONGO_APP_USERNAME" \
     --password "$MONGO_APP_PASSWORD" \
     --authenticationDatabase order_processing \
     order_processing \
     --eval "print(\"orders: \" + db.orders.countDocuments())"
   '
   kubectl scale deployment/backend -n backend --replicas="$BACKEND_REPLICAS"
   kubectl rollout status deployment/backend -n backend --timeout=5m
   ```

Do not delete the MongoDB pod or PVC to restore a backup. The PVC holds the
database files. Also, do not drop the entire `order_processing` database for
this procedure: its application and backup users are defined there. If
collections absent from the archive need removal, identify and drop only those
collections separately.

### Example: restore the December 30, 11:59 UTC backup

- **Archive:** `$HOME/kubernetes-assignment-backups/order_processing-20261230T115900Z.archive.gz`
- **Before restore:** 6 orders
- **Safety backup:** `$HOME/kubernetes-assignment-backups/order_processing-20261230T121253Z.archive.gz`
- **Archive contents:** the `orders` collection, containing 2 documents
- **After restore:** `orders` was replaced using `--drop`; 2 orders were verified

To select that archive in the restore steps above, set:

```sh
ARCHIVE="$HOME/kubernetes-assignment-backups/order_processing-20261230T115900Z.archive.gz"
```

## Migrate an existing Minikube deployment

The security update moves MongoDB and RabbitMQ to separate namespaces, which
creates new PVCs. Preserve the old MongoDB PVC until the migration is verified.
RabbitMQ queue files are not migrated; pending orders are re-enqueued from
MongoDB, while parked order status remains in MongoDB.

1. Stop order writes and back up using the old deployment:

   ```sh
   kubectl scale deployment/backend -n kubernetes-assignment --replicas=0
   JOB="mongodb-backup-migration-$(date -u +%Y%m%d%H%M%S)"
   kubectl create job "$JOB" --from=cronjob/mongodb-backup -n kubernetes-assignment
   kubectl wait --for=condition=complete "job/$JOB" \
     -n kubernetes-assignment --timeout=5m
   kubectl logs "job/$JOB" -n kubernetes-assignment
   ```

2. Confirm the archive exists, stop old workloads, and free NodePorts:

   ```sh
   ls -lt "$HOME/kubernetes-assignment-backups"
   kubectl scale statefulset/mongodb statefulset/rabbitmq \
     --replicas=0 -n kubernetes-assignment
   kubectl scale deployment/frontend --replicas=0 -n kubernetes-assignment
   kubectl delete service frontend rabbitmq-management -n kubernetes-assignment
   ```

3. Update the ignored Secret manifests for the new namespaces and keys. Keep
   app and RabbitMQ credentials unchanged. Generate TLS material, then apply
   the new MongoDB resources:

   ```sh
   bash kubernetes/scripts/prepare-mongodb-tls.sh
   kubectl apply -f kubernetes/network-policies/
   kubectl apply -f kubernetes/secrets/mongodb-secret.yaml \
     -f kubernetes/configmaps/mongodb-init-configmap.yaml \
     -f kubernetes/services/mongodb.yaml \
     -f kubernetes/workloads/mongodb.yaml
   kubectl rollout status statefulset/mongodb -n mongodb --timeout=5m
   ```

4. Restore the archive using the steps above. Before starting the new backend,
   reset `publishedAt` on pending orders so the publisher re-enqueues them to
   the empty RabbitMQ instance:

   ```sh
   kubectl exec -n mongodb mongodb-0 -- sh -c '
   mongosh --quiet --host localhost \
     --tls --tlsCAFile /etc/mongodb-tls/ca.crt \
     --username "$MONGO_APP_USERNAME" \
     --password "$MONGO_APP_PASSWORD" \
     --authenticationDatabase order_processing order_processing \
     --eval "db.orders.updateMany({status: \"PENDING\"}, {\$unset: {publishedAt: \"\"}})"
   '
   ```

5. Run `./kubernetes/deploy.sh`, verify orders and services, then remove the
   old `kubernetes-assignment` namespace. Deleting it also deletes its old
   PVCs and data.
