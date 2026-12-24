#!/bin/sh
set -eu

# A disposable public preview must never share the operational database.
if [ "${AFTER6_PREVIEW_MODE:-}" = "true" ]; then
  export DATABASE_URL="$(node -e 'const u=new URL(process.env.DATABASE_URL); if(u.pathname!=="/after6pos") throw Error("Unexpected production database"); u.pathname="/after6preview"; process.stdout.write(u.href)')"
  export DEMO_MODE=true
  export DEMO_USER_EMAIL=preview@after6.invalid
  export ALLOW_PUBLIC_SIGNUP=false
  # Separate the signing key so preview sessions cannot be reused in production.
  export JWT_SECRET="$(node -e 'const c=require("node:crypto");const s=process.env.JWT_SECRET;if(!s||s.length<32)throw Error("JWT secret required");process.stdout.write(c.createHmac("sha256",s).update("after6-public-preview-v1").digest("hex"))')"
fi

# Normal self-hosted installations retain the original migration flow.
# Neon-specific recovery is explicit and only handles the known failed
# gateway-history migration. Do not edit historical migration checksums.
if ! npx prisma migrate deploy; then
  if [ "${AFTER6_NEON_MIGRATION_COMPAT:-}" != "1" ]; then
    exit 1
  fi
  migration=20261127020100_gateway_order_history
  # Refuse to recover an unrelated failure, multiple failures, or a missing ledger.
  # Never reset or drop a database or mark an unexecuted migration applied.
  match=$(psql "$DATABASE_URL" -X -A -t -v ON_ERROR_STOP=1 -c "SELECT CASE WHEN count(*) = 1 AND count(*) FILTER (WHERE migration_name = '$migration') = 1 THEN 'yes' ELSE 'no' END FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL")
  if [ "$match" != "yes" ]; then
    echo 'Neon compatibility recovery refused: migration ledger does not match the known failure.' >&2
    exit 1
  fi
  echo 'Applying Neon-compatible gateway-history migration with all protection triggers retained.'
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f prisma/neon-gateway-order-history.sql
  # Only after the equivalent SQL transaction has committed.
  npx prisma migrate resolve --applied "$migration"
  npx prisma migrate deploy
fi

exec node dist/src/main.js
