# Production infrastructure: AWS Lightsail

One Lightsail instance runs the whole backend with Docker Compose: `api`, `ai-worker`, `postgres`, `redis`, `cloudflared`. Decision: [DR-0058](../../docs/ai/decisions/0058-tu-host-postgres-redis-tren-lightsail-dung-bang-terraform.md). Plan: [plan/14](../../plan/14-provisioning-lightsail-terraform.md).

Three layers, each owning one thing:

- **Terraform** (`infra/terraform`): the instance, its key pair, static IP and firewall.
- **Ansible** (`infra/ansible`): host configuration. Swap, timezone, SSH hardening, unattended upgrades, Docker, Doppler CLI, rclone, deploy directory, postgres role script, backup scripts and timer, CD deploy key. Idempotent; re-run after any change.
- **CD** (`.github/workflows/cd.yml` + `scripts/deploy.sh`): the containers, on every push to `main`.

| What                                                          | Where                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| Instance (12 USD plan, 2 GB, Ubuntu 24.04, `ap-southeast-2a`) | `main.tf`                                                     |
| Host configuration                                            | `../ansible/site.yml`                                         |
| Compose stack                                                 | `../../docker-compose.prod.yml`                               |
| Postgres roles with production passwords                      | `../postgres/initdb/10-roles.sh`                              |
| Daily backup to R2                                            | `../../scripts/backup-db.sh`, timer in `../ansible/roles/app` |
| Restore drill                                                 | `../../scripts/restore-db.sh`                                 |
| Terraform state                                               | Cloudflare R2 bucket `ocopify-tfstate`                        |

> **Never let Terraform replace the instance.** Postgres data lives on its disk. Changing `bundle_id`, `blueprint_id` or `availability_zone` forces a replacement; `prevent_destroy` makes such a plan fail. Resize through a snapshot (below).

## Prerequisites (once)

1. Terraform `>= 1.6`, AWS CLI v2, `ansible-core >= 2.15`, `cloudflared`.
2. A named AWS CLI profile for the account: `aws configure sso` for IAM Identity Center, or `aws configure --profile <profile>` with an IAM user's access key. Check it with `aws sts get-caller-identity --profile <profile>` (account `703983100040`).
3. Check the SCP still allows Lightsail in `ap-southeast-2` (on 2026-11-24 it was the only region where Lightsail writes passed; `us-east-1` allowed reads only) and the plan IDs still exist:

   ```bash
   aws lightsail get-bundles --region ap-southeast-2 --profile <profile> \
     --query "bundles[?price==\`12\`].[bundleId,ramSizeInGb,diskSizeInGb]"
   aws lightsail get-blueprints --region ap-southeast-2 --profile <profile> \
     --query "blueprints[?contains(blueprintId,'ubuntu')].blueprintId"
   ```

   If the IDs differ from the defaults in `variables.tf`, pass them with `-var`.

4. Operator SSH key, generated locally: `ssh-keygen -t ed25519 -f ~/.ssh/ocopify-prod -C ocopify-prod`.
5. In Cloudflare R2:
   - Bucket `ocopify-tfstate`, private.
   - Bucket `ocopify-db-backup`, private, with an object lifecycle rule deleting objects after 14 days. During the MVP it lives in the **same Cloudflare account** as the media buckets (DR-0061), so `R2_BACKUP_ACCOUNT_ID` is the Doppler reference `${R2_ACCOUNT_ID}`. For now `R2_BACKUP_ACCESS_KEY_ID` and `R2_BACKUP_SECRET_ACCESS_KEY` are references to the media keys too. Still owed: a token with _Object Read & Write_ on this bucket only, and a media token narrowed to the media buckets.
   - One API token per bucket, each with _Object Read & Write_ on that bucket only.
6. Copy `backend.hcl.example` to `backend.hcl` (git-ignored) and fill in the state bucket token.

## Provision

```bash
cd infra/terraform
terraform init -backend-config=backend.hcl
terraform plan  -var aws_profile=<profile> -var 'bootstrap_ssh_cidrs=["<your-ip>/32"]' -out tfplan
terraform apply tfplan
```

Read the plan before applying: on the first run it must only `create`. Afterwards, `terraform plan` must report `No changes`.

Then, by hand in the Lightsail console (the provider has no resource for these), add metric alarms with an email notification contact:

| Metric                    | Condition              |
| ------------------------- | ---------------------- |
| Burst capacity percentage | `< 20%` for 30 minutes |
| CPU utilization           | `> 80%` for 15 minutes |
| Status check failed       | `>= 1` for 5 minutes   |

## Configure the host (Ansible)

