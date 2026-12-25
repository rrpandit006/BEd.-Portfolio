import fs from 'node:fs';
import dns from 'node:dns/promises';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import {
  DEFAULT_FALLBACK_DOMAIN,
  DEFAULT_PRIMARY_DOMAIN,
  SUPER_ADMIN_EMAIL,
  extractSubdomainSlug,
  normalizeCustomHostname,
} from './src/lib/platform-logic.ts';
import {
  buildApprovalMimeMessage,
  encodeBase64UrlUtf8,
  isValidEmailAddress,
  sanitizeEmailHeaderValue,
} from './src/lib/notification-service.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();

function getIncomingHostname(req: Request): string {
  const raw = String(req.headers['x-forwarded-host'] || req.headers.host || req.hostname || '');
  const first = raw.split(',')[0] || '';
  return first.trim().toLowerCase().split(':')[0] || 'localhost';
}

function isHostPlatformRoot(host: string): boolean {
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return true;
  if (host.endsWith('.run.app')) return true;
  if (host === DEFAULT_PRIMARY_DOMAIN || host === `www.${DEFAULT_PRIMARY_DOMAIN}`) return true;
  if (host === DEFAULT_FALLBACK_DOMAIN || host === `www.${DEFAULT_FALLBACK_DOMAIN}`) return true;
  return false;
}

