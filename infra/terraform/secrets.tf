# All passwords are generated here, kept in the (git-ignored) Terraform state,
# stored in SSM Parameter Store for ECS, and handed to Ansible through a git-ignored vars file.
resource "random_password" "secret" {
  for_each = toset(["db_password", "admin_token", "jenkins_admin", "sonar_admin", "grafana_admin"])
  length   = 24
  special  = false
}

resource "aws_ssm_parameter" "db_password" {
  name  = "/${var.project}/db_password"
  type  = "SecureString"
  value = random_password.secret["db_password"].result
}

resource "aws_ssm_parameter" "admin_token" {
  name  = "/${var.project}/admin_token"
  type  = "SecureString"
  value = random_password.secret["admin_token"].result
}
