#!/bin/sh
# Copies the site to the VPS (Caddy serves /var/www/cxmxrgo as cxmxrgo.com).
# Run from this folder: sh deploy.sh
set -e
KEY="$HOME/.ssh/pgc_vps_ed25519"
HOST="root@167.233.41.193"
# Only these files go up. The page goes last, so it never asks for a file that is not there yet.
scp -q -r -i "$KEY" fonts light.png light-in.png land.png globe.js motion.js style.css favicon.svg apple-touch-icon.png og.png about index.html "$HOST:/var/www/cxmxrgo/"
ssh -i "$KEY" "$HOST" 'chmod -R a+rX /var/www/cxmxrgo'
echo "Deployed to https://cxmxrgo.com"
