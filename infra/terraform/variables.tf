variable "project" {
  description = "Name prefix for every resource"
  type        = string
  default     = "nstc"
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "ap-south-1"
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "admin_cidr" {
  description = "Your public IP in CIDR form (x.x.x.x/32). SSH and admin UIs are only open to it."
  type        = string
}

variable "cicd_instance_type" {
  description = "Jenkins + SonarQube + Docker builds"
  type        = string
  default     = "m7i-flex.large"
}

variable "app_instance_type" {
  description = "Minikube cluster running the application"
  type        = string
  default     = "c7i-flex.large"
}

variable "monitoring_instance_type" {
  description = "Prometheus + Grafana (separate from CI/CD)"
  type        = string
  default     = "t3.small"
}

variable "enable_ecs" {
  description = "Also run the application on AWS ECS Fargate"
  type        = bool
  default     = true
}

variable "github_repo_url" {
  description = "HTTPS clone URL of the GitHub repository (passed to Ansible for Jenkins)"
  type        = string
}

