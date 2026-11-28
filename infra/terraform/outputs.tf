output "instance_name" {
  value = aws_lightsail_instance.backend.name
}

output "static_ip" {
  description = "Use for the bootstrap SSH session, before the host joins the tailnet (DR-0060)."
  value       = aws_lightsail_static_ip.backend.ip_address
}

output "ipv6_addresses" {
  value = aws_lightsail_instance.backend.ipv6_addresses
}
