# One Lightsail instance runs the whole backend with Docker Compose:
# api, ai-worker, postgres, redis, cloudflared. See DR-0058.

resource "aws_lightsail_key_pair" "operator" {
  # Lightsail names share one namespace per region: the key pair cannot
  # reuse the instance's name.
  name       = "${var.name}-key"
  public_key = file(pathexpand(var.ssh_public_key_path))
  tags       = local.tags
}

resource "aws_lightsail_instance" "backend" {
  name              = var.name
  availability_zone = var.availability_zone
  blueprint_id      = var.blueprint_id
  bundle_id         = var.bundle_id
  ip_address_type   = "dualstack"
  key_pair_name     = aws_lightsail_key_pair.operator.name
  tags              = local.tags

  add_on {
    type          = "AutoSnapshot"
    snapshot_time = var.auto_snapshot_time_utc
    status        = "Enabled"
  }

  lifecycle {
    # Postgres data lives on this instance's disk. Replacing it loses the
    # database, so Terraform must never be the thing that destroys it.
    # Host configuration (packages, Docker, swap, backup timer) is not done
    # here: infra/ansible owns it, so it can be re-applied without a rebuild.
    prevent_destroy = true
  }
}

resource "aws_lightsail_static_ip" "backend" {
  name = "${var.name}-ip"
}

resource "aws_lightsail_static_ip_attachment" "backend" {
  static_ip_name = aws_lightsail_static_ip.backend.name
  instance_name  = aws_lightsail_instance.backend.name
}

# Replaces the whole firewall, IPv4 and IPv6. Public traffic reaches the api
# only through the outbound Cloudflare Tunnel, so nothing else is opened.
# Port 22 is reachable from the AWS console's browser SSH (lightsail-connect)
# and, during bootstrap only, from bootstrap_ssh_cidrs. No IPv6 rules.
resource "aws_lightsail_instance_public_ports" "backend" {
  instance_name = aws_lightsail_instance.backend.name

  port_info {
    protocol          = "tcp"
    from_port         = 22
    to_port           = 22
    cidrs             = var.bootstrap_ssh_cidrs
    cidr_list_aliases = ["lightsail-connect"]
  }
}
