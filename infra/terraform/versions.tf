terraform {
  required_version = ">= 1.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # State lives in a private Cloudflare R2 bucket (S3-compatible API).
  # Bucket, endpoint and the bucket-scoped R2 token come from backend.hcl,
  # which is git-ignored. See backend.hcl.example and README.md.
  backend "s3" {}
}
