// NSTC exam registration - CI/CD pipeline
// Runs on every push to main or dev (GitHub webhook).
// Stages: unit tests -> SonarQube -> build images -> Trivy -> Playwright E2E -> push to ECR
//         -> deploy (Kubernetes, Docker Compose on EC2, ECS). Deploy stages run for main only.
// The pipeline stops at the first failing stage, so failing tests or critical findings block a release.

pipeline {
  agent any

  options {
    timestamps()
    ansiColor('xterm')
    disableConcurrentBuilds()
    timeout(time: 45, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    CI_PROJECT   = "nstc-ci-${env.BUILD_NUMBER}"
    CI_WEB_PORT  = '18080'
    CI_ADMIN     = "ci-admin-${env.BUILD_NUMBER}"
    CI_DB_PASS   = "ci-db-${env.BUILD_NUMBER}"
    PW_IMAGE     = 'mcr.microsoft.com/playwright:v1.49.1-noble'
    TRIVY_IMAGE  = 'aquasec/trivy:0.58.1'
    SONAR_IMAGE  = 'sonarsource/sonar-scanner-cli:11'
    SSH_OPTS     = '-o StrictHostKeyChecking=accept-new -o BatchMode=yes'
  }

  stages {
    stage('Prepare') {
      steps {
        script {
          env.SHORT_SHA = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
          env.TAG = "${env.BUILD_NUMBER}-${env.SHORT_SHA}"
          env.IS_MAIN = (env.GIT_BRANCH == 'origin/main' || env.GIT_BRANCH == 'main') ? 'true' : 'false'
          currentBuild.displayName = "#${env.BUILD_NUMBER} ${env.GIT_BRANCH} ${env.SHORT_SHA}"
        }
        sh 'mkdir -p reports && docker version --format "Docker {{.Server.Version}}"'
      }
    }

    stage('Unit tests') {
      steps {
        sh '''
          docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp \
            -v "$WORKSPACE/app/backend:/app" -w /app node:24-alpine \
            sh -c "npm ci --no-audit --no-fund && npm test"
          # lcov paths are relative to app/backend; SonarQube needs them relative to the repo root
          sed -i 's#^SF:src#SF:app/backend/src#' app/backend/lcov.info
        '''
      }
      post {
        always { junit allowEmptyResults: true, testResults: 'app/backend/test-results.xml' }
      }
    }

    stage('SonarQube analysis') {
      steps {
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
          // qualitygate.wait=true makes the scanner fail when the NSTC Gate fails
          // (any blocker or critical issue, or new code under 80% coverage), which fails this stage.
          sh '''
            docker run --rm --network host -u "$(id -u):$(id -g)" \
              -e SONAR_HOST_URL="$SONAR_HOST_URL" -e SONAR_TOKEN="$SONAR_TOKEN" \
              -v "$WORKSPACE:/usr/src" "$SONAR_IMAGE" \
              -Dsonar.projectVersion="$TAG" -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=300
          '''
        }
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build --pull -t nstc/nstc-backend:$TAG  app/backend
          docker build --pull -t nstc/nstc-frontend:$TAG app/frontend
          docker image ls "nstc/*" --format "{{.Repository}}:{{.Tag}}  {{.Size}}" | grep "$TAG"
        '''
      }
    }

    stage('Trivy image scan') {
      steps {
        sh '''
          for img in nstc-backend nstc-frontend; do
            # Full report (all severities) for the record ...
            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache/ \
              "$TRIVY_IMAGE" image --no-progress --severity LOW,MEDIUM,HIGH,CRITICAL \
              --format table nstc/$img:$TAG > reports/trivy-$img.txt
            # ... then the gate: exit code 1 if a CRITICAL vulnerability with a fix exists.
            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache/ \
              "$TRIVY_IMAGE" image --no-progress --severity CRITICAL --ignore-unfixed \
              --exit-code 1 nstc/$img:$TAG
          done
        '''
      }
      post {
        always { archiveArtifacts allowEmptyArchive: true, artifacts: 'reports/trivy-*.txt' }
      }
    }

    stage('E2E tests (Playwright)') {
      steps {
        sh '''
          export REGISTRY=nstc WEB_PORT=$CI_WEB_PORT ADMIN_TOKEN=$CI_ADMIN DB_PASSWORD=$CI_DB_PASS
          docker compose -p "$CI_PROJECT" up -d --no-build
          for i in $(seq 1 40); do
            curl -fs "http://localhost:$CI_WEB_PORT/api/ready" && break
            sleep 3
          done
          curl -fs "http://localhost:$CI_WEB_PORT/api/ready"

          docker run --rm --network host --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp \
            -e BASE_URL="http://localhost:$CI_WEB_PORT" -e ADMIN_TOKEN="$CI_ADMIN" -e CI=true \
            -v "$WORKSPACE/tests/e2e:/e2e" -w /e2e "$PW_IMAGE" \
            sh -c "npm ci --no-audit --no-fund && npx playwright test"
        '''
      }
      post {
        always {
          sh '''
            export REGISTRY=nstc WEB_PORT=$CI_WEB_PORT
            docker compose -p "$CI_PROJECT" logs --no-color > reports/e2e-stack.log 2>&1 || true
            docker compose -p "$CI_PROJECT" down -v || true
          '''
          junit allowEmptyResults: true, testResults: 'tests/e2e/results/junit.xml'
          publishHTML(target: [reportName: 'Playwright Report', reportDir: 'tests/e2e/playwright-report',
                               reportFiles: 'index.html', keepAll: true, alwaysLinkToLastBuild: true, allowMissing: true])
        }
      }
    }

    stage('Push to Amazon ECR') {
      when { environment name: 'IS_MAIN', value: 'true' }
      steps {
        sh '''
          aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY"
          for img in nstc-backend nstc-frontend; do
            docker tag nstc/$img:$TAG "$ECR_REGISTRY/$img:$TAG"
            docker tag nstc/$img:$TAG "$ECR_REGISTRY/$img:latest"
            docker push "$ECR_REGISTRY/$img:$TAG"
            docker push "$ECR_REGISTRY/$img:latest"
          done
        '''
      }
    }

    stage('Deploy to Kubernetes (Minikube on EC2)') {
      when { environment name: 'IS_MAIN', value: 'true' }
      steps {
        sshagent(credentials: ['app-server-ssh']) {
          sh '''
            rsync -az --delete -e "ssh $SSH_OPTS" k8s/ ubuntu@$APP_SERVER:/opt/nstc/k8s/
            rsync -az -e "ssh $SSH_OPTS" scripts/ ubuntu@$APP_SERVER:/opt/nstc/scripts/
            ssh $SSH_OPTS ubuntu@$APP_SERVER "chmod +x /opt/nstc/scripts/*.sh && AWS_REGION=$AWS_REGION /opt/nstc/scripts/deploy-k8s.sh $ECR_REGISTRY $TAG"
          '''
        }
      }
    }

    stage('Deploy to EC2 (Docker Compose)') {
      when { environment name: 'IS_MAIN', value: 'true' }
      steps {
        sshagent(credentials: ['app-server-ssh']) {
          sh '''
            rsync -az -e "ssh $SSH_OPTS" docker-compose.yml ubuntu@$APP_SERVER:/opt/nstc/compose/docker-compose.yml
            ssh $SSH_OPTS ubuntu@$APP_SERVER "AWS_REGION=$AWS_REGION /opt/nstc/scripts/deploy-compose.sh $ECR_REGISTRY $TAG"
          '''
        }
      }
    }

    stage('Deploy to AWS ECS') {
      when {
        allOf {
          environment name: 'IS_MAIN', value: 'true'
          expression { return env.ECS_CLUSTER?.trim() }
        }
      }
      steps {
        sh '''
          aws ecs update-service --region "$AWS_REGION" --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" \
            --desired-count 1 --force-new-deployment --query "service.serviceName" --output text
          timeout 600 aws ecs wait services-stable --region "$AWS_REGION" --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"
          TASK=$(aws ecs list-tasks --region "$AWS_REGION" --cluster "$ECS_CLUSTER" --service-name "$ECS_SERVICE" --query "taskArns[0]" --output text)
          ENI=$(aws ecs describe-tasks --region "$AWS_REGION" --cluster "$ECS_CLUSTER" --tasks "$TASK" \
                --query "tasks[0].attachments[0].details[?name=='networkInterfaceId'].value" --output text)
          IP=$(aws ec2 describe-network-interfaces --region "$AWS_REGION" --network-interface-ids "$ENI" \
                --query "NetworkInterfaces[0].Association.PublicIp" --output text)
          echo "ECS task is running at http://$IP:8080" | tee reports/ecs-url.txt
        '''
      }
    }

    stage('Smoke test') {
      when { environment name: 'IS_MAIN', value: 'true' }
      steps {
        sh '''
          for url in "http://$APP_SERVER/api/ready" "http://$APP_SERVER:8080/api/ready"; do
            for i in $(seq 1 20); do curl -fs "$url" && break; sleep 3; done
            curl -fsS "$url"; echo "  <- $url"
          done
          curl -fsS "http://$APP_SERVER/api/health"
          echo "Live site: $APP_PUBLIC_URL"
        '''
      }
    }
  }

  post {
    always {
      archiveArtifacts allowEmptyArchive: true, artifacts: 'reports/**'
      sh 'docker image prune -f >/dev/null 2>&1 || true'
    }
    success { echo "Pipeline passed: ${env.TAG}" }
    failure { echo 'Pipeline failed - see the first red stage.' }
  }
}
