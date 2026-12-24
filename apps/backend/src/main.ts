import { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AppModule } from './app.module';
import { AuthService } from './auth/auth.service';
import { PrismaService } from './prisma/prisma.service';
import { configureJsonBodyParsers } from './common/json-body-parsers';
import { noindexMiddleware } from './common/noindex.middleware';
import { uploadsDir } from './common/upload/image-upload.config';

// Known example/placeholder secrets that appear verbatim in this repo's own
// .env.example, docker-compose.yml, and the CasaOS/ZimaOS app-store
// manifest (casaos/docker-compose.yml) — that manifest hardcodes a literal
// default value (CasaOS app-store installers pre-fill it and many
// non-technical self-hosters click through without changing it) rather
// than failing loudly the way `${JWT_SECRET:?...}` does in the main
// docker-compose.yml. This is a defense-in-depth backstop that applies to
// every deployment path, not just CasaOS: refuse to issue/verify sessions
// signed with a known-public or too-short secret instead of silently
// running with one an attacker can read directly from the public repo.
const KNOWN_PLACEHOLDER_JWT_SECRETS = new Set([
  'please-change-this-to-a-long-random-string',
  'change-me-to-a-long-random-string',
  'change-me',
  'changeme',
  'secret',
  'your-secret-here',
]);
const MIN_JWT_SECRET_LENGTH = 32;

// Where a self-generated secret is persisted so it survives container
// restarts/recreates — a dedicated volume, deliberately NOT under
// UPLOADS_DIR (that directory is served as static files at /api/uploads/,
// see below; a secret has no business living anywhere web-servable even
// if today's static middleware happens to ignore dotfiles).
const JWT_SECRET_STATE_FILE =
  process.env.JWT_SECRET_STATE_FILE ?? '/data/state/jwt-secret';

function isUsableSecret(secret: string): boolean {
  return (
    secret.length >= MIN_JWT_SECRET_LENGTH &&
    !KNOWN_PLACEHOLDER_JWT_SECRETS.has(secret.toLowerCase())
  );
}

// Resolves the JWT signing secret and returns it — also sets
// process.env.JWT_SECRET so every other module that reads it directly
// (auth.module.ts, jwt.strategy.ts, realtime.module.ts) sees the same
// value, since this runs before NestFactory.create() instantiates them.
//
// An explicit, valid JWT_SECRET env var always wins (the main
// docker-compose.yml enforces one via `${JWT_SECRET:?...}`, which fails at
// compose-parse time before the container even starts). Otherwise — most
// commonly a CasaOS/ZimaOS install, whose app-store manifest hardcodes a
// placeholder that most non-technical self-hosters never change — this
// generates a real random secret once and persists it, so the install
// just works with zero manual config instead of crash-looping with an
// opaque "Internal Server Error" the operator has no way to diagnose.
// Sessions stay valid across restarts because the same secret is reused
// from JWT_SECRET_STATE_FILE every time. Only if persistence itself is
// impossible (e.g. the volume isn't writable) does this still refuse to
// boot, as a last-resort safety net.
function resolveJwtSecret(): string {
  const envSecret = (process.env.JWT_SECRET ?? '').trim();
  if (isUsableSecret(envSecret)) {
    return envSecret;
  }

  try {
    if (existsSync(JWT_SECRET_STATE_FILE)) {
      const persisted = readFileSync(JWT_SECRET_STATE_FILE, 'utf8').trim();
      if (isUsableSecret(persisted)) {
        return persisted;
      }
    }
    const generated = randomBytes(32).toString('hex');
    mkdirSync(dirname(JWT_SECRET_STATE_FILE), { recursive: true });
    writeFileSync(JWT_SECRET_STATE_FILE, generated, { mode: 0o600 });
    console.warn(
      `JWT_SECRET was not set (or was a known placeholder) — generated a random one and saved it to ${JWT_SECRET_STATE_FILE}. ` +
        'It will be reused on every restart, so existing sessions stay valid. Set JWT_SECRET explicitly instead if you manage this deployment by hand.',
    );
    return generated;
  } catch (err) {
    console.error(
      `Refusing to start: JWT_SECRET is missing, a known placeholder value, or shorter than ${MIN_JWT_SECRET_LENGTH} characters, ` +
        `and a random one could not be generated/persisted at ${JWT_SECRET_STATE_FILE}: ${err instanceof Error ? err.message : String(err)}. ` +
        'Set a real, unique, random JWT_SECRET (e.g. `openssl rand -hex 32`) before starting the backend — ' +
        'this protects every session this server will ever issue.',
    );
    process.exit(1);
  }
}

