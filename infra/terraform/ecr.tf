# Container registry: one repository per custom image.
resource "aws_ecr_repository" "repo" {
  for_each             = toset(["nstc-backend", "nstc-frontend"])
  name                 = each.key
  image_tag_mutability = "MUTABLE"
  force_delete         = true # lets "terraform destroy" remove repos that still hold images

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "keep_recent" {
  for_each   = aws_ecr_repository.repo
  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the 15 newest images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 15
      }
      action = { type = "expire" }
    }]
  })
}
