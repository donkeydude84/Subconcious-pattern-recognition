import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfiguredModel, getDeepAuditModel, getModelChain } from './server/analyzer.ts';
import { analysisRouter } from './server/routes/analysisRouter.ts';
import { billingRouter } from './server/routes/billingRouter.ts';
import { DEFAULT_RATE_LIMITS } from './server/middleware/rateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env.local first (higher precedence than .env); existing shell env vars still win.
dotenv.config({ path: path.resolve(__dirname, '.env.local') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function isDevTierHeadersEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_DEV_TIER_HEADER === 'true'
  );
}

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      model: getConfiguredModel('pro'),
      freeModel: getConfiguredModel('free'),
      deepAuditModel: getDeepAuditModel(),
      fallbackModels: getModelChain('pro').slice(1),
      devTierHeadersEnabled: isDevTierHeadersEnabled(),
      scoreApiDisabled: true,
      freeAnonymousDailyLimit: DEFAULT_RATE_LIMITS.anonymousDaily.max,
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      freeRateLimit: {
        analyzePer15Min: DEFAULT_RATE_LIMITS.analyze.free.max,
        synthesizePer15Min: DEFAULT_RATE_LIMITS.synthesize.free.max,
      },
    });
  });

  app.use(analysisRouter);
  app.use(billingRouter);

  // Always return JSON 404 for unknown /api routes before Vite/static middleware
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Serve PWA manifest, service worker, icons, OG card, archetype WebP images, and optional static audio
  const manifestPath = path.resolve(__dirname, 'public/manifest.json');
  if (fs.existsSync(manifestPath)) {
    app.get('/manifest.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json');
      res.sendFile(manifestPath);
    });
  }
  const swPath = path.resolve(__dirname, 'public/sw.js');
  if (fs.existsSync(swPath)) {
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Service-Worker-Allowed', '/');
      res.sendFile(swPath);
    });
  }
  const ogCardPath = path.resolve(__dirname, 'public/og-card.png');
  if (fs.existsSync(ogCardPath)) {
    app.get('/og-card.png', (_req, res) => {
      res.sendFile(ogCardPath);
    });
  }
  const publicIconsDir = path.resolve(__dirname, 'public/icons');
  if (fs.existsSync(publicIconsDir)) {
    app.use('/icons', express.static(publicIconsDir));
  }
  const publicImagesDir = path.resolve(__dirname, 'public/images');
  if (fs.existsSync(publicImagesDir)) {
    app.use('/images', express.static(publicImagesDir));
  }
  const publicAudioDir = path.resolve(__dirname, 'public/audio');
  if (fs.existsSync(publicAudioDir)) {
    app.use('/audio', express.static(publicAudioDir));
  }

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Subtext server listening on http://0.0.0.0:${PORT} (model: ${getConfiguredModel('pro')}, freeModel: ${getConfiguredModel('free')}, devTierHeaders: ${isDevTierHeadersEnabled()}, scoreApiDisabled: true, apiConfigured: ${Boolean(process.env.GEMINI_API_KEY?.trim())})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
