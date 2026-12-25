# Crysmona VPS deployment

Deploys without Git on the server. The PC builds a release archive, `scp` uploads it, and
`deploy.sh` installs it into a new release folder and starts or reloads the API with PM2.

```
/var/www/apps/crysmona/website/
├── crysmona.tgz          uploaded release archive
├── deploy.sh             installs crysmona.tgz
├── current -> releases/2026-12-15_103000
├── releases/             last 5 releases (dist/, server/, node_modules/ …)
├── shared/.env           production settings (linked into every release)
├── backups/
└── logs/                 api.out.log, api.error.log
```

Nginx serves `current/dist` (the store and admin webapps) and forwards `/api/` to the API on
`127.0.0.1:4000` (PM2 process `crysmona-api`). Media stays on Cloudflare R2, so no media folder
is needed on the VPS.

Domain: `crysmona.com` and `www.crysmona.com`. Replace these placeholders throughout: `VPS_IP` and
`DB_PASSWORD`. Database `ong_crysmona_db`, user `ong_crysmona_db_usr` (`ong` = company prefix, then the client name).
The API accepts only `ong_crysmona_db` (VPS) or `crysmona` (Neon/local).

## Before you start (VPS, once per server)

Skip anything already installed for another project (Orbinexa already has these).

```bash
apt update && apt install -y nginx postgresql certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs
npm install -g pm2
pm2 startup systemd -u root --hp /root      # start PM2 apps after a reboot
```

The project already has `"package": "npm run build && node scripts/package-deploy.mjs"` in
`package.json`, and `ops/vps/` holds `deploy.sh`, `nginx/crysmona.com.conf` and this README.

## 1. Folders (VPS)

```bash
mkdir -p /var/www/apps/crysmona/website/{backups,logs,releases,shared}
tree -L 3 /var/www/apps        # check
```

This creates:

```
/var/www/apps/crysmona/website/
├── backups      database dumps
├── logs         api.out.log, api.error.log (PM2)
├── releases     empty: deploy.sh adds one folder per deploy, e.g. 2026-12-15_103000
└── shared       .env, linked into every release
```

Don't create anything inside `releases`. Each run of `deploy.sh` creates a folder named with the
current date and time, unpacks the release into it and points `current` at it. `current` and
`deploy.sh` appear after steps 2 and 5.

## 2. Upload config files

**2.1 Prepare them (PC)**

* `ops/vps/nginx/crysmona.com.conf` already has the domain filled in (`server_name crysmona.com www.crysmona.com`).
* Create `.env.production.local` in the project folder (git-ignored). Copy the Vercel values
  (Vercel → Settings → Environment Variables) and change these:

```
# prod = login codes by SMS (Twilio). stag = fixed code 123456, no SMS.
APP_MODE=prod
NODE_ENV=production
API_PORT=4000
WEB_ORIGIN=https://crysmona.com
TRUST_PROXY=127.0.0.1
DATABASE_URL=postgresql://ong_crysmona_db_usr:DB_PASSWORD@localhost:5432/ong_crysmona_db
ETSY_REDIRECT_URI=https://crysmona.com/api/inventory/etsy/callback
# Same as Vercel: PAYPAL_*, TWILIO_*, OTP_COUNTRY_CODE, STORAGE_* / STORAGE_ACTIVE,
# ETSY_CLIENT_ID, ETSY_SHARED_SECRET, ETSY_SHOP_ID, INV_ENCRYPTION_KEY
```

If you change `API_PORT`, change the port in `crysmona.com.conf` too.

**2.2 Upload them (PC, Git Bash)**

```bash
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/deploy.sh" root@VPS_IP:/var/www/apps/crysmona/website/
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/nginx/crysmona.com.conf" root@VPS_IP:/etc/nginx/sites-available/crysmona.com
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/.env.production.local" root@VPS_IP:/var/www/apps/crysmona/website/shared/.env
```

| File on PC | Goes to on VPS |
|---|---|
| `/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/deploy.sh` | `/var/www/apps/crysmona/website/deploy.sh` |
| `/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/nginx/crysmona.com.conf` | `/etc/nginx/sites-available/crysmona.com` |
| `/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/.env.production.local` | `/var/www/apps/crysmona/website/shared/.env` |

