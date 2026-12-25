# NSTC Exam Registration: a 3-tier app with a full DevOps setup

Students register for the **NSTC test** online. They choose an exam session and a test centre and get a registration number at once. After the fee is checked, an admin confirms the registration and a **roll number** is issued.

The repository holds the application and everything around it: containers, Kubernetes, Terraform, Ansible, a Jenkins + GitHub Actions pipeline, UI tests, security scans and monitoring.

| Tier | Technology | Folder | Container |
|------|-----------|--------|-----------|
| Presentation | HTML, CSS, JavaScript served by Nginx (non-root) | `app/frontend` | `nstc-frontend` |
| Application | Node.js 24 + Express REST API, Prometheus metrics | `app/backend` | `nstc-backend` |
| Data | PostgreSQL 16 | (official image) | `postgres:16-alpine` |

## Architecture

```mermaid
flowchart LR
  dev([Developer]) -->|git push / PR| gh[GitHub]
  gh -->|PR checks| gha[GitHub Actions<br/>unit tests, Trivy, Playwright]
  gh -->|webhook| jenkins

  subgraph aws[AWS ap-south-1, VPC built by Terraform, servers set up by Ansible]
    subgraph cicd[EC2: cicd]
      jenkins[Jenkins] --> sonar[SonarQube]
      jenkins --> trivy[Trivy]
      jenkins --> pw[Playwright]
    end
    ecr[(Amazon ECR)]
    subgraph app[EC2: app]
      nginx[Nginx :80] --> mk
      subgraph mk[Minikube]
        fe[frontend x2] --> be[backend x2-6] --> pg[(PostgreSQL + PV)]
      end
      compose[Docker Compose :8080]
    end
    ecs[ECS Fargate task]
    subgraph mon[EC2: monitoring]
      prom[Prometheus] --> graf[Grafana]
      prom --> am[Alertmanager]
    end
  end

  jenkins -->|push images| ecr
  jenkins -->|ssh deploy| app
  jenkins -->|update service| ecs
  ecr --> app
  ecr --> ecs
  prom -.scrape.-> app
  prom -.scrape.-> cicd
  user([Applicant]) -->|http| nginx
```

![Architecture diagram](docs/screenshots/00-architecture.png)

## Screenshots (taken on the live AWS setup)

| | |
|---|---|
| ![Jenkins stage view](docs/screenshots/05-03-jenkins-stage-view.png) Jenkins pipeline, build #8 green on every stage | ![SonarQube gate](docs/screenshots/08-05-sonarqube-gate-passed.png) SonarQube quality gate passed |
| ![Trivy blocks a PR](docs/screenshots/08-01-trivy-blocks-pr.png) Trivy blocks a PR with CRITICAL CVEs | ![HPA](docs/screenshots/03-05-autoscaling-hpa.png) HPA scales the backend 2 → 6 pods |
| ![Grafana](docs/screenshots/07-02-grafana-dashboard.png) Grafana dashboard on the monitoring server | ![Alert](docs/screenshots/07-04-alert-firing-prometheus.png) WebsiteDown alert firing |
| ![Registration slip](docs/screenshots/09-03-registration-slip.png) Registration slip | ![Admin](docs/screenshots/09-06-fee-confirmed.png) Admin confirms the fee, roll number issued |

All screenshots are in [`docs/screenshots`](docs/screenshots).

## How the work maps to the 8 modules

| # | Module | Where |
|---|--------|-------|
| 1 | Version control | GitHub repo, `main` / `dev` / `feature/*` branches, pull requests with review, protected `main` |
| 2 | Containerization | `app/*/Dockerfile`, `docker-compose.yml`, images in **Amazon ECR**, running on **EC2** (Compose + Minikube) and **ECS Fargate** (`infra/terraform/ecs.tf`) |
| 3 | Orchestration | `k8s/`: Deployments, Services, ConfigMap, Secret, PersistentVolumeClaim, HorizontalPodAutoscaler on **Minikube** |
| 4 | IaC + config management | `infra/terraform` (VPC, subnets, security groups, 3×EC2, IAM, ECR, ECS, SSM) and `infra/ansible` (packages, users, Docker, Jenkins, SonarQube, Minikube, monitoring, app deploy) |
| 5 | CI/CD | `Jenkinsfile` (push to main/dev → test, scan, build, deploy) and `.github/workflows/ci.yml` (every pull request) |
| 6 | Testing | `app/backend/test` (11 API unit tests) and `tests/e2e` (8 **Playwright** UI tests). The pipeline stops if any test fails |
| 7 | Monitoring | `monitoring/` on its **own server**: Prometheus, Grafana dashboards, Alertmanager, Blackbox, node-exporter, cAdvisor, 7 alert rules |
| 8 | DevSecOps | **SonarQube** with a quality gate that fails on blocker/critical issues, and **Trivy**, which fails on fixable CRITICAL CVEs. Both are pipeline stages |

