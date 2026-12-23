#!/usr/bin/env bash
# Runs the Ansible playbook against the servers Terraform created.
# Linux/macOS:  scripts/run-ansible.sh [extra ansible-playbook args]
# Windows:      wsl bash scripts/run-ansible.sh   (Ansible does not run natively on Windows)
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
KEY_SRC="$REPO/secrets/nstc-key.pem"
KEY="$HOME/.ssh/nstc-key.pem"

[ -f "$KEY_SRC" ] || { echo "Missing $KEY_SRC - run terraform apply first"; exit 1; }
[ -f "$REPO/infra/ansible/inventory.ini" ] || { echo "Missing inventory - run terraform apply first"; exit 1; }

# SSH refuses keys that other users can read (files on /mnt/c are world-readable), so use a private copy.
mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
install -m 600 "$KEY_SRC" "$KEY"

export ANSIBLE_CONFIG="$REPO/infra/ansible/ansible.cfg"
export ANSIBLE_HOST_KEY_CHECKING=False
cd "$REPO/infra/ansible"
ansible-playbook site.yml --private-key "$KEY" "$@"