**2.3 Secure them (VPS)**

```bash
chmod 600 /var/www/apps/crysmona/website/shared/.env
sed -i 's/\r$//' /var/www/apps/crysmona/website/deploy.sh && chmod +x /var/www/apps/crysmona/website/deploy.sh
tree -L 3 /var/www/apps/crysmona        # deploy.sh and shared/.env should be listed
```

`sed` removes Windows line endings so the script runs on Linux. `chmod 600` lets only root read
the `.env`, which holds passwords and keys.

## 3. Database (VPS)

```bash
sudo -u postgres psql -c "CREATE USER ong_crysmona_db_usr WITH PASSWORD 'DB_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE ong_crysmona_db OWNER ong_crysmona_db_usr;"
```

Copy the production data from Neon. `pg_dump` must be the same major version as Neon or newer;
check with `pg_dump --version` and the version in the Neon console.

```bash
pg_dump "NEON_CONNECTION_STRING" --no-owner --no-acl -Fc -f /var/www/apps/crysmona/website/backups/neon.dump
pg_restore --no-owner --role=ong_crysmona_db_usr -d "postgresql://ong_crysmona_db_usr:DB_PASSWORD@localhost:5432/ong_crysmona_db" /var/www/apps/crysmona/website/backups/neon.dump
```

For an empty test store instead, run `npm run db:setup` once from
`/var/www/apps/crysmona/website/current` after the first deploy.

## 4. Build and upload a release (PC)

```bash
cd /c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0
npm run package
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/release/crysmona.tgz" root@VPS_IP:/var/www/apps/crysmona/website/crysmona.tgz
```

## 5. Deploy (VPS)

```bash
/var/www/apps/crysmona/website/deploy.sh
```

It ends with `Deployed <release>.` If the API doesn't answer, it prints the logs and switches
back to the previous release.

## 6. Enable Nginx (VPS)

```bash
ln -s /etc/nginx/sites-available/crysmona.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

## 7. HTTPS (VPS, once)

Point the `A` records for `crysmona.com` and `www` to `VPS_IP` first.

```bash
certbot --nginx -d crysmona.com -d www.crysmona.com --redirect
```

Certbot adds the HTTPS lines to the file on the VPS. If you upload `crysmona.com.conf` again later,
it replaces them, so run this command again.

## 8. Third-party settings for the new domain (once)

* **Cloudflare R2** → bucket → Settings → CORS: add `https://crysmona.com`
  to `AllowedOrigins`, or admin uploads fail.
* **PayPal** → Apps & Credentials → app → Webhooks: `https://crysmona.com/api/paypal/webhook`
  (events: CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.DENIED,
  PAYMENT.CAPTURE.DECLINED). Put the new webhook ID in `shared/.env` as `PAYPAL_WEBHOOK_ID`.
* **Etsy** app: callback URL `https://crysmona.com/api/inventory/etsy/callback`.

After editing `shared/.env` on the server: `pm2 reload crysmona-api --update-env`.

## Updating the site

**1. Merge the branch into `main` on GitHub**

Skip this if you worked directly on `main`. Replace `BRANCH` with the branch name.

Push the branch (PC, Git Bash):

```bash
cd /c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0
git status                     # commit your changes first if any are listed
git push -u origin BRANCH
```

On GitHub:

1. Open <https://github.com/jnwebdeveloper/crysmona/pulls> → **New pull request**.
2. Set **base: `main`** and **compare: `BRANCH`**.
3. Check the changed files → **Create pull request**.
4. **Merge pull request** → **Confirm merge**.

If GitHub reports conflicts, bring `main` into the branch on the PC, fix the marked files, then
merge on GitHub:

```bash
git switch BRANCH
git pull origin main           # fix the conflicts in the files it lists
git add .
git commit
git push
```

Get the merged `main` on the PC. The release is built from the files on the PC, not from GitHub:

```bash
git switch main
git pull origin main
git status                     # should say "nothing to commit, working tree clean"
```

**2. Build, upload and deploy** (steps 4 and 5)

```bash
cd /c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0
npm run package
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/release/crysmona.tgz" root@VPS_IP:/var/www/apps/crysmona/website/crysmona.tgz
```
```bash
/var/www/apps/crysmona/website/deploy.sh
```

