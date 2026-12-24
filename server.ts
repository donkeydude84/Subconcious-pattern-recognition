import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeEntry, extractErrorStatus } from './server/analyzer.ts';
import type { AnalyzeRequestPayload } from './src/types/analysis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const body = req.body as Partial<AnalyzeRequestPayload> | undefined;
      if (!body || (body.inputKind !== 'text' && body.inputKind !== 'audio')) {
        res.status(400).json({ error: 'Invalid inputKind. Expected "text" or "audio".' });
        return;
      }

      if (body.inputKind === 'text') {
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text) {
          res.status(400).json({ error: 'Text entry cannot be empty.' });
          return;
        }
        if (text.length > 30000) {
          res.status(400).json({ error: 'Text entry exceeds the 30,000-character limit.' });
          return;
        }
      }

      if (body.inputKind === 'audio') {
        const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
        if (!audioBase64) {
          res.status(400).json({ error: 'Audio recording data is required.' });
          return;
        }
        if (audioBase64.length > 22_000_000) {
          res.status(400).json({ error: 'Audio clip is too large. Please keep recordings under ~15 MB.' });
          return;
        }
      }

      const voiceMode = body.voiceMode === 'clinical' ? 'clinical' : 'detective';
      const previousEntries = Array.isArray(body.previousEntries) ? body.previousEntries : [];

      const result = await analyzeEntry({
        inputKind: body.inputKind,
        text: body.text,
        audioBase64: body.audioBase64,
        audioMimeType: body.audioMimeType,
        voiceMode,
        previousEntries,
      });

      res.json(result);
    } catch (error) {
      const status = extractErrorStatus(error);
      const rawMessage =
        error instanceof Error ? error.message : 'Unable to analyze entry right now.';

      let message = rawMessage;
      if (
        status === 401 ||
        status === 403 ||
        rawMessage.includes('API key not valid') ||
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('UNAUTHENTICATED')
      ) {
        message =
          'Gemini API authentication failed. Please check or select a valid API key in Settings > Secrets.';
      } else if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        message =
          'Gemini API quota limit reached. Wait a moment or select a billing-enabled API key in Settings > Secrets.';
      }

      console.warn(`Analysis request failed (HTTP ${status || 500}): ${message}`);

      const httpStatus = status >= 400 && status < 600 ? status : 500;
      res.status(httpStatus).json({ error: message });
    }
  });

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
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Subtext server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
