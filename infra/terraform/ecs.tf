# Runs the same three containers on AWS ECS Fargate (Module 2: containers on the cloud).
# The service starts with 0 tasks; the Jenkins pipeline scales it to 1 after the first images are pushed.
locals {
  ecs_count = var.enable_ecs ? 1 : 0
  ecr_url   = split("/", aws_ecr_repository.repo["nstc-backend"].repository_url)[0]
}

resource "aws_ecs_cluster" "main" {
  count = local.ecs_count
  name  = "${var.project}-cluster"

  setting {
    name  = "containerInsights"
    value = "disabled"
  }
}

resource "aws_cloudwatch_log_group" "ecs" {
  count             = local.ecs_count
  name              = "/ecs/${var.project}"
  retention_in_days = 7
}

data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ecs_execution" {
  count              = local.ecs_count
  name               = "${var.project}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

resource "aws_iam_role_policy_attachment" "ecs_execution" {
  count      = local.ecs_count
  role       = aws_iam_role.ecs_execution[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role_policy" "ecs_ssm" {
  count = local.ecs_count
  name  = "read-app-secrets"
  role  = aws_iam_role.ecs_execution[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["ssm:GetParameters"]
      Resource = [aws_ssm_parameter.db_password.arn, aws_ssm_parameter.admin_token.arn]
    }]
  })
}

resource "aws_ecs_task_definition" "app" {
  count                    = local.ecs_count
  family                   = "${var.project}-app"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.ecs_execution[0].arn

  container_definitions = jsonencode([
    {
      name      = "db"
      image     = "postgres:16-alpine"
      essential = true
      environment = [
        { name = "POSTGRES_DB", value = "nstc" },
        { name = "POSTGRES_USER", value = "nstc" },
      ]
      secrets = [{ name = "POSTGRES_PASSWORD", valueFrom = aws_ssm_parameter.db_password.arn }]
      healthCheck = {
        command  = ["CMD-SHELL", "pg_isready -U nstc -d nstc"]
        interval = 10
        timeout  = 5
        retries  = 10
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs[0].name
          awslogs-region        = var.region
          awslogs-stream-prefix = "db"
        }
      }
    },
    {
      name      = "backend"
      image     = "${aws_ecr_repository.repo["nstc-backend"].repository_url}:latest"
      essential = true
      environment = [
        { name = "DB_HOST", value = "127.0.0.1" },
        { name = "DB_NAME", value = "nstc" },
        { name = "DB_USER", value = "nstc" },
        { name = "APP_VERSION", value = "ecs-latest" },
      ]
      secrets = [
        { name = "DB_PASSWORD", valueFrom = aws_ssm_parameter.db_password.arn },
        { name = "ADMIN_TOKEN", valueFrom = aws_ssm_parameter.admin_token.arn },
      ]
      dependsOn = [{ containerName = "db", condition = "HEALTHY" }]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs[0].name
          awslogs-region        = var.region
          awslogs-stream-prefix = "backend"
        }
      }
    },
    {
      name         = "frontend"
      image        = "${aws_ecr_repository.repo["nstc-frontend"].repository_url}:latest"
      essential    = true
      portMappings = [{ containerPort = 8080, protocol = "tcp" }]
      environment  = [{ name = "BACKEND_URL", value = "http://127.0.0.1:3000" }]
      dependsOn    = [{ containerName = "backend", condition = "START" }]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs[0].name
          awslogs-region        = var.region
          awslogs-stream-prefix = "frontend"
        }
      }
    },
  ])
}

resource "aws_ecs_service" "app" {
  count           = local.ecs_count
  name            = "${var.project}-service"
  cluster         = aws_ecs_cluster.main[0].id
  task_definition = aws_ecs_task_definition.app[0].arn
  desired_count   = 0
  launch_type     = "FARGATE"

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = true
  }

  lifecycle {
    ignore_changes = [desired_count] # Jenkins controls the task count
  }
}
