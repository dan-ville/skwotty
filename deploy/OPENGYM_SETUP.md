# Agent instructions: deploy openGym on this DigitalOcean droplet

You are running on the droplet itself. Goal: a working openGym instance
(https://github.com/DuarteSantos8/openGym) served at `https://<DOMAIN>`, with the
API and web containers running under Docker Compose behind Caddy (automatic HTTPS).

The setup script `deploy/setup-opengym-droplet.sh` (next to this file) does the
whole install. Your job is to check the preconditions, run it, verify the result,
and fix anything that goes wrong. Work through the steps in order.

## 0. Ask the user first

Ask for the **domain** (e.g. `gym.example.com`) if they have not given it. Do not
guess it. Passkeys are bound to this hostname, so changing it later invalidates
every passkey: confirm the spelling before continuing.

## 1. Preflight (report each result before installing anything)

- OS: `cat /etc/os-release`. Expect Ubuntu 22.04 or 24.04. Anything else: stop and tell the user.
- Privileges: `id -u` must be 0, or `sudo -n true` must work. Otherwise ask the user to rerun as root.
- Public IP: `curl -s http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address`
- DNS: `dig +short A <DOMAIN>` (install `dnsutils` if missing) must equal the public IP.
  If it does not, tell the user which A record to create and **wait** until it resolves.
  Caddy cannot get a certificate otherwise, and Let's Encrypt rate-limits repeated failures.
- Ports 80/443 free: `ss -ltnp | grep -E ':(80|443)\b'`. If something else (nginx, apache)
  holds them, ask the user before stopping or removing it.
- Memory and disk: `free -h`, `df -h /`. Under 1 GB of RAM, suggest adding swap
  (`fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`,
  plus an `/etc/fstab` line) and ask before doing it.
- Existing install: if `/opt/opengym` already exists, it may hold real user data.
  Do not delete or overwrite `/opt/opengym/data` or `/opt/opengym/.env`. The script
  reuses both; tell the user it is upgrading an existing instance.

## 2. Install

Read `deploy/setup-opengym-droplet.sh` first, so you know what it changes. Then run it:

```bash
sudo bash deploy/setup-opengym-droplet.sh <DOMAIN>
```

The script:
- installs Docker and Caddy, and enables UFW with only SSH, 80 and 443 open;
- clones openGym into `/opt/opengym` and writes `.env` with `RP_ID=<DOMAIN>`,
  `ORIGIN=https://<DOMAIN>`, `WEB_PORT=127.0.0.1:8080` and `FIRST_USER_ADMIN=1`;
- runs `docker compose pull && docker compose up -d`;
- writes `/etc/caddy/Caddyfile` to reverse-proxy `<DOMAIN>` to `localhost:8080`;
- adds a nightly backup of `/opt/opengym/data` to `/opt/opengym-backups` (kept 14 days).

**Caution:** it replaces `/etc/caddy/Caddyfile`. If that file already serves other
sites, back it up and merge the openGym block in by hand instead.

## 3. Verify (all must pass before you report success)

```bash
cd /opt/opengym && docker compose ps            # api and web both "running"/"Up"
curl -s http://127.0.0.1:8080/api/health         # JSON starting with {"ok":true
curl -sI https://<DOMAIN> | head -1              # HTTP/2 200 with a valid certificate
curl -s https://<DOMAIN>/api/health              # same JSON as above, via HTTPS
ss -ltnp | grep 8080                             # bound to 127.0.0.1 only, NOT 0.0.0.0
grep -E '^(RP_ID|ORIGIN|WEB_PORT|FIRST_USER_ADMIN)=' /opt/opengym/.env
```

If port 8080 shows `0.0.0.0` or `[::]`, the web container is reachable over plain
HTTP from the internet (Docker's published ports bypass UFW). Fix `WEB_PORT` in
`.env` and run `docker compose up -d`.

## 4. Hand back to the user

Tell them:
1. Open `https://<DOMAIN>` **now** and create their profile. The first profile
   on the empty instance becomes admin (`FIRST_USER_ADMIN=1`), so this must happen
   before the address is shared.
2. After that, they can lock sign-ups down with `INVITE_ONLY=1` and `ALLOW_GUEST=0`
   in `.env`. Offer to set these once they confirm their profile exists.
3. For the mobile app, the server address is `https://<DOMAIN>`. The API is reached
   via `/api` through the web container; it is not exposed on its own.
4. Backups stay on the droplet only. Recommend DigitalOcean droplet backups or an
   off-site copy of `/opt/opengym-backups`.

## Troubleshooting

- Logs: `cd /opt/opengym && docker compose logs --tail=100 api web`, `journalctl -u caddy -n 100`.
- **Certificate errors**: almost always DNS not pointing at the droplet, or ports 80/443
  blocked (also check any DigitalOcean Cloud Firewall in the control panel).
- **Changed `.env`**: apply with `docker compose up -d`, never `docker compose restart`
  (restart does not reread `.env`).
- **Passkey sign-in fails**: `RP_ID` must be the bare hostname and `ORIGIN` must be
  exactly `https://<DOMAIN>` with no trailing slash, and the site must be opened at that address.
- **Uploads fail with 413**: Caddy has no body limit by default. Check `MEDIA_UPLOAD_MAX` in `.env`.
- Upstream docs: `/opt/opengym/docs/SELF_HOSTING.md` and `/opt/opengym/.env.example`.
  Read them before inventing a fix.

## Do not

- Delete or move `/opt/opengym/data`, especially `data/secret` and `data/db.json`. They
  hold every account; losing `secret` signs everyone out.
- Change `RP_ID`/`ORIGIN` after users have registered without asking the user.
- Publish port 8080 (or the API) on a public interface, or disable UFW.
- Add CORS headers in Caddy. openGym's docs say a second `Access-Control-Allow-Origin`
  breaks the phone app.
- Run `docker compose down -v`, `docker system prune -a --volumes` or anything else that
  removes data without the user's explicit OK.

## Updating later

```bash
cd /opt/opengym && tar czf /opt/opengym-backups/pre-update-$(date +%F).tar.gz data/ \
  && git pull && docker compose pull && docker compose up -d
```
Then rerun the checks in step 3.