async function queryDnsGoogleTxt(name: string): Promise<string[]> {
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=TXT`);
    if (!res.ok) return [];
    const data = (await res.json()) as { Answer?: Array<{ data?: string }> };
    return (data.Answer || []).map((a) => String(a.data || '').replace(/^"|"$/g, ''));
  } catch {
    return [];
  }
}

async function queryDnsGoogleCname(name: string): Promise<string[]> {
  try {
    const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=CNAME`);
    if (!res.ok) return [];
    const data = (await res.json()) as { Answer?: Array<{ data?: string }> };
    return (data.Answer || []).map((a) => String(a.data || '').replace(/\.$/, '').toLowerCase());
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'rrpandit-educator-saas' });
  });

  // Resolve incoming Host / X-Forwarded-Host header for multi-tenant subdomain & custom domain routing
  app.get('/api/platform/host-context', (req: Request, res: Response) => {
    const host = getIncomingHostname(req);
    const subdomainSlug = extractSubdomainSlug(host, DEFAULT_PRIMARY_DOMAIN, DEFAULT_FALLBACK_DOMAIN);
    const platformRoot = isHostPlatformRoot(host) && !subdomainSlug;

    res.json({
      hostname: host,
      isPlatformRoot: platformRoot,
      subdomainSlug,
      customDomainHost: !platformRoot && !subdomainSlug ? host : null,
      primaryBaseDomain: DEFAULT_PRIMARY_DOMAIN,
      fallbackBaseDomain: DEFAULT_FALLBACK_DOMAIN,
    });
  });

  // Real DNS TXT + CNAME ownership verifier (Zero Domain Hijacking)
  app.post('/api/dns/verify', async (req: Request, res: Response) => {
    const rawHost = String(req.body?.hostname || '');
    const expectedToken = String(req.body?.txtToken || '').trim();
    const hostname = normalizeCustomHostname(rawHost);

    if (!hostname) {
      res.status(400).json({ verified: false, error: 'Invalid domain name.' });
      return;
    }
    if (!expectedToken || expectedToken.length < 6) {
      res.status(400).json({ verified: false, error: 'Missing DNS verification token.' });
      return;
    }

    const verifySubHost = `_rrpandit-verify.${hostname}`;
    const txtValues: string[] = [];

    for (const lookupHost of [verifySubHost, hostname]) {
      try {
        const records = await dns.resolveTxt(lookupHost);
        for (const entry of records) {
          txtValues.push(entry.join(''));
        }
      } catch {
        // Fallback to DNS-over-HTTPS when container resolver cannot reach external authority
        const doh = await queryDnsGoogleTxt(lookupHost);
        txtValues.push(...doh);
      }
    }

    let cnameTargets: string[] = [];
    try {
      cnameTargets = (await dns.resolveCname(hostname)).map((c) => c.replace(/\.$/, '').toLowerCase());
    } catch {
      cnameTargets = await queryDnsGoogleCname(hostname);
    }

    const txtMatched = txtValues.some((val) => val.includes(expectedToken));
    if (!txtMatched) {
      res.json({
        verified: false,
        hostname,
        txtFound: txtValues,
        cnameFound: cnameTargets,
        error: `TXT record "${expectedToken}" not yet detected at ${verifySubHost} or ${hostname}. DNS updates can take 5–30 minutes to propagate.`,
      });
      return;
    }

    res.json({
      verified: true,
      hostname,
      txtFound: txtValues,
      cnameFound: cnameTargets,
    });
  });

  // Zero-Redirect inline viewer proxy for publicly readable portfolio Google Drive files
  app.get('/api/drive/view/:fileId', async (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!fileId) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const downloadUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
    try {
      const upstream = await fetch(downloadUrl, {
        redirect: 'follow',
        headers: {
          ...(req.headers.range ? { Range: String(req.headers.range) } : {}),
        },
      });
      if (!upstream.ok) {
        res.status(404).json({ error: 'Portfolio file is currently unavailable or awaiting permission.' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const contentLength = upstream.headers.get('content-length');
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'public, max-age=300');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const arrayBuffer = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'Unable to stream file right now.' });
    }
  });

  // Verify Super Admin's active Gmail OAuth access token & gmail.send scope
  app.get('/api/notifications/gmail-verify', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({
        connected: false,
        hasGmailSendScope: false,
        requiresReauth: true,
        error: 'Missing Google OAuth Bearer token.',
      });
      return;
    }

    try {
      const infoRes = await fetch(
        `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`,
      );
      if (!infoRes.ok) {
        res.status(401).json({
          connected: false,
          hasGmailSendScope: false,
          requiresReauth: true,
          error: 'Google OAuth session expired or invalid. Please re-authorize Gmail.',
        });
        return;
      }
      const info = (await infoRes.json()) as {
        email?: string;
        scope?: string;
        expires_in?: string;
      };
      const email = String(info.email || '').trim().toLowerCase();
      const scopes = String(info.scope || '').split(/\s+/);
      const hasGmailSendScope = scopes.includes('https://www.googleapis.com/auth/gmail.send');
      const isExpectedAdmin = email === SUPER_ADMIN_EMAIL;

      res.json({
        connected: Boolean(email && hasGmailSendScope && isExpectedAdmin),
        email,
        hasGmailSendScope,
        isExpectedAdmin,
        expiresInSec: Number(info.expires_in || 0),
        requiresReauth: !hasGmailSendScope || !isExpectedAdmin,
      });
    } catch {
      res.status(502).json({
        connected: false,
        hasGmailSendScope: false,
        requiresReauth: false,
        error: 'Could not reach Google token verification endpoint.',
      });
    }
  });

  // Send confirmation email via Super Admin's Gmail using client-held OAuth Bearer token
  app.post('/api/notifications/send-approval', async (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({
        sent: false,
        requiresReauth: true,
        error: 'Missing Super Admin Gmail OAuth Bearer token.',
      });
      return;
    }

    const toEmail = sanitizeEmailHeaderValue(String(req.body?.toEmail || '')).toLowerCase();
    const subject = sanitizeEmailHeaderValue(String(req.body?.subject || '')).slice(0, 240);
    const textBody = String(req.body?.textBody || '').trim();
    const htmlBody = req.body?.htmlBody ? String(req.body.htmlBody) : undefined;

    if (!isValidEmailAddress(toEmail)) {
      res.status(400).json({ sent: false, error: 'Valid applicant recipient email is required.' });
      return;
    }
    if (!subject || !textBody) {
      res.status(400).json({ sent: false, error: 'Email subject and message body are required.' });
      return;
    }

    const rawMime = buildApprovalMimeMessage({
      toEmail,
      fromEmail: SUPER_ADMIN_EMAIL,
      subject,
      textBody,
      htmlBody,
    });

    try {
      const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          raw: encodeBase64UrlUtf8(rawMime),
        }),
      });

      const gmailPayload = (await gmailRes.json().catch(() => ({}))) as {
        id?: string;
        threadId?: string;
        error?: { code?: number; message?: string; status?: string };
      };

      if (!gmailRes.ok) {
        const requiresReauth = gmailRes.status === 401 || gmailRes.status === 403;
        res.status(requiresReauth ? 401 : 502).json({
          sent: false,
          requiresReauth,
          error:
            gmailPayload.error?.message ||
            'Gmail API rejected sending the approval confirmation email.',
        });
        return;
      }

      res.json({
        sent: true,
        messageId: gmailPayload.id || '',
        threadId: gmailPayload.threadId || '',
        senderEmail: SUPER_ADMIN_EMAIL,
      });
    } catch {
      res.status(502).json({
        sent: false,
        requiresReauth: false,
        error: 'Network error while dispatching email via Gmail API.',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'manifest.webmanifest') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/assets/')) {
        res.status(404).send('Asset not found');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res.status(503).send('Production build missing. Run npm run build first.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(indexFile);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Educator Portfolio SaaS server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
