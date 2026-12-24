#!/bin/sh
set -eu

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
