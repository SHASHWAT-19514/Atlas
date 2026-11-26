import 'dotenv/config';
import express from 'express';
import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import {
  ChatRole,
  ChatSpeedMode,
  ClientChatMessage,
  runMultiTurnChat,
} from './server/geminiChat.ts';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/export-git-bundle', async (_req, res) => {
    const tmpBundlePath = path.join(
      os.tmpdir(),
      `atlas-resolve-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.bundle`
    );

    try {
      await execFileAsync('git', ['bundle', 'create', tmpBundlePath, '--all'], {
        cwd: __dirname,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.download(tmpBundlePath, 'atlas-resolve.bundle', async (err) => {
        await fs.unlink(tmpBundlePath).catch(() => {});
        if (err && !res.headersSent) {
          res.status(500).json({ error: 'Failed to stream git bundle.' });
        }
      });
    } catch (err: unknown) {
      await fs.unlink(tmpBundlePath).catch(() => {});
      const message =
        err instanceof Error ? err.message : 'Unable to create git repository bundle.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        message?: string;
        history?: ClientChatMessage[];
        role?: ChatRole;
        speedMode?: ChatSpeedMode;
        catalogContext?: string;
      };

      const role: ChatRole =
        body.role === 'pricing_strategist' || body.role === 'supplier_auditor'
          ? body.role
          : 'inventory_analyst';
      const speedMode: ChatSpeedMode = body.speedMode === 'fast' ? 'fast' : 'standard';

      const result = await runMultiTurnChat({
        message: body.message ?? '',
        history: Array.isArray(body.history) ? body.history : [],
        role,
        speedMode,
        catalogContext: body.catalogContext,
      });

      res.json(result);
    } catch (err: unknown) {
      const errorObj = err as { statusCode?: number; status?: number; message?: string };
      const status = errorObj.statusCode ?? errorObj.status ?? 500;
      const message =
        errorObj.message || 'Unable to complete Gemini chat request. Please try again.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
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
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atlas Resolve server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