## pgAdmin on Windows (production database)

PostgreSQL listens only inside the VPS, so pgAdmin connects through SSH. Don't open port 5432
to the internet.

pgAdmin → Register → Server:

| Tab | Field | Value |
|---|---|---|
| General | Name | `Crysmona VPS` |
| Connection | Host name/address | `localhost` (seen from the VPS) |
| Connection | Port | `5432` |
| Connection | Maintenance database | `ong_crysmona_db` |
| Connection | Username / Password | `ong_crysmona_db_usr` / `DB_PASSWORD` |
| SSH Tunnel | Use SSH tunneling | on |
| SSH Tunnel | Tunnel host / port | `VPS_IP` / `22` |
| SSH Tunnel | Username | `root` |
| SSH Tunnel | Authentication | Password (root's SSH password) or Identity file (your SSH key) |

Without pgAdmin's tunnel, open one from Git Bash and leave it running:

```bash
ssh -N -L 5433:localhost:5432 root@VPS_IP
```

Then in pgAdmin use host `localhost`, port `5433`, with SSH Tunnel off.

## Checks after the first deploy

* `https://crysmona.com` loads, and refreshing a product page doesn't give a 404.
* `/admin` login works, and an image upload works (this tests R2 CORS).
* A PayPal sandbox checkout completes.
* `pm2 logs crysmona-api --lines 50` shows no errors.

## Useful commands (VPS)

**After changing `.env`**: restart the API. Nginx doesn't read `.env`, so it needs no reload.

```bash
nano /var/www/apps/crysmona/website/shared/.env
pm2 restart crysmona-api --update-env
pm2 logs crysmona-api --lines 20 --nostream        # should say "Crysmona API ready on port 4000"
```

**After changing an Nginx file**: test it, then reload. Reload keeps the sites online.

```bash
nano /etc/nginx/sites-available/crysmona.com
nginx -t && systemctl reload nginx
```

**API (PM2)**

| Task | Command |
|---|---|
| Status of all apps | `pm2 status` |
| Restart | `pm2 restart crysmona-api --update-env` |
| Stop / start | `pm2 stop crysmona-api` / `pm2 start crysmona-api` |
| Live logs (Ctrl+C to leave) | `pm2 logs crysmona-api` |
| Last 50 log lines | `pm2 logs crysmona-api --lines 50 --nostream` |
| Memory and CPU | `pm2 monit` |
| Save the app list, so it returns after a reboot | `pm2 save` |
| Bring back the saved list | `pm2 resurrect` |
| Test the API directly | `curl -s http://127.0.0.1:4000/api/storefront \| head -c 200` |

**Nginx and HTTPS** (these affect every site on the VPS)

| Task | Command |
|---|---|
| Check the config | `nginx -t` |
| Reload (after a config change) | `systemctl reload nginx` |
| Restart (only if a reload isn't enough) | `systemctl restart nginx` |
| Status | `systemctl status nginx --no-pager` |
| Enabled sites | `ls -l /etc/nginx/sites-enabled/` |
| Error log | `tail -n 50 /var/log/nginx/error.log` |
| Certificates and expiry dates | `certbot certificates` |
| Test automatic renewal | `certbot renew --dry-run` |

**Releases**

| Task | Command |
|---|---|
| List releases | `ls -1t /var/www/apps/crysmona/website/releases` |
| Which one is live | `readlink -f /var/www/apps/crysmona/website/current` |
| Roll back | `ln -sfn /var/www/apps/crysmona/website/releases/<older> /var/www/apps/crysmona/website/current && pm2 restart crysmona-api` |

**Database (PostgreSQL)**

| Task | Command |
|---|---|
| Status | `pg_lsclusters` |
| Open the database | `sudo -u postgres psql -d ong_crysmona_db` (`\q` to leave) |
| Backup | `pg_dump -Fc "postgresql://ong_crysmona_db_usr:DB_PASSWORD@localhost:5432/ong_crysmona_db" -f /var/www/apps/crysmona/website/backups/crysmona-$(date +%F).dump` |

**Server**

| Task | Command |
|---|---|
| Disk space | `df -h /` |
| Memory | `free -h` |
| Ports in use | `ss -ltnp` |
