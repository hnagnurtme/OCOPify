provider "aws" {
  region = var.region
  # An IAM Identity Center (SSO) profile. The account sits in an AWS
  # Organization whose SCP blocks IAM users, so there are no access keys.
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
