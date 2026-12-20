#!/bin/sh
# Copies the site to the VPS (Caddy serves /var/www/cxmxrgo as cxmxrgo.com).
# Run from this folder: sh deploy.sh
set -e
KEY="$HOME/.ssh/pgc_vps_ed25519"
HOST="root@167.233.41.193"
scp -q -i "$KEY" index.html style.css favicon.svg "$HOST:/var/www/cxmxrgo/"
ssh -i "$KEY" "$HOST" 'chmod -R a+rX /var/www/cxmxrgo'
echo "Deployed to https://cxmxrgo.com"
