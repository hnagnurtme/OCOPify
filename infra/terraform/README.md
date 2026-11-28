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
   - Bucket `ocopify-db-backup` in a **separate Cloudflare account** from the media buckets, private, with an object lifecycle rule deleting objects after 14 days. Its account ID goes in `R2_BACKUP_ACCOUNT_ID`.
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

1. Add the new secrets to Doppler `prod` (see `.env.production.example`): `POSTGRES_DB`, `POSTGRES_PASSWORD`, `OWNER_DB_PASSWORD`, `APP_DB_PASSWORD`, `READONLY_DB_PASSWORD`, the new `DATABASE_URL`, `MIGRATION_DATABASE_URL` and `REDIS_URL`, `R2_BACKUP_ACCOUNT_ID`, `R2_BACKUP_BUCKET`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY`, optionally `BACKUP_HEALTHCHECK_URL`. Generate each password with `openssl rand -hex 24`.
2. Create a Doppler service token for `prod`, and a separate CD deploy key: `ssh-keygen -t ed25519 -f ~/.ssh/ocopify-cd -C github-actions-cd`.
3. First run, over the bootstrap SSH hole (the host is not in the tailnet yet; see _SSH over Tailscale_ for the auth key):

   ```bash
   cd infra/ansible
   ansible-galaxy collection install -r requirements.yml
   DOPPLER_SERVICE_TOKEN=<token> TAILSCALE_AUTHKEY=<key> ansible-playbook site.yml \
     -e bootstrap_ip=$(terraform -chdir=../terraform output -raw static_ip)
   ```

4. Later runs go over the tailnet to `ocopify-prod`: `ansible-playbook site.yml --check --diff`, then without `--check`. `DOPPLER_SERVICE_TOKEN` and `TAILSCALE_AUTHKEY` are only needed the first time.

## SSH over Tailscale

Cloudflare Access needs a payment method on file, so SSH goes over a Tailscale tailnet instead (DR-0060). The Lightsail firewall opens no port for it: `tailscaled` only connects out.

1. **Tailnet policy** (Tailscale admin console → _Access controls_). Replace the default allow-all policy with:

   ```json
   {
     "tagOwners": {
       "tag:ocopify-prod": ["autogroup:admin"],
       "tag:ci": ["autogroup:admin"]
     },
     "acls": [{ "action": "accept", "src": ["autogroup:member", "tag:ci"], "dst": ["tag:ocopify-prod:22"] }]
   }
   ```

   Keep any rules your other devices need. With this policy the production host can reach nothing else in the tailnet.

2. **Join the host.** _Settings → Keys → Generate auth key_: reusable off, pre-approved, tag `tag:ocopify-prod`. Then, over the bootstrap SSH hole:

   ```bash
   cd infra/ansible
   TAILSCALE_AUTHKEY=tskey-auth-xxx ansible-playbook site.yml \
     -e bootstrap_ip=$(terraform -chdir=../terraform output -raw static_ip)
   ```

   In _Machines_, open `ocopify-prod` and **Disable key expiry**, or the host drops out of the tailnet after 180 days.

3. **Operator SSH.** Log this machine in to the same tailnet, then:

   ```
   Host ocopify-prod
     HostName ocopify-prod
     User ubuntu
     IdentityFile ~/.ssh/ocopify-prod
   ```

4. **CD.** _Settings → OAuth clients → Generate_: scope _Auth Keys: Write_, tag `tag:ci`. GitHub repository, environment `production`, secrets:
   - `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`: the OAuth client
   - `VM_HOST=ocopify-prod`, `VM_USER=ubuntu`
   - `VM_SSH_KEY`: the private half of `~/.ssh/ocopify-cd` (Ansible authorizes the public half)
   - `VM_KNOWN_HOSTS`: after `ssh ocopify-prod` works once, `ssh-keygen -F ocopify-prod | grep -v '^#'`

5. Once a deploy succeeds over the tailnet, close the bootstrap hole: `terraform apply -var aws_profile=<profile>` (empty `bootstrap_ssh_cidrs`). Break-glass access stays: the AWS console's browser SSH (`lightsail-connect`).

## Backups

Ansible installs `backup-db.sh` and `ocopify-backup.timer` (daily, 02:30 local). The timer stays **off** while `backup_enabled: false` in `infra/ansible/inventory/group_vars/all.yml`; set it to `true` once the `R2_BACKUP_*` secrets are in Doppler, re-run the playbook, then check it:

```bash
sudo systemctl start ocopify-backup.service && journalctl -u ocopify-backup.service -n 20
systemctl list-timers ocopify-backup.timer
```

Lightsail also takes an automatic instance snapshot daily at 19:00 UTC.

**Restore drill**, monthly and before the Neon cut-over: `~/ocopify/restore-db.sh`. It restores the newest dump into a throwaway container and prints table and row counts. Record the date and result.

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
