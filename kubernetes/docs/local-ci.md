# Local GitHub Actions deployment

## Workflows

- **`local-minikube-cicd.yml`** — runs on pushes to `main` and manual
  dispatches; a Mac runner labeled `minikube` tests, builds images, and deploys.
- **`pull-request-checks.yml`** — runs backend tests, frontend lint/build,
  manifest validation, and image builds on GitHub-hosted runners; it does not
  deploy.

## Setup

- Register a self-hosted runner in **Settings > Actions > Runners**. Run it as
  the macOS user that owns Minikube.
- Before deploying, keep Minikube, the backup mount, component Secrets, and
  MongoDB TLS Secrets available. The deploy script applies local Secret files
  or checks that the Secrets exist in the cluster; values are not stored in
  GitHub Actions.

## Security

- Require **Validate** in branch protection after the PR workflow has run.
- Do not run untrusted PR workflows on the self-hosted runner; they can access
  the Mac and Minikube.
