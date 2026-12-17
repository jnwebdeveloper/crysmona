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

Domain for now: `client1.orbinexaglobal.com` (temporary; see "Switching to crysmona.com" at the end). Replace these placeholders throughout: `VPS_IP` and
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
`package.json`, and `ops/vps/` holds `deploy.sh`, `nginx/client1.orbinexaglobal.com.conf` (in use now),
`nginx/crysmona.com.conf` (for later) and this README.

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

* `ops/vps/nginx/client1.orbinexaglobal.com.conf` already has the domain filled in (`server_name client1.orbinexaglobal.com`).
* Create `.env.production.local` in the project folder (git-ignored). Copy the Vercel values
  (Vercel → Settings → Environment Variables) and change these:

```
# prod = login codes by SMS (Twilio). stag = fixed code 123456, no SMS.
APP_MODE=prod
NODE_ENV=production
API_PORT=4000
WEB_ORIGIN=https://client1.orbinexaglobal.com
TRUST_PROXY=127.0.0.1
DATABASE_URL=postgresql://ong_crysmona_db_usr:DB_PASSWORD@localhost:5432/ong_crysmona_db
ETSY_REDIRECT_URI=https://client1.orbinexaglobal.com/api/inventory/etsy/callback
# Same as Vercel: PAYPAL_*, TWILIO_*, OTP_COUNTRY_CODE, STORAGE_* / STORAGE_ACTIVE,
# ETSY_CLIENT_ID, ETSY_SHARED_SECRET, ETSY_SHOP_ID, INV_ENCRYPTION_KEY
```

If you change `API_PORT`, change the port in `client1.orbinexaglobal.com.conf` too.

**2.2 Upload them (PC, Git Bash)**

```bash
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/deploy.sh" root@VPS_IP:/var/www/apps/crysmona/website/
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/nginx/client1.orbinexaglobal.com.conf" root@VPS_IP:/etc/nginx/sites-available/client1.orbinexaglobal.com
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/.env.production.local" root@VPS_IP:/var/www/apps/crysmona/website/shared/.env
```

| File on PC | Goes to on VPS |
|---|---|
| `/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/deploy.sh` | `/var/www/apps/crysmona/website/deploy.sh` |
| `/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/nginx/client1.orbinexaglobal.com.conf` | `/etc/nginx/sites-available/client1.orbinexaglobal.com` |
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
ln -s /etc/nginx/sites-available/client1.orbinexaglobal.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

## 7. HTTPS (VPS, once)

Point an `A` record for `client1` in the orbinexaglobal.com DNS to `VPS_IP` first.

```bash
certbot --nginx -d client1.orbinexaglobal.com --redirect
```

## 8. Third-party settings for the new domain (once)

* **Cloudflare R2** → bucket → Settings → CORS: add `https://client1.orbinexaglobal.com`
  to `AllowedOrigins`, or admin uploads fail.
* **PayPal** → Apps & Credentials → app → Webhooks: `https://client1.orbinexaglobal.com/api/paypal/webhook`
  (events: CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.DENIED,
  PAYMENT.CAPTURE.DECLINED). Put the new webhook ID in `shared/.env` as `PAYPAL_WEBHOOK_ID`.
* **Etsy** app: callback URL `https://client1.orbinexaglobal.com/api/inventory/etsy/callback`.

After editing `shared/.env` on the server: `pm2 reload crysmona-api --update-env`.

## Updating the site

Steps 4 and 5 only:

```bash
cd /c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0
npm run package
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/release/crysmona.tgz" root@VPS_IP:/var/www/apps/crysmona/website/crysmona.tgz
```
```bash
/var/www/apps/crysmona/website/deploy.sh
```

## Useful commands (VPS)

| Task | Command |
|---|---|
| API status | `pm2 status` |
| Live logs | `pm2 logs crysmona-api` |
| Restart API | `pm2 reload crysmona-api --update-env` |
| Roll back | `ln -sfn /var/www/apps/crysmona/website/releases/<older> /var/www/apps/crysmona/website/current && pm2 reload crysmona-api` |
| Releases | `ls -1t /var/www/apps/crysmona/website/releases` |
| DB backup | `pg_dump -Fc "postgresql://ong_crysmona_db_usr:DB_PASSWORD@localhost:5432/ong_crysmona_db" -f /var/www/apps/crysmona/website/backups/crysmona-$(date +%F).dump` |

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

* `https://client1.orbinexaglobal.com` loads, and refreshing a product page doesn't give a 404.
* `/admin` login works, and an image upload works (this tests R2 CORS).
* A PayPal sandbox checkout completes.
* `pm2 logs crysmona-api --lines 50` shows no errors.

## Switching to crysmona.com (later)

Once `crysmona.com` points to `VPS_IP` (`A` records for `crysmona.com` and `www`):

1. Upload and enable the new site (PC, then VPS):

```bash
scp "/c/Users/akhil/Documents/projects/jnwebdevelop/crysmona-v2.0.0/ops/vps/nginx/crysmona.com.conf" root@VPS_IP:/etc/nginx/sites-available/crysmona.com
```

```bash
ln -s /etc/nginx/sites-available/crysmona.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d crysmona.com -d www.crysmona.com --redirect
```

2. In `/var/www/apps/crysmona/website/shared/.env` set `WEB_ORIGIN=https://crysmona.com` and
   `ETSY_REDIRECT_URI=https://crysmona.com/api/inventory/etsy/callback`, then
   `pm2 reload crysmona-api --update-env`.
3. Update R2 CORS, the PayPal webhook and the Etsy callback (step 8) to `https://crysmona.com`.
4. Turn off the temporary site:

```bash
rm /etc/nginx/sites-enabled/client1.orbinexaglobal.com
nginx -t && systemctl reload nginx
```
