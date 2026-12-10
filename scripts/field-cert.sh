#!/bin/sh
# The field server's certificate (scripts/field-mode.md): a real Let's Encrypt certificate for
# field.robotics.makerlabkids.com, proved through Cloudflare DNS (a TXT record), so the field
# laptop never has to be on the internet itself. Run it at home, with internet, every 60 days
# or so (certificates last 90). Needs acme.sh (curl https://get.acme.sh | sh) and, in
# /workspace/.env (or the file in ENV_FILE), CF_Token: a Cloudflare API token with
# Zone > DNS > Edit for makerlabkids.com. The token is never printed.
# Writes field-cert/fullchain.pem and field-cert/privkey.pem next to the repository (gitignored).
set -e
NAME="${FIELD_NAME:-field.robotics.makerlabkids.com}"
ENV_FILE="${ENV_FILE:-/workspace/.env}"
set -a; . "$ENV_FILE"; set +a
cd "$(dirname "$0")/.."
mkdir -p field-cert
ACME="${ACME:-$HOME/.acme.sh/acme.sh}"
"$ACME" --issue --server letsencrypt --dns dns_cf -d "$NAME" --keylength ec-256 || [ $? -eq 2 ]   # 2: still valid, not renewed
"$ACME" --install-cert -d "$NAME" --ecc --fullchain-file field-cert/fullchain.pem --key-file field-cert/privkey.pem
echo "field-cert/fullchain.pem and field-cert/privkey.pem are ready for $NAME"
