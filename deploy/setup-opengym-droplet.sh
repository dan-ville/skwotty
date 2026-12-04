#!/usr/bin/env bash
# Set up a self-hosted openGym instance (https://github.com/DuarteSantos8/openGym)
# on a fresh Ubuntu 22.04 / 24.04 DigitalOcean droplet, behind Caddy with automatic HTTPS.
#
# Usage (as root on the droplet):
#   bash setup-opengym-droplet.sh gym.example.com
#
# Before running: point an A record for that domain at the droplet's public IP.
# Passkeys only work over HTTPS on a real hostname, so a domain is required.
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR="/opt/opengym"
BACKUP_DIR="/opt/opengym-backups"

if [[ $EUID -ne 0 ]]; then echo "Run as root (or with sudo)." >&2; exit 1; fi
if [[ -z "$DOMAIN" || "$DOMAIN" == *"://"* || "$DOMAIN" == */* ]]; then
  echo "Usage: $0 <bare-domain, e.g. gym.example.com>" >&2; exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Checking DNS for $DOMAIN"
apt-get update -y
apt-get install -y ca-certificates curl gnupg git ufw dnsutils debian-keyring debian-archive-keyring apt-transport-https
PUBLIC_IP="$(curl -fsS --max-time 3 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address || true)"
RESOLVED="$(dig +short A "$DOMAIN" | tail -n1)"
if [[ -n "$PUBLIC_IP" && "$RESOLVED" != "$PUBLIC_IP" ]]; then
  echo "WARNING: $DOMAIN resolves to '${RESOLVED:-nothing}', but this droplet is $PUBLIC_IP."
  echo "         Caddy cannot get a certificate until DNS points here. Continuing anyway."
fi

echo "==> Installing Docker (official repo)"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "==> Installing Caddy (official repo)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> Firewall: SSH, HTTP, HTTPS only"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> Fetching openGym into $APP_DIR"
if [[ -d "$APP_DIR/.git" ]]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone https://github.com/DuarteSantos8/openGym "$APP_DIR"
fi
cd "$APP_DIR"

if [[ ! -f .env ]]; then
  cp .env.example .env
  sed -i \
    -e "s|^RP_ID=.*|RP_ID=${DOMAIN}|" \
    -e "s|^ORIGIN=.*|ORIGIN=https://${DOMAIN}|" \
    -e "s|^WEB_PORT=.*|WEB_PORT=127.0.0.1:8080|" \
    .env
  cat >> .env <<'EOF'

# Added by setup-opengym-droplet.sh
# The first profile registered on this empty instance becomes admin. Register yours right away.
FIRST_USER_ADMIN=1
EOF
else
  echo "    .env already exists; leaving it as is."
fi
# WEB_PORT=127.0.0.1:8080 publishes the web container on localhost only. Docker's published
# ports bypass UFW, so without this, plain-HTTP :8080 would be reachable from the internet.

echo "==> Starting openGym"
docker compose pull
docker compose up -d

echo "==> Configuring Caddy for https://$DOMAIN"
cat > /etc/caddy/Caddyfile <<EOF
${DOMAIN} {
    reverse_proxy localhost:8080
}
EOF
systemctl enable caddy
systemctl reload caddy || systemctl restart caddy

echo "==> Nightly backup of ./data at 03:15, keeping 14 days, in $BACKUP_DIR"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cat > /etc/cron.d/opengym-backup <<EOF
15 3 * * * root cd $APP_DIR && tar czf $BACKUP_DIR/opengym-\$(date +\%F).tar.gz data/ && find $BACKUP_DIR -name 'opengym-*.tar.gz' -mtime +14 -delete
EOF

echo "==> Health check"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8080/api/health >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -fsS http://127.0.0.1:8080/api/health && echo

cat <<EOF

Done. Next:
  1. Open https://${DOMAIN} and create your profile NOW. With FIRST_USER_ADMIN=1 it becomes admin.
  2. Optionally lock signups down: add INVITE_ONLY=1 (and ALLOW_GUEST=0) to $APP_DIR/.env,
     then: cd $APP_DIR && docker compose up -d
  3. Update later with: cd $APP_DIR && git pull && docker compose pull && docker compose up -d
EOF