1. Add the new secrets to Doppler `prod` (see `.env.production.example`): `POSTGRES_DB`, `POSTGRES_PASSWORD`, `OWNER_DB_PASSWORD`, `APP_DB_PASSWORD`, `READONLY_DB_PASSWORD`, the new `DATABASE_URL`, `MIGRATION_DATABASE_URL` and `REDIS_URL`, `R2_BACKUP_ACCOUNT_ID`, `R2_BACKUP_BUCKET`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY`, `BACKUP_HEALTHCHECK_URL` (required by DR-0059). Generate each password with `openssl rand -hex 24`.
2. Create a Doppler service token for `prod`, and a separate CD deploy key: `ssh-keygen -t ed25519 -f ~/.ssh/ocopify-cd -C github-actions-cd`.
3. First run, over the bootstrap SSH hole (the tunnel does not exist yet):

   ```bash
   cd infra/ansible
   ansible-galaxy collection install -r requirements.yml
   DOPPLER_SERVICE_TOKEN=<token> ansible-playbook site.yml \
     -e bootstrap_ip=$(terraform -chdir=../terraform output -raw static_ip)
   ```

4. Later runs go through Cloudflare Access (after the next section): `ansible-playbook site.yml --check --diff`, then without `--check`. `DOPPLER_SERVICE_TOKEN` is only needed to change the token.

## SSH through Cloudflare Access

The firewall only allows port 22 from the AWS console's browser SSH (`lightsail-connect`) and from `bootstrap_ssh_cidrs`. Steady-state access goes through the tunnel:

1. Route the hostname to the tunnel: `cloudflared tunnel route dns ocopify ssh.trunganh.tech`. `cloudflared/config.yml` already maps it to `ssh://host.docker.internal:22`.
2. Zero Trust → Access → Applications → _Self-hosted_, domain `ssh.trunganh.tech`:
   - Policy _Allow_ for the operator's email.
   - Policy _Service Auth_ for a new service token named `github-actions-cd`.
3. Operator `~/.ssh/config`:

   ```
   Host ocopify-prod
     HostName ssh.trunganh.tech
     User ubuntu
     IdentityFile ~/.ssh/ocopify-prod
     ProxyCommand cloudflared access ssh --hostname %h
   ```

4. GitHub repository, environment `production`, secrets:
   - `VM_HOST=ssh.trunganh.tech`, `VM_USER=ubuntu`
   - `VM_SSH_KEY`: the private half of `~/.ssh/ocopify-cd` (Ansible authorizes the public half)
   - `VM_KNOWN_HOSTS`: output of `ssh-keyscan -t ed25519 <static-ip>` with the IP replaced by `ssh.trunganh.tech`
   - `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`: the service token
5. Once `ssh ocopify-prod` works, close the bootstrap hole: `terraform apply -var aws_profile=<profile>` (empty `bootstrap_ssh_cidrs`).

## Backups

Ansible installs `backup-db.sh` and `ocopify-backup.timer` (daily, 02:30 local). The timer runs while `backup_enabled: true` in `infra/ansible/inventory/group_vars/all.yml` (on since 2026-11-28). rclone comes from the pinned upstream `.deb` (`rclone_version`), not Ubuntu's 1.60, which fails every R2 upload with `501 Not Implemented`. Check it:

```bash
sudo systemctl start ocopify-backup.service && journalctl -u ocopify-backup.service -n 20
systemctl list-timers ocopify-backup.timer
```

Lightsail also takes an automatic instance snapshot daily at 19:00 UTC.

**Restore drill**, monthly and before the Neon cut-over: `~/ocopify/restore-db.sh`. It restores the newest dump into a throwaway container and prints table and row counts. Record the date and result.

| Date       | Dump                                       | Result                                                                                                                    |
| :--------- | :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-28 | `2026/11/28/ocopify-20261128T111434Z.dump` | OK. 73 tables. Exact `count(*)` of the 10 largest tables (`wards` 3321, `banks` 40, `provinces` 34, ...) match production |

## Restore production

Only when the production database is lost or corrupted:

1. Stop writers: `docker compose -f docker-compose.prod.yml --env-file .env.production stop api ai-worker`.
2. Download the dump: `rclone copyto r2:ocopify-db-backup/<key> /tmp/restore.dump` (with the `RCLONE_CONFIG_R2_*` variables from `backup-db.sh`).
3. Recreate the database and restore as the superuser, keeping owners and grants:

   ```bash
   docker cp /tmp/restore.dump ocopify-postgres:/tmp/restore.dump
   docker exec ocopify-postgres dropdb -U postgres ocopify
   docker exec ocopify-postgres createdb -U postgres ocopify
   docker exec ocopify-postgres pg_restore -U postgres -d ocopify --exit-on-error /tmp/restore.dump
   ```

4. Start `api` and `ai-worker`, check `/healthz` and `/readyz`.

If the whole instance is lost: create a new instance from the latest Lightsail snapshot, or `terraform apply` a fresh one, run the playbook, deploy, and restore the dump.

## Monitoring

Grafana Alloy ships metrics, logs and traces to Grafana Cloud (DR-0059). Setup steps, the Lightsail status-check alarm (created with the AWS CLI: the `hashicorp/aws` provider has no Lightsail alarm resource) and one runbook entry per alert live in [`infra/alloy/RUNBOOK.md`](../alloy/RUNBOOK.md).

## Resize the instance

Terraform cannot resize in place.

1. Take a manual snapshot in the Lightsail console.
2. Create a new instance from it with the larger plan, same name suffixed `-new`.
3. Move the static IP to the new instance.
4. Update state: `terraform state rm aws_lightsail_instance.backend` then `terraform import aws_lightsail_instance.backend <new-name>`, and set `name`/`bundle_id` to match.
5. Delete the old instance by hand after checking the new one.