async function bootstrap() {
  process.env.JWT_SECRET = resolveJwtSecret();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true, // signed aggregator webhooks are verified against the exact bytes received
  });

  app.use(
    helmet({
      // Uploaded images are fetched cross-origin-ish (via the frontend's
      // same-origin /api proxy, but still through an <img> tag) — the
      // default helmet CORP header blocks that in some browsers.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(noindexMiddleware);
  const preview = process.env.AFTER6_PREVIEW_MODE === 'true';
  if (preview) {
    if (new URL(process.env.DATABASE_URL ?? '').pathname !== '/after6preview'
        || process.env.DEMO_MODE !== 'true'
        || process.env.DEMO_USER_EMAIL !== 'preview@after6.invalid') {
      throw new Error('Public preview must use the isolated preview database');
    }
    // A public preview may show the UI but may not mutate records, trigger
    // payment requests, configure integrations, or write operational settings.
    app.use((req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
      const parts = req.path.toLowerCase().split('/').filter(Boolean);
      const path = '/' + parts.join('/');
      const sensitive = parts[0] === 'api' && parts[1] === 'v1' &&
        ['backup', 'backups', 'integration', 'integrations', 'integration-api-keys', 'staff-api-keys', 'sync', 'system', 'payment-gateways'].includes(parts[2] ?? '');
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !sensitive) return next();
      if (req.method === 'POST' && ['/api/v1/auth/demo-login', '/api/v1/auth/logout'].includes(path)) return next();
      return res.status(403).json({ statusCode: 403, message: 'Temporary public preview is read-only.' });
    });
  }
  // Forwarded headers (X-Forwarded-For/-Proto) are ignored unless the operator
  // says how many proxy hops sit in front of this process. A number only —
  // never `true`, which would let any client spoof its address.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy !== undefined && trustProxy !== '') {
    const hops = Number(trustProxy);
    if (!Number.isInteger(hops) || hops < 0 || hops > 5) {
      console.error(
        'Refusing to start: TRUST_PROXY must be a whole number of proxy hops (0-5), not "true" or an address list.',
      );
      process.exit(1);
    }
    app.set('trust proxy', hops);
  }
  configureJsonBodyParsers(app);
  app.use(cookieParser());
  // Browsers only ever talk to the web container (same origin, /api is proxied),
  // and a website's backend calls the Integration API server-to-server, so the
  // only origin that needs CORS is the dashboard itself. Several can be listed,
  // comma-separated; never "*" (credentials are on).
  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:1995')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });
  app.setGlobalPrefix('api');
  app.useStaticAssets(uploadsDir(), { prefix: '/api/uploads/' });

  // Full route/schema map — genuinely useful in dev, but an unauthenticated
  // information-disclosure surface (every endpoint shape, DTO field, and
  // permission key) if left reachable in production. Opt in explicitly via
  // ENABLE_SWAGGER=true if a deployment wants it anyway (e.g. behind its
  // own reverse-proxy auth).
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_SWAGGER === 'true'
  ) {
    const config = new DocumentBuilder()
      .setTitle('OrderRestro API')
      .setDescription('REST API for the OrderRestro management system')
      .setVersion('1.0')
      .addCookieAuth('nodedr_session')
      .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'integration-key')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT ?? 4000;
  if (preview) {
    await app.init();
    const prisma = app.get(PrismaService);
    const auth = app.get(AuthService);
    const count = await prisma.restaurant.count();
    if (count === 0) {
      await auth.register({
        restaurantName: 'AFTER 6 POS — Preview',
        branchName: 'Test Branch',
        ownerName: 'Preview Visitor',
        email: 'preview@after6.invalid',
        password: randomBytes(32).toString('hex'),
        setupToken: process.env.SETUP_TOKEN,
        regionalSettings: { country: 'IN', currency: 'INR', timezone: 'Asia/Kolkata', taxRegime: 'INDIA_GST' },
      });
    }
    const visitor = await prisma.user.findFirst({
      where: { email: 'preview@after6.invalid', isActive: true },
      select: { id: true },
    });
    if (!visitor || await prisma.restaurant.count() !== 1 || await prisma.user.count() !== 1) {
      throw new Error('Preview database contains unexpected accounts; refusing public access');
    }
  }
  await app.listen(port);
  console.log(`OrderRestro API listening on :${port} (docs at /api/docs)`);
}
void bootstrap();