## Optional: quick local check for developers

The project itself runs entirely on AWS servers (EC2 and ECS); no desktop apps are needed. Developers who have the Docker engine can still try the stack quickly:

```bash
docker compose up -d --build        # all three tiers
open http://localhost:8080          # admin token: local-admin-token
docker compose down                 # data is kept in the "pgdata" volume
docker compose down -v              # also delete the data
```

Without Docker (in-memory database), from `app/backend`: `npm install && node dev/local-server.js`.

Tests:

```bash
cd app/backend && npm test                        # unit tests
cd tests/e2e && npm ci && npx playwright install chromium
BASE_URL=http://localhost:8080 npx playwright test   # UI tests against a running stack
```

## Build the cloud setup from zero

Requirements: AWS CLI (logged in), Terraform ≥ 1.6, Ansible (on Windows: inside WSL), GitHub CLI.

```bash
# 1. Infrastructure (about 3 minutes)
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars    # set admin_cidr to <your-ip>/32 and github_repo_url
terraform init
terraform apply

# 2. Configure every server (about 15 minutes)
cd ../..
scripts/run-ansible.sh                          # Windows: wsl bash scripts/run-ansible.sh

# 3. Connect GitHub to Jenkins (webhook)
gh api repos/<user>/nstc-devops/hooks -f name=web -F active=true \
  -f "config[url]=http://<jenkins-ip>:8080/github-webhook/" -f "config[content_type]=json" -f "events[]=push"
```

Terraform writes these files into `secrets/`, which Git ignores:
- `nstc-key.pem`: SSH key for the servers
- `terraform-vars.yml`: IPs and generated passwords for Jenkins, SonarQube, Grafana and the app admin token

`terraform output` prints all URLs.

| Service | URL | Login |
|---------|-----|-------|
| Website (Kubernetes) | `http://<app-ip>` | – |
| Website (Docker Compose) | `http://<app-ip>:8080` | – |
| Website (ECS) | printed by the Jenkins "Deploy to AWS ECS" stage (and saved as the `ecs-url.txt` build artifact). It changes on every deploy because there is no load balancer, to stay in the free tier | – |
| Jenkins | `http://<cicd-ip>:8080` | `admin` / `jenkins_admin_pw` |
| SonarQube | `http://<cicd-ip>:9000` | `admin` / `sonar_admin_pw` |
| Grafana | `http://<monitoring-ip>:3000` | `admin` / `grafana_admin_pw` |
| Prometheus / Alertmanager | `http://<monitoring-ip>:9090` / `:9093` | – |

Admin UIs only accept connections from `admin_cidr`, your own IP.

## The pipeline

```
Prepare → Unit tests → SonarQube (quality gate) → Build images → Trivy scan → Playwright E2E
        → Push to ECR → Deploy to Kubernetes → Deploy to EC2 (Compose) → Deploy to ECS → Smoke test
```

- A push to `dev` runs every check and does not deploy.
- A push to `main`, which arrives only through a reviewed pull request, also deploys.
- Each stage stops the pipeline when it fails: a failing test, a quality gate failure or a fixable critical CVE blocks the release.

## Kubernetes demo commands (on the app server)

```bash
kubectl -n nstc get all
kubectl -n nstc scale deploy/backend --replicas=4          # scaling
kubectl -n nstc delete pod -l app=backend --wait=false     # self-healing: new pods are created
kubectl -n nstc get pods -w
kubectl -n nstc get hpa                                    # autoscaling on CPU
```

## Stop paying when you are not working

```bash
aws ec2 stop-instances --instance-ids $(aws ec2 describe-instances --filters Name=tag:Project,Values=nstc Name=instance-state-name,Values=running --query "Reservations[].Instances[].InstanceId" --output text)
aws ecs update-service --cluster nstc-cluster --service nstc-service --desired-count 0
terraform destroy      # removes everything
```

## API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health`, `/api/ready` | liveness / readiness (database check) |
| GET | `/api/sessions`, `/api/centres`, `/api/categories` | reference data |
| POST | `/api/registrations` | register an applicant |
| GET | `/api/registrations/status?cnic=` | an applicant's own registrations |
| GET | `/api/admin/registrations`, `/api/admin/stats` | admin list and counts (`x-admin-token`) |
| PATCH | `/api/admin/registrations/:id/confirm` | confirm the fee and issue a roll number |
| DELETE | `/api/admin/registrations/:id` | delete a registration |
| GET | `/metrics` | Prometheus metrics |
