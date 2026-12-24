import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_DOC_TYPES = new Map<string, string>([
  ['.pdf', 'application/pdf'],
  [
    '.docx',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  [
    '.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  [
    '.pptx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
]);

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_DOC_TYPES.values());

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveDocMimeType(file: Express.Multer.File): string | null {
  const mime = (file.mimetype || '').toLowerCase();
  if (ALLOWED_MIME_SET.has(mime)) {
    return mime;
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  return ALLOWED_DOC_TYPES.get(ext) ?? null;
}

function extractApiError(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const e = err as { status?: number; statusCode?: number; message?: string };
    const status =
      typeof e.status === 'number' && e.status >= 400 && e.status < 600
        ? e.status
        : typeof e.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600
          ? e.statusCode
          : 500;
    const message =
      typeof e.message === 'string' && e.message.trim().length > 0
        ? e.message.trim()
        : 'Upstream request failed.';
    return { status, message };
  }
  return { status: 500, message: 'Unexpected server error.' };
}

function buildDocPrompt(mode: string, question: string): string {
  const cleanQuestion = question.trim().slice(0, 1500);
  if (mode === 'extract') {
    return [
      'Extract the key structured details from this document as clean, readable Markdown.',
      'Include sections for Overview, Key Dates / Times, Pricing / Numbers, Seating or Venue Notes, and Action Items (omit empty sections).',
      cleanQuestion ? `Focus specifically on: ${cleanQuestion}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  if (mode === 'qa' && cleanQuestion) {
    return [
      'Answer the following question accurately using only the attached document.',
      'If the document does not contain the answer, say so clearly.',
      `Question: ${cleanQuestion}`,
    ].join('\n\n');
  }
  return [
    'Provide a concise, well-structured summary of this document in Markdown with short bullet points for the most important details.',
    cleanQuestion ? `Also address: ${cleanQuestion}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max
    files: 1,
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/docs/analyze', (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'File is too large. Upload a PDF, DOCX, XLSX, or PPTX under 15 MB.',
          });
          return;
        }
        next(err);
        return;
      }
      void (async () => {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({
            error: 'Server API key is not configured for document analysis.',
          });
          return;
        }

        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
          res.status(400).json({
            error: 'Please attach a PDF, DOCX, XLSX, or PPTX document.',
          });
          return;
        }

        const resolvedMime = resolveDocMimeType(file);
        if (!resolvedMime) {
          res.status(400).json({
            error: 'Unsupported file type. Upload a .pdf, .docx, .xlsx, or .pptx file.',
          });
          return;
        }

        const rawMode = typeof req.body?.mode === 'string' ? req.body.mode : 'summary';
        const mode =
          rawMode === 'extract' || rawMode === 'qa' || rawMode === 'summary'
            ? rawMode
            : 'summary';
        const question = typeof req.body?.question === 'string' ? req.body.question : '';

        if (mode === 'qa' && question.trim().length < 2) {
          res.status(400).json({
            error: 'Enter a question to ask about the attached document.',
          });
          return;
        }

        const base64Data = file.buffer.toString('base64');
        const promptText = buildDocPrompt(mode, question);

        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            input: [
              {
                type: 'document',
                data: base64Data,
                mime_type: resolvedMime,
              },
              {
                type: 'text',
                text: promptText,
              },
            ],
            store: false,
          });

          const text = interaction.output_text?.trim() ?? '';
          if (!text) {
            res.status(502).json({
              error: 'No analysis text was returned for this document.',
            });
            return;
          }

          res.json({
            text,
            filename: path.basename(file.originalname || 'document'),
            mimeType: resolvedMime,
            mode,
          });
        } catch (apiErr) {
          const { status, message } = extractApiError(apiErr);
          res.status(status).json({ error: message });
        }
      })();
    });
  });

  app.post('/api/search', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Server API key is not configured for live web search.',
      });
      return;
    }

    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (rawQuery.length < 2 || rawQuery.length > 400) {
      res.status(400).json({
        error: 'Enter a search query between 2 and 400 characters.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: rawQuery,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const sourcesByUrl = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (
                  ann.type === 'url_citation' &&
                  typeof ann.url === 'string' &&
                  /^https?:\/\//i.test(ann.url) &&
                  !sourcesByUrl.has(ann.url)
                ) {
                  sourcesByUrl.set(ann.url, {
                    url: ann.url,
                    title: typeof ann.title === 'string' ? ann.title : undefined,
                  });
                }
              }
            }
          }
        }
      }

      const text = interaction.output_text?.trim() ?? '';
      if (!text) {
        res.status(502).json({
          error: 'No grounded answer was returned for this query.',
        });
        return;
      }

      res.json({
        text,
        sources: Array.from(sourcesByUrl.values()),
        query: rawQuery,
      });
    } catch (apiErr) {
      const { status, message } = extractApiError(apiErr);
      res.status(status).json({ error: message });
    }
  });

  // Error handler for JSON parsing / unexpected middleware errors
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      if (req.method !== 'GET') {
        next();
        return;
      }
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Halcyon Stadium server listening on http://localhost:${PORT}`);
  });
}

void startServer();
