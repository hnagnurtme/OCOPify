provider "aws" {
  region = var.region
  # A named AWS CLI profile from ~/.aws: never inline credentials here.
  profile = var.aws_profile
}

locals {
  # docs/rules/10-infra-devops.md G1: every resource carries env and project.
  tags = {
    project    = "ocopify"
    env        = var.env
    managed-by = "terraform"
  }
}
