# ---------- SSH key (private key is saved locally, never committed) ----------
resource "tls_private_key" "ssh" {
  algorithm = "ED25519"
}

resource "aws_key_pair" "main" {
  key_name   = "${var.project}-key"
  public_key = tls_private_key.ssh.public_key_openssh
}

resource "local_sensitive_file" "ssh_key" {
  content         = tls_private_key.ssh.private_key_openssh
  filename        = "${path.module}/../../secrets/${var.project}-key.pem"
  file_permission = "0600"
}

# ---------- Ubuntu 24.04 LTS image ----------
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# ---------- Servers ----------
locals {
  servers = {
    cicd = {
      type   = var.cicd_instance_type
      disk   = 40
      sgs    = [aws_security_group.base.id, aws_security_group.cicd.id]
      role   = aws_iam_instance_profile.cicd.name
      subnet = 0
    }
    app = {
      type   = var.app_instance_type
      disk   = 30
      sgs    = [aws_security_group.base.id, aws_security_group.app.id]
      role   = aws_iam_instance_profile.app.name
      subnet = 0
    }
    monitoring = {
      type   = var.monitoring_instance_type
      disk   = 20
      sgs    = [aws_security_group.base.id, aws_security_group.monitoring.id]
      role   = aws_iam_instance_profile.monitoring.name
      subnet = 1
    }
  }
}

resource "aws_instance" "server" {
  for_each = local.servers

  ami                    = data.aws_ami.ubuntu.id
  instance_type          = each.value.type
  key_name               = aws_key_pair.main.key_name
  subnet_id              = aws_subnet.public[each.value.subnet].id
  vpc_security_group_ids = each.value.sgs
  iam_instance_profile   = each.value.role

  root_block_device {
    volume_size = each.value.disk
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_tokens                 = "required" # IMDSv2 only
    http_put_response_hop_limit = 2          # lets containers on the host use the instance role
  }

  tags = {
    Name = "${var.project}-${each.key}"
    Role = each.key
  }

  lifecycle {
    ignore_changes = [ami] # do not rebuild servers when Canonical publishes a newer image
  }
}

# Fixed public IPs, so URLs stay the same after a stop/start.
resource "aws_eip" "server" {
  for_each = local.servers
  instance = aws_instance.server[each.key].id
  domain   = "vpc"
  tags     = { Name = "${var.project}-${each.key}-ip" }
}
