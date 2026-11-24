variable "aws_profile" {
  description = "AWS CLI profile used to call the Lightsail API (SSO or an IAM user's access key)."
  type        = string
}

variable "region" {
  description = "AWS region. The Organization SCP allows Lightsail only in us-east-1 (checked 2026-11-24)."
  type        = string
  default     = "us-east-1"
}

variable "availability_zone" {
  description = "Changing this replaces the instance (and its Postgres data). prevent_destroy blocks that."
  type        = string
  default     = "us-east-1a"
}

variable "env" {
  type    = string
  default = "prod"
}

variable "name" {
  description = "Base name for the instance, static IP and key pair."
  type        = string
  default     = "ocopify-prod"
}

variable "bundle_id" {
  description = <<-EOT
    Lightsail plan. small_3_0 is the 12 USD plan: 2 GB RAM, 2 vCPU, 60 GB SSD, 3 TB transfer.
    Verify with: aws lightsail get-bundles --region us-east-1
    Changing this replaces the instance. Resize through a snapshot instead (README.md).
  EOT
  type        = string
  default     = "small_3_0"
}

variable "blueprint_id" {
  description = "OS image. Verify with: aws lightsail get-blueprints --region us-east-1"
  type        = string
  default     = "ubuntu_24_04"
}

variable "ssh_public_key_path" {
  description = "Public half of the operator key. The private key never leaves the operator's machine."
  type        = string
  default     = "~/.ssh/ocopify-prod.pub"
}

variable "bootstrap_ssh_cidrs" {
  description = <<-EOT
    Extra IPv4 CIDRs allowed on port 22, for the first setup only (e.g. ["203.0.113.7/32"]).
    Leave empty once SSH through Cloudflare Access works (DR-0058).
  EOT
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for c in var.bootstrap_ssh_cidrs : can(cidrhost(c, 0)) && c != "0.0.0.0/0"])
    error_message = "Each entry must be a valid IPv4 CIDR and must not be 0.0.0.0/0."
  }
}

variable "auto_snapshot_time_utc" {
  description = "Daily automatic snapshot time, HH:00 in UTC. 19:00 UTC is 02:00 in Vietnam."
  type        = string
  default     = "19:00"
}
