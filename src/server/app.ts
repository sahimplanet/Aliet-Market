import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { db, hashPassword, initDatabase, verifyPassword } from './db.ts';
import {
  STANDARD_SHIPPING_CENTS,
  ALLOWED_CURRENCIES,
  maskDisplayNameForViewer,
  maskEmailForViewer,
  slugifyShopName,
  validateProductInput,
  validateSafeImageUrl,
  validateShopInput,
} from '../lib/commerce.ts';
import {
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  getOAuthRedirectUri,
  renderOAuthCallbackHtml,
} from './oauthHelpers.ts';
import type {
  AuthProvider,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  Shop,
  ShopUserSummary,
  UserProfile,
  UserStatus,
} from '../types.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'aliet_mart_session';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CART_LINES = 50;
const MAX_LINE_QUANTITY = 99;

interface SessionPayload {
  uid: string;
  exp: number;
}

// Simple in-memory sliding-window rate limiter per IP + bucket
const rateBuckets = new Map<string, number[]>();

function isRateLimited(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = rateBuckets.get(bucketKey) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    rateBuckets.set(bucketKey, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(bucketKey, recent);
  if (rateBuckets.size > 5000) {
    for (const [key, list] of rateBuckets.entries()) {
      const pruned = list.filter((ts) => ts > cutoff);
      if (pruned.length === 0) {
        rateBuckets.delete(key);
      } else {
        rateBuckets.set(key, pruned);
      }
    }
  }
  return false;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function signToken(userId: string): string {
  const payload: SessionPayload = {
    uid: userId,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      // Ignore malformed percent-encoding instead of crashing with URIError
    }
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    // Omit Partitioned so top-level OAuth popup callbacks and embedded iframe share the session cookie jar.
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function setOAuthStateCookie(
  req: Request,
  res: Response,
  nonce: string,
  callbackPath = '/auth/callback',
): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    `Path=${callbackPath}`,
    'HttpOnly',
    'Max-Age=600',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearOAuthStateCookie(
  req: Request,
  res: Response,
  callbackPath = '/auth/callback',
): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${STATE_COOKIE_NAME}=`,
    `Path=${callbackPath}`,
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

interface DbUserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  avatar_emoji: string;
  provider: string;
  status: string;
  created_at: string;
}

function mapUser(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarEmoji: row.avatar_emoji || '🛍️',
    provider: (row.provider as AuthProvider) || 'email',
    status: (row.status as UserStatus) || 'active',
    createdAt: row.created_at,
  };
}

interface DbShopRow {
  id: string;
  owner_id: string;
  owner_name: string;
  owner_avatar_emoji: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  avatar_emoji: string;
  currency: string;
  is_public: number;
  allow_guest_checkout: number;
  free_shipping_threshold_cents: number;
  suspend_new_signups: number;
  meta_ads_enabled: number;
  meta_ads_manager_id: string;
  meta_auto_track: number;
  product_count: number;
  created_at: string;
}

function mapShop(row: DbShopRow): Shop {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    ownerAvatarEmoji: row.owner_avatar_emoji || '🛍️',
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    avatarEmoji: row.avatar_emoji || '🏪',
    currency: row.currency || 'USD',
    isPublic: row.is_public === 1,
    allowGuestCheckout: row.allow_guest_checkout === 1,
    freeShippingThresholdCents: row.free_shipping_threshold_cents,
    suspendNewSignups: row.suspend_new_signups === 1,
    metaAdsEnabled: row.meta_ads_enabled === 1,
    metaAdsManagerId: row.meta_ads_manager_id || '',
    metaAutoTrack: row.meta_auto_track === 1,
    productCount: row.product_count ?? 0,
    createdAt: row.created_at,
  };
}

interface DbProductRow {
  id: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  shop_avatar_emoji: string;
  shop_currency: string;
  title: string;
  description: string;
  category: string;
  price_cents: number;
  stock: number;
  sku: string;
  emoji_icon: string;
  image_data: string;
  is_active: number;
  created_at: string;
}

function mapProduct(row: DbProductRow): Product {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    shopSlug: row.shop_slug,
    shopAvatarEmoji: row.shop_avatar_emoji || '🏪',
    shopCurrency: row.shop_currency || 'USD',
    title: row.title,
    description: row.description,
    category: row.category,
    priceCents: row.price_cents,
    stock: row.stock,
    sku: row.sku,
    emojiIcon: row.emoji_icon || '📦',
    imageData: row.image_data || '',
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

interface AuthenticatedRequest extends Request {
  authUser?: UserProfile | null;
  authViaCookie?: boolean;
}

function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

function attachAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  let token = '';
  let viaCookie = false;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[COOKIE_NAME]) {
      token = cookies[COOKIE_NAME];
      viaCookie = true;
    }
  }

  req.authViaCookie = viaCookie;
  req.authUser = null;

  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const userRow = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(payload.uid) as DbUserRow | undefined;
      if (userRow) {
        req.authUser = mapUser(userRow);
      }
    }
  }
  next();
}

function verifyMutationCsrf(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (!req.authViaCookie) {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();

  // If Origin is explicitly sent, it MUST match the request host — custom headers never bypass a mismatch.
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      if (host && parsedOrigin.host === host) {
        next();
        return;
      }
      res.status(403).json({ error: 'Cross-origin request validation failed.' });
      return;
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }

  res.status(403).json({ error: 'Cross-origin request validation failed.' });
}

function requireActiveUser(req: AuthenticatedRequest, res: Response): UserProfile | null {
  if (!req.authUser) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return null;
  }
  if (req.authUser.status === 'suspended') {
    res.status(403).json({ error: 'Your account is suspended and cannot perform actions.' });
    return null;
  }
  return req.authUser;
}

function getShopById(shopId: string): Shop | null {
  const row = db
    .prepare(
      `SELECT s.*, u.display_name AS owner_name, u.avatar_emoji AS owner_avatar_emoji,
              (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id) AS product_count
       FROM shops s
       JOIN users u ON u.id = s.owner_id
       WHERE s.id = ?`,
    )
    .get(shopId) as DbShopRow | undefined;
  return row ? mapShop(row) : null;
}

function getOrdersForShop(shopId: string, canViewFull: boolean): Order[] {
  const orderRows = db
    .prepare(
      `SELECT o.*, s.name AS shop_name
       FROM orders o
       JOIN shops s ON s.id = o.shop_id
       WHERE o.shop_id = ?
       ORDER BY o.created_at DESC`,
    )
    .all(shopId) as Array<{
      id: string;
      order_number: string;
      shop_id: string;
      shop_name: string;
      buyer_user_id: string | null;
      buyer_name: string;
      buyer_email: string;
      shipping_address: string;
      subtotal_cents: number;
      shipping_cents: number;
      total_cents: number;
      status: string;
      created_at: string;
    }>;

  const getItemsStmt = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`);

  return orderRows.map((o) => {
    const itemRows = getItemsStmt.all(o.id) as Array<{
      id: string;
      order_id: string;
      product_id: string | null;
      product_title: string;
      unit_price_cents: number;
      quantity: number;
    }>;
    const items: OrderItem[] = itemRows.map((item) => ({
      id: item.id,
      orderId: item.order_id,
      productId: item.product_id || '',
      productTitle: item.product_title,
      unitPriceCents: item.unit_price_cents,
      quantity: item.quantity,
    }));
    return {
      id: o.id,
      orderNumber: o.order_number,
      shopId: o.shop_id,
      shopName: o.shop_name,
      buyerUserId: canViewFull ? o.buyer_user_id : null,
      buyerName: maskDisplayNameForViewer(o.buyer_name, canViewFull),
      buyerEmail: maskEmailForViewer(o.buyer_email, canViewFull),
      shippingAddress: canViewFull ? o.shipping_address : 'Protected (Store owner only)',
      subtotalCents: o.subtotal_cents,
      shippingCents: o.shipping_cents,
      totalCents: o.total_cents,
      status: (o.status as OrderStatus) || 'Confirmed',
      items,
      createdAt: o.created_at,
    };
  });
}

function isValidEmailFormat(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createApiApp(): express.Express {
  initDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);

  // Use a strict 256kb limit globally; only allow larger body on product upload route.
  const defaultJson = express.json({ limit: '256kb' });
  const uploadJson = express.json({ limit: '3mb' });
  app.use((req, res, next) => {
    if (req.method === 'POST' && /^\/api\/shops\/[^/]+\/products$/.test(req.path)) {
      uploadJson(req, res, next);
      return;
    }
    defaultJson(req, res, next);
  });

  app.use(attachAuth);
  app.use(verifyMutationCsrf);

  const supabaseUrl = process.env['VITE_SUPABASE_URL'] || '';
  const supabaseAnonKey = process.env['VITE_SUPABASE_ANON_KEY'] || '';
  const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

  const metaAppId = process.env['META_APP_ID'] || '';
  const metaAppSecret = process.env['META_APP_SECRET'] || '';
  const metaConfigured = Boolean(metaAppId && metaAppSecret);

  const githubClientId = process.env['GITHUB_CLIENT_ID'] || '';
  const githubClientSecret = process.env['GITHUB_CLIENT_SECRET'] || '';
  const githubConfigured = Boolean(githubClientId && githubClientSecret);

  // --- Auth Routes ---
  app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
    res.json({
      user: req.authUser ?? null,
      supabaseConfigured,
      metaConfigured,
      githubConfigured,
    });
  });

  app.get('/api/auth/meta/url', (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(`meta-url:${ip}`, 30, 60_000)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }

    if (!metaConfigured) {
      res.json({
        enabled: false,
        message: 'Meta sign-in is currently unavailable. Please try another sign-in option.',
      });
      return;
    }

    const { state, nonce } = createOAuthState('meta');
    setOAuthStateCookie(req, res, nonce, '/auth/callback');

    const params = new URLSearchParams({
      client_id: metaAppId,
      redirect_uri: getOAuthRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: 'email,public_profile',
      state,
    });
    res.json({
      enabled: true,
      url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`,
    });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    const errorParam = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;

    const cookies = parseCookies(req.headers.cookie);
    const stateNonce = cookies[STATE_COOKIE_NAME];
    clearOAuthStateCookie(req, res, '/auth/callback');

    if (errorParam || !code || !consumeOAuthState(state, stateNonce, 'meta')) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            errorDesc || errorParam || 'Meta sign-in could not be verified. Please try again.',
          ),
        );
      return;
    }

    if (!metaConfigured) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Meta sign-in is currently unavailable.'));
      return;
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: metaAppId,
        client_secret: metaAppSecret,
        redirect_uri: getOAuthRedirectUri('/auth/callback'),
        code,
      });

      const tokenResp = await fetch(
        `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        },
      );

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: { message?: string };
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error?.message || 'Meta token exchange failed.');
      }

      const profileParams = new URLSearchParams({
        fields: 'id,name,email',
        access_token: tokenData.access_token,
      });
      const profileResp = await fetch(
        `https://graph.facebook.com/v21.0/me?${profileParams.toString()}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        },
      );

      const profileData = (await profileResp.json()) as {
        id?: string;
        name?: string;
        email?: string;
        error?: { message?: string };
      };
      if (!profileResp.ok || !profileData.id) {
        throw new Error(profileData.error?.message || 'Could not load Meta profile.');
      }

      const email = typeof profileData.email === 'string' ? profileData.email.trim().toLowerCase() : '';
      if (!isValidEmailFormat(email)) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'Meta did not provide an email address. Please allow email permission when signing in.',
            ),
          );
        return;
      }

      let row = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(email) as DbUserRow | undefined;

      if (!row) {
        const id = `user_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        const displayName = (profileData.name || email.split('@')[0]).trim().slice(0, 80);
        db.prepare(
          `INSERT INTO users (id, email, password_hash, display_name, avatar_emoji, provider, status, created_at)
           VALUES (?, ?, ?, ?, '🛍️', 'meta', 'active', ?)`,
        ).run(id, email, hashPassword(crypto.randomBytes(24).toString('hex')), displayName, now);
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
      }

      if (row.status === 'suspended') {
        res
          .status(403)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'This account has been suspended.'));
        return;
      }

      const token = signToken(row.id);
      setSessionCookie(req, res, token);
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Meta sign-in failed. Please try again.'));
    }
  });

  app.get('/api/auth/github/url', (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(`github-url:${ip}`, 30, 60_000)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }

    if (!githubConfigured) {
      res.json({
        enabled: false,
        message: 'GitHub sign-in is currently unavailable. Please try another sign-in option.',
      });
      return;
    }

    const { state, nonce } = createOAuthState('github');
    setOAuthStateCookie(req, res, nonce, '/auth/github/callback');

    const params = new URLSearchParams({
      client_id: githubClientId,
      redirect_uri: getOAuthRedirectUri('/auth/github/callback'),
      scope: 'read:user user:email',
      state,
    });
    res.json({
      enabled: true,
      url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    });
  });

  app.get(['/auth/github/callback', '/auth/github/callback/'], async (req: Request, res: Response) => {
    const errorParam = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;

    const cookies = parseCookies(req.headers.cookie);
    const stateNonce = cookies[STATE_COOKIE_NAME];
    clearOAuthStateCookie(req, res, '/auth/github/callback');

    if (errorParam || !code || !consumeOAuthState(state, stateNonce, 'github')) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            errorDesc || errorParam || 'GitHub sign-in could not be verified. Please try again.',
          ),
        );
      return;
    }

    if (!githubConfigured) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'GitHub sign-in is currently unavailable.'));
      return;
    }

    try {
      const tokenBody = new URLSearchParams({
        client_id: githubClientId,
        client_secret: githubClientSecret,
        code,
        redirect_uri: getOAuthRedirectUri('/auth/github/callback'),
      });

      const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(10_000),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'GitHub token exchange failed.');
      }

      const ghHeaders = {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Aliet-Mart',
      };

      const [profileResp, emailsResp] = await Promise.all([
        fetch('https://api.github.com/user', {
          method: 'GET',
          headers: ghHeaders,
          signal: AbortSignal.timeout(10_000),
        }),
        fetch('https://api.github.com/user/emails', {
          method: 'GET',
          headers: ghHeaders,
          signal: AbortSignal.timeout(10_000),
        }),
      ]);

      const profileData = (await profileResp.json()) as {
        id?: number;
        login?: string;
        name?: string | null;
      };
      if (!profileResp.ok || !profileData.id) {
        throw new Error('Could not load GitHub profile.');
      }

      const emailsRaw = emailsResp.ok ? await emailsResp.json() : [];
      const emailsList = Array.isArray(emailsRaw)
        ? (emailsRaw as Array<{ email?: string; primary?: boolean; verified?: boolean }>)
        : [];
      const primaryVerified = emailsList.find((e) => e.primary && e.verified && typeof e.email === 'string');
      const anyVerified = emailsList.find((e) => e.verified && typeof e.email === 'string');
      const chosenEmail = (primaryVerified?.email || anyVerified?.email || '').trim().toLowerCase();

      if (!isValidEmailFormat(chosenEmail)) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'GitHub did not provide a verified email address. Please verify an email in your GitHub account and try again.',
            ),
          );
        return;
      }

      let row = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(chosenEmail) as DbUserRow | undefined;

      if (!row) {
        const id = `user_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        const displayName = (profileData.name || profileData.login || chosenEmail.split('@')[0])
          .trim()
          .slice(0, 80);
        db.prepare(
          `INSERT INTO users (id, email, password_hash, display_name, avatar_emoji, provider, status, created_at)
           VALUES (?, ?, ?, ?, '🧑‍💻', 'github', 'active', ?)`,
        ).run(id, chosenEmail, hashPassword(crypto.randomBytes(24).toString('hex')), displayName, now);
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
      }

      if (row.status === 'suspended') {
        res
          .status(403)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'This account has been suspended.'));
        return;
      }

      const token = signToken(row.id);
      setSessionCookie(req, res, token);
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'GitHub sign-in failed. Please try again.'));
    }
  });

  app.post('/api/auth/login', (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(`login:${ip}`, 15, 60_000)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password || password.length > 200) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
      .get(email) as DbUserRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (row.status === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended.',
      });
      return;
    }

    const token = signToken(row.id);
    setSessionCookie(req, res, token);
    res.json({ user: mapUser(row), token });
  });

  app.post('/api/auth/register', (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(`register:${ip}`, 10, 60_000)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many registration attempts. Please try again shortly.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : '';
    const avatarEmoji =
      typeof req.body?.avatarEmoji === 'string' && req.body.avatarEmoji.trim()
        ? req.body.avatarEmoji.trim().slice(0, 8)
        : '🧑‍💼';

    if (!isValidEmailFormat(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 200) {
      res.status(400).json({ error: 'Password must be between 8 and 200 characters.' });
      return;
    }
    if (displayName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(email) as { id: string } | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `user_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, avatar_emoji, provider, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'email', 'active', ?)`,
    ).run(id, email, hashPassword(password), displayName, avatarEmoji, now);

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
    const token = signToken(id);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: mapUser(row), token });
  });

  app.post('/api/auth/provider', (_req: Request, res: Response) => {
    res.json({
      enabled: false,
      message:
        'This sign-in provider is currently unavailable. Please try another option or sign in with Email & Password.',
    });
  });

  let supabaseProvidersCache: {
    expiresAt: number;
    providers: { google: boolean; microsoft: boolean; meta: boolean; github: boolean };
  } | null = null;

  app.get('/api/auth/supabase-providers', async (_req: Request, res: Response) => {
    if (!supabaseConfigured) {
      res.json({
        configured: false,
        providers: { google: false, microsoft: false, meta: false, github: false },
      });
      return;
    }

    if (supabaseProvidersCache && supabaseProvidersCache.expiresAt > Date.now()) {
      res.json({
        configured: true,
        providers: supabaseProvidersCache.providers,
      });
      return;
    }

    try {
      const settingsUrl = `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/settings`;
      const resp = await fetch(settingsUrl, {
        method: 'GET',
        headers: { apikey: supabaseAnonKey },
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) {
        res.json({
          configured: true,
          providers: null,
        });
        return;
      }
      const settings = (await resp.json()) as {
        external?: Record<string, boolean>;
      };
      const ext = settings.external || {};
      const providers = {
        google: Boolean(ext['google']),
        microsoft: Boolean(ext['azure']),
        meta: Boolean(ext['facebook']),
        github: Boolean(ext['github']),
      };
      supabaseProvidersCache = {
        expiresAt: Date.now() + 60_000,
        providers,
      };
      res.json({ configured: true, providers });
    } catch {
      res.json({ configured: true, providers: null });
    }
  });

  app.post('/api/auth/supabase-exchange', async (req: AuthenticatedRequest, res: Response) => {
    if (!supabaseConfigured) {
      res.status(501).json({ error: 'Authentication service is currently unavailable.' });
      return;
    }
    const accessToken =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';

    if (!accessToken || accessToken.length > 4096) {
      res.status(400).json({ error: 'Missing Supabase access token.' });
      return;
    }

    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const { data, error } = await supabase.auth.getUser(accessToken);
      if (error || !data.user || !data.user.email) {
        res.status(401).json({ error: 'Could not verify your sign-in session. Please try again.' });
        return;
      }

      // Prevent linking unverified emails to existing accounts
      if (!data.user.email_confirmed_at) {
        res.status(403).json({ error: 'Please verify your email address before signing in.' });
        return;
      }

      const rawProvider =
        typeof data.user.app_metadata?.provider === 'string'
          ? data.user.app_metadata.provider
          : '';
      const verifiedProvider: AuthProvider =
        rawProvider === 'google'
          ? 'google'
          : rawProvider === 'azure'
            ? 'microsoft'
            : rawProvider === 'facebook'
              ? 'meta'
              : rawProvider === 'github'
                ? 'github'
                : 'email';

      const email = data.user.email.toLowerCase();
      let row = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(email) as DbUserRow | undefined;

      if (!row) {
        const id = `user_${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        const displayName = (
          (data.user.user_metadata?.full_name as string | undefined) ||
          (data.user.user_metadata?.name as string | undefined) ||
          email.split('@')[0]
        )
          .trim()
          .slice(0, 80);
        const avatarEmoji =
          verifiedProvider === 'github'
            ? '🧑‍💻'
            : verifiedProvider === 'google'
              ? '🛍️'
              : verifiedProvider === 'microsoft'
                ? '🧑‍💼'
                : '🛍️';
        db.prepare(
          `INSERT INTO users (id, email, password_hash, display_name, avatar_emoji, provider, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
        ).run(
          id,
          email,
          hashPassword(crypto.randomBytes(24).toString('hex')),
          displayName,
          avatarEmoji,
          verifiedProvider,
          now,
        );
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
      }

      if (row.status === 'suspended') {
        res.status(403).json({ error: 'This account has been suspended.' });
        return;
      }

      const token = signToken(row.id);
      setSessionCookie(req, res, token);
      res.json({ user: mapUser(row), token });
    } catch {
      res.status(500).json({ error: 'Sign-in verification failed. Please try again.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- Storefront Routes ---
  app.get('/api/storefront', (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser?.id ?? null;

    const shopRows = db
      .prepare(
        `SELECT s.*, u.display_name AS owner_name, u.avatar_emoji AS owner_avatar_emoji,
                (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id AND p.is_active = 1) AS product_count
         FROM shops s
         JOIN users u ON u.id = s.owner_id
         WHERE s.is_public = 1 OR s.owner_id = ?
         ORDER BY s.created_at DESC`,
      )
      .all(userId ?? '') as DbShopRow[];

    const productRows = db
      .prepare(
        `SELECT p.*, s.name AS shop_name, s.slug AS shop_slug,
                s.avatar_emoji AS shop_avatar_emoji, s.currency AS shop_currency
         FROM products p
         JOIN shops s ON s.id = p.shop_id
         WHERE (s.is_public = 1 OR s.owner_id = ?) AND p.is_active = 1
         ORDER BY p.created_at DESC`,
      )
      .all(userId ?? '') as DbProductRow[];

    res.json({
      shops: shopRows.map(mapShop),
      products: productRows.map(mapProduct),
    });
  });

  app.get('/api/orders/mine', (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.json({ orders: [] });
      return;
    }
    // Strictly match buyer_user_id so accounts cannot view unrelated historical guest orders by email.
    const orderRows = db
      .prepare(
        `SELECT o.*, s.name AS shop_name
         FROM orders o
         JOIN shops s ON s.id = o.shop_id
         WHERE o.buyer_user_id = ?
         ORDER BY o.created_at DESC`,
      )
      .all(req.authUser.id) as Array<{
        id: string;
        order_number: string;
        shop_id: string;
        shop_name: string;
        buyer_user_id: string | null;
        buyer_name: string;
        buyer_email: string;
        shipping_address: string;
        subtotal_cents: number;
        shipping_cents: number;
        total_cents: number;
        status: string;
        created_at: string;
      }>;

    const getItemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const orders: Order[] = orderRows.map((o) => {
      const items = (
        getItemsStmt.all(o.id) as Array<{
          id: string;
          order_id: string;
          product_id: string | null;
          product_title: string;
          unit_price_cents: number;
          quantity: number;
        }>
      ).map((item) => ({
        id: item.id,
        orderId: item.order_id,
        productId: item.product_id || '',
        productTitle: item.product_title,
        unitPriceCents: item.unit_price_cents,
        quantity: item.quantity,
      }));
      return {
        id: o.id,
        orderNumber: o.order_number,
        shopId: o.shop_id,
        shopName: o.shop_name,
        buyerUserId: o.buyer_user_id,
        buyerName: o.buyer_name,
        buyerEmail: o.buyer_email,
        shippingAddress: o.shipping_address,
        subtotalCents: o.subtotal_cents,
        shippingCents: o.shipping_cents,
        totalCents: o.total_cents,
        status: (o.status as OrderStatus) || 'Confirmed',
        items,
        createdAt: o.created_at,
      };
    });

    res.json({ orders });
  });

  app.post('/api/orders', (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(`orders:${ip}`, 20, 60_000)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many order submissions. Please try again in a minute.' });
      return;
    }

    if (req.authUser && req.authUser.status === 'suspended') {
      res.status(403).json({ error: 'Suspended accounts cannot place orders.' });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const buyerName =
      typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim().slice(0, 120) : '';
    const buyerEmail =
      typeof req.body?.buyerEmail === 'string'
        ? req.body.buyerEmail.trim().toLowerCase().slice(0, 254)
        : '';
    const shippingAddress =
      typeof req.body?.shippingAddress === 'string'
        ? req.body.shippingAddress.trim().slice(0, 300)
        : '';

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }
    if (rawItems.length > MAX_CART_LINES) {
      res.status(400).json({ error: `Cart cannot exceed ${MAX_CART_LINES} unique items.` });
      return;
    }
    if (buyerName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!isValidEmailFormat(buyerEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (shippingAddress.length < 5) {
      res.status(400).json({ error: 'Please enter a shipping address.' });
      return;
    }

    // Aggregate duplicate productId entries before checking stock
    const qtyByProductId = new Map<string, number>();
    for (const entry of rawItems) {
      const productId = typeof entry?.productId === 'string' ? entry.productId.trim() : '';
      const quantity = Number(entry?.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
        res.status(400).json({ error: `Invalid item quantity (must be 1–${MAX_LINE_QUANTITY}).` });
        return;
      }
      const nextTotal = (qtyByProductId.get(productId) ?? 0) + quantity;
      if (nextTotal > MAX_LINE_QUANTITY) {
        res.status(400).json({ error: `Maximum ${MAX_LINE_QUANTITY} units per item.` });
        return;
      }
      qtyByProductId.set(productId, nextTotal);
    }

    try {
      const createdOrders = db.transaction(() => {
        const grouped = new Map<
          string,
          Array<{ product: DbProductRow; quantity: number; thresholdCents: number }>
        >();

        for (const [productId, quantity] of qtyByProductId.entries()) {
          const prod = db
            .prepare(
              `SELECT p.*, s.name AS shop_name, s.slug AS shop_slug, s.avatar_emoji AS shop_avatar_emoji,
                      s.currency AS shop_currency, s.free_shipping_threshold_cents, s.allow_guest_checkout,
                      s.suspend_new_signups, s.owner_id
               FROM products p
               JOIN shops s ON s.id = p.shop_id
               WHERE p.id = ?`,
            )
            .get(productId) as
            | (DbProductRow & {
                free_shipping_threshold_cents: number;
                allow_guest_checkout: number;
                suspend_new_signups: number;
                owner_id: string;
              })
            | undefined;

          if (!prod || prod.is_active !== 1) {
            throw new Error('One of the items in your cart is no longer available.');
          }
          if (prod.stock < quantity) {
            throw new Error(`Insufficient stock for "${prod.title}" (${prod.stock} left).`);
          }
          if (!req.authUser && prod.allow_guest_checkout !== 1) {
            throw new Error(
              `Shop "${prod.shop_name}" requires signing in before checkout.`,
            );
          }

          // Enforce per-shop suspension check for signed-in buyers
          if (req.authUser) {
            const suspendedRow = db
              .prepare(
                'SELECT 1 FROM shop_suspensions WHERE shop_id = ? AND user_id = ?',
              )
              .get(prod.shop_id, req.authUser.id);
            if (suspendedRow) {
              throw new Error(`Your account is suspended from ordering from "${prod.shop_name}".`);
            }
          }

          // Enforce shop-scoped pause for new buyers
          if (prod.suspend_new_signups === 1) {
            const isOwner = req.authUser && req.authUser.id === prod.owner_id;
            const hasOrderedBefore =
              req.authUser &&
              db
                .prepare('SELECT 1 FROM orders WHERE shop_id = ? AND buyer_user_id = ? LIMIT 1')
                .get(prod.shop_id, req.authUser.id);
            if (!isOwner && !hasOrderedBefore) {
              throw new Error(
                `Shop "${prod.shop_name}" is currently pausing orders from new customers.`,
              );
            }
          }

          const list = grouped.get(prod.shop_id) ?? [];
          list.push({
            product: prod,
            quantity,
            thresholdCents: prod.free_shipping_threshold_cents,
          });
          grouped.set(prod.shop_id, list);
        }

        const results: Order[] = [];
        const insertOrder = db.prepare(
          `INSERT INTO orders
            (id, order_number, shop_id, buyer_user_id, buyer_name, buyer_email, shipping_address,
             subtotal_cents, shipping_cents, total_cents, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?)`,
        );
        const insertItem = db.prepare(
          `INSERT INTO order_items (id, order_id, product_id, product_title, unit_price_cents, quantity)
           VALUES (?, ?, ?, ?, ?, ?)`,
        );
        const decStock = db.prepare(
          `UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?`,
        );

        for (const [shopId, lines] of grouped.entries()) {
          const orderId = `ord_${crypto.randomUUID()}`;
          const orderNumber = `ORD-${crypto.randomInt(100000, 999999)}`;
          const now = new Date().toISOString();
          const subtotalCents = lines.reduce(
            (sum, line) => sum + line.product.price_cents * line.quantity,
            0,
          );
          const threshold = lines[0]?.thresholdCents ?? 10000;
          const shippingCents = subtotalCents >= threshold ? 0 : STANDARD_SHIPPING_CENTS;
          const totalCents = subtotalCents + shippingCents;

          insertOrder.run(
            orderId,
            orderNumber,
            shopId,
            req.authUser?.id ?? null,
            buyerName,
            buyerEmail,
            shippingAddress,
            subtotalCents,
            shippingCents,
            totalCents,
            now,
          );

          const orderItems: OrderItem[] = [];
          for (const line of lines) {
            const updateRes = decStock.run(line.quantity, line.product.id, line.quantity);
            if (updateRes.changes === 0) {
              throw new Error(`Stock changed for "${line.product.title}". Please retry.`);
            }
            const itemId = `oi_${crypto.randomUUID()}`;
            insertItem.run(
              itemId,
              orderId,
              line.product.id,
              line.product.title,
              line.product.price_cents,
              line.quantity,
            );
            orderItems.push({
              id: itemId,
              orderId,
              productId: line.product.id,
              productTitle: line.product.title,
              unitPriceCents: line.product.price_cents,
              quantity: line.quantity,
            });
          }

          results.push({
            id: orderId,
            orderNumber,
            shopId,
            shopName: lines[0].product.shop_name,
            buyerUserId: req.authUser?.id ?? null,
            buyerName,
            buyerEmail,
            shippingAddress,
            subtotalCents,
            shippingCents,
            totalCents,
            status: 'Confirmed',
            items: orderItems,
            createdAt: now,
          });
        }

        return results;
      })();

      res.status(201).json({ orders: createdOrders });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed.';
      res.status(400).json({ error: msg });
    }
  });

  // --- Shop & Studio Routes ---
  app.post('/api/shops', (req: AuthenticatedRequest, res: Response) => {
    const user = requireActiveUser(req, res);
    if (!user) return;

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 50) : '';
    const avatarEmoji =
      typeof req.body?.avatarEmoji === 'string' && req.body.avatarEmoji.trim()
        ? req.body.avatarEmoji.trim().slice(0, 8)
        : '🏪';
    const rawCurrency =
      typeof req.body?.currency === 'string'
        ? req.body.currency.trim().toUpperCase()
        : 'USD';
    const currency = ALLOWED_CURRENCIES.includes(rawCurrency) ? rawCurrency : 'USD';

    const validationError = validateShopInput({ name, description, category, avatarEmoji });
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    const baseSlug = slugifyShopName(name);
    let slug = baseSlug;
    let suffix = 1;
    while (db.prepare('SELECT id FROM shops WHERE slug = ?').get(slug)) {
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const id = `shop_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO shops (id, owner_id, name, slug, description, category, avatar_emoji, currency, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, user.id, name, slug, description, category, avatarEmoji, currency, now);

    const shop = getShopById(id);
    res.status(201).json({ shop });
  });

  app.get('/api/shops/:shopId/workspace', (req: AuthenticatedRequest, res: Response) => {
    const shopId = String(req.params.shopId);
    const shop = getShopById(shopId);
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }

    const canEdit = Boolean(
      req.authUser &&
        req.authUser.status === 'active' &&
        req.authUser.id === shop.ownerId,
    );

    if (!shop.isPublic && !canEdit) {
      res.status(403).json({ error: 'This shop is currently private.' });
      return;
    }

    const productRows = db
      .prepare(
        `SELECT p.*, s.name AS shop_name, s.slug AS shop_slug,
                s.avatar_emoji AS shop_avatar_emoji, s.currency AS shop_currency
         FROM products p
         JOIN shops s ON s.id = p.shop_id
         WHERE p.shop_id = ?
         ORDER BY p.created_at DESC`,
      )
      .all(shopId) as DbProductRow[];

    const sales = getOrdersForShop(shopId, canEdit);

    // Scoped Users list: ONLY include the shop owner + buyers who ordered from THIS shop or are suspended by THIS shop.
    // Prevents cross-tenant PII leakage of unrelated accounts.
    const fullOrders = getOrdersForShop(shopId, true);
    const orderStatsByUserId = new Map<string, { count: number; spent: number }>();
    for (const ord of fullOrders) {
      if (ord.buyerUserId) {
        const prev = orderStatsByUserId.get(ord.buyerUserId) ?? { count: 0, spent: 0 };
        orderStatsByUserId.set(ord.buyerUserId, {
          count: prev.count + 1,
          spent: prev.spent + (ord.status === 'Cancelled' ? 0 : ord.totalCents),
        });
      }
    }

    const suspendedUserRows = db
      .prepare('SELECT user_id FROM shop_suspensions WHERE shop_id = ?')
      .all(shopId) as Array<{ user_id: string }>;
    const suspendedSet = new Set(suspendedUserRows.map((r) => r.user_id));

    const memberIds = new Set<string>([shop.ownerId, ...orderStatsByUserId.keys(), ...suspendedSet]);
    const idList = Array.from(memberIds);
    const placeholders = idList.map(() => '?').join(',');
    const scopedUserRows = db
      .prepare(`SELECT * FROM users WHERE id IN (${placeholders}) ORDER BY created_at DESC`)
      .all(...idList) as DbUserRow[];

    const users: ShopUserSummary[] = scopedUserRows.map((u) => {
      const stats = orderStatsByUserId.get(u.id) ?? { count: 0, spent: 0 };
      const role: ShopUserSummary['role'] =
        u.id === shop.ownerId ? 'Owner' : stats.count > 0 ? 'Customer' : 'Member';
      const isSuspendedInShop = suspendedSet.has(u.id) || u.status === 'suspended';
      return {
        id: u.id,
        email: maskEmailForViewer(u.email, canEdit),
        displayName:
          u.id === shop.ownerId
            ? u.display_name
            : maskDisplayNameForViewer(u.display_name, canEdit),
        avatarEmoji: u.avatar_emoji || '🧑‍💼',
        provider: (u.provider as AuthProvider) || 'email',
        status: isSuspendedInShop ? 'suspended' : 'active',
        role,
        ordersCount: stats.count,
        totalSpentCents: stats.spent,
        createdAt: u.created_at,
      };
    });

    res.json({
      shop,
      products: productRows.map(mapProduct),
      sales,
      users,
      canEdit,
    });
  });

  app.post('/api/shops/:shopId/products', (req: AuthenticatedRequest, res: Response) => {
    const user = requireActiveUser(req, res);
    if (!user) return;

    const shopId = String(req.params.shopId);
    const shop = getShopById(shopId);
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    if (shop.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the store owner can add items.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1200) : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : '';
    const priceDollars = req.body?.priceDollars;
    const stock = Number(req.body?.stock);
    const emojiIcon =
      typeof req.body?.emojiIcon === 'string' && req.body.emojiIcon.trim()
        ? req.body.emojiIcon.trim().slice(0, 8)
        : '📦';
    const imageData =
      typeof req.body?.imageData === 'string' ? req.body.imageData.trim() : '';

    const validationError = validateProductInput({
      title,
      priceDollars,
      stock,
      category,
      description,
    });
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }
    if (imageData.length > 2_800_000 || !validateSafeImageUrl(imageData)) {
      res.status(400).json({ error: 'Please provide a valid HTTPS image URL or image upload under 2 MB.' });
      return;
    }

    const priceCents = Math.round(Number(priceDollars) * 100);
    if (priceCents > 100_000_000) {
      res.status(400).json({ error: 'Price exceeds the allowed maximum.' });
      return;
    }
    const id = `prod_${crypto.randomUUID()}`;
    const sku = `${shop.slug.slice(0, 3).toUpperCase()}-${crypto.randomInt(1000, 9999)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO products
        (id, shop_id, title, description, category, price_cents, stock, sku, emoji_icon, image_data, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).run(id, shopId, title, description, category, priceCents, stock, sku, emojiIcon, imageData, now);

    const row = db
      .prepare(
        `SELECT p.*, s.name AS shop_name, s.slug AS shop_slug,
                s.avatar_emoji AS shop_avatar_emoji, s.currency AS shop_currency
         FROM products p
         JOIN shops s ON s.id = p.shop_id
         WHERE p.id = ?`,
      )
      .get(id) as DbProductRow;

    res.status(201).json({ product: mapProduct(row) });
  });

  app.patch('/api/products/:productId', (req: AuthenticatedRequest, res: Response) => {
    const user = requireActiveUser(req, res);
    if (!user) return;

    const productId = String(req.params.productId);
    const existing = db
      .prepare(
        `SELECT p.*, s.owner_id FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.id = ?`,
      )
      .get(productId) as (DbProductRow & { owner_id: string }) | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (existing.owner_id !== user.id) {
      res.status(403).json({ error: 'Only the store owner can edit items.' });
      return;
    }

    const nextStock =
      typeof req.body?.stock === 'number' &&
      Number.isInteger(req.body.stock) &&
      req.body.stock >= 0 &&
      req.body.stock <= 1_000_000
        ? req.body.stock
        : existing.stock;
    const nextActive =
      typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
    const nextPriceCents =
      typeof req.body?.priceDollars === 'number' &&
      Number.isFinite(req.body.priceDollars) &&
      req.body.priceDollars > 0 &&
      req.body.priceDollars <= 1_000_000
        ? Math.round(req.body.priceDollars * 100)
        : existing.price_cents;
    const nextTitle =
      typeof req.body?.title === 'string' && req.body.title.trim().length >= 2
        ? req.body.title.trim().slice(0, 140)
        : existing.title;

    db.prepare(
      `UPDATE products SET title = ?, price_cents = ?, stock = ?, is_active = ? WHERE id = ?`,
    ).run(nextTitle, nextPriceCents, nextStock, nextActive, productId);

    const updated = db
      .prepare(
        `SELECT p.*, s.name AS shop_name, s.slug AS shop_slug,
                s.avatar_emoji AS shop_avatar_emoji, s.currency AS shop_currency
         FROM products p
         JOIN shops s ON s.id = p.shop_id
         WHERE p.id = ?`,
      )
      .get(productId) as DbProductRow;

    res.json({ product: mapProduct(updated) });
  });

  app.delete('/api/products/:productId', (req: AuthenticatedRequest, res: Response) => {
    const user = requireActiveUser(req, res);
    if (!user) return;

    const productId = String(req.params.productId);
    const existing = db
      .prepare(
        `SELECT p.id, s.owner_id FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.id = ?`,
      )
      .get(productId) as { id: string; owner_id: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (existing.owner_id !== user.id) {
      res.status(403).json({ error: 'Only the store owner can delete items.' });
      return;
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    res.json({ ok: true });
  });

  app.patch('/api/shops/:shopId/settings', (req: AuthenticatedRequest, res: Response) => {
    const user = requireActiveUser(req, res);
    if (!user) return;

    const shopId = String(req.params.shopId);
    const shop = getShopById(shopId);
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    if (shop.ownerId !== user.id) {
      res.status(403).json({ error: 'Only the store owner can change settings.' });
      return;
    }

    const name =
      typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
        ? req.body.name.trim().slice(0, 60)
        : shop.name;
    const description =
      typeof req.body?.description === 'string' && req.body.description.trim().length >= 6
        ? req.body.description.trim().slice(0, 500)
        : shop.description;
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim().length >= 2
        ? req.body.category.trim().slice(0, 50)
        : shop.category;
    const avatarEmoji =
      typeof req.body?.avatarEmoji === 'string' && req.body.avatarEmoji.trim()
        ? req.body.avatarEmoji.trim().slice(0, 8)
        : shop.avatarEmoji;
    const isPublic =
      typeof req.body?.isPublic === 'boolean' ? (req.body.isPublic ? 1 : 0) : shop.isPublic ? 1 : 0;
    const allowGuestCheckout =
      typeof req.body?.allowGuestCheckout === 'boolean'
        ? req.body.allowGuestCheckout
          ? 1
          : 0
        : shop.allowGuestCheckout
          ? 1
          : 0;
    const freeShippingThresholdCents =
      typeof req.body?.freeShippingThresholdDollars === 'number' &&
      Number.isFinite(req.body.freeShippingThresholdDollars) &&
      req.body.freeShippingThresholdDollars >= 0 &&
      req.body.freeShippingThresholdDollars <= 100_000
        ? Math.round(req.body.freeShippingThresholdDollars * 100)
        : shop.freeShippingThresholdCents;
    const suspendNewSignups =
      typeof req.body?.suspendNewSignups === 'boolean'
        ? req.body.suspendNewSignups
          ? 1
          : 0
        : shop.suspendNewSignups
          ? 1
          : 0;

    // Meta Ads fields remain preview-only preferences; ad delivery & tracking are disabled.
    const metaAdsEnabled = 0;
    const metaAutoTrack = 0;
    const metaAdsManagerId =
      typeof req.body?.metaAdsManagerId === 'string'
        ? req.body.metaAdsManagerId.trim().slice(0, 64)
        : shop.metaAdsManagerId;

    db.prepare(
      `UPDATE shops
       SET name = ?, description = ?, category = ?, avatar_emoji = ?,
           is_public = ?, allow_guest_checkout = ?, free_shipping_threshold_cents = ?,
           suspend_new_signups = ?, meta_ads_enabled = ?, meta_ads_manager_id = ?, meta_auto_track = ?
       WHERE id = ?`,
    ).run(
      name,
      description,
      category,
      avatarEmoji,
      isPublic,
      allowGuestCheckout,
      freeShippingThresholdCents,
      suspendNewSignups,
      metaAdsEnabled,
      metaAdsManagerId,
      metaAutoTrack,
      shopId,
    );

    res.json({ shop: getShopById(shopId) });
  });

  app.patch('/api/shops/:shopId/users/:userId/status', (req: AuthenticatedRequest, res: Response) => {
    const actor = requireActiveUser(req, res);
    if (!actor) return;

    const shopId = String(req.params.shopId);
    const targetUserId = String(req.params.userId);
    const shop = getShopById(shopId);
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    if (shop.ownerId !== actor.id) {
      res.status(403).json({ error: 'Only the store owner can manage user status.' });
      return;
    }
    if (targetUserId === shop.ownerId) {
      res.status(400).json({ error: 'You cannot suspend the store owner account.' });
      return;
    }

    const targetExists = db
      .prepare('SELECT id FROM users WHERE id = ?')
      .get(targetUserId) as { id: string } | undefined;
    if (!targetExists) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    // Scope suspensions strictly to THIS shop so owners cannot lock out users on other shops.
    const nextStatus = req.body?.status === 'suspended' ? 'suspended' : 'active';
    if (nextStatus === 'suspended') {
      db.prepare(
        `INSERT OR IGNORE INTO shop_suspensions (shop_id, user_id, created_at) VALUES (?, ?, ?)`,
      ).run(shopId, targetUserId, new Date().toISOString());
    } else {
      db.prepare(`DELETE FROM shop_suspensions WHERE shop_id = ? AND user_id = ?`).run(
        shopId,
        targetUserId,
      );
    }

    res.json({ ok: true, status: nextStatus });
  });

  app.patch('/api/orders/:orderId/status', (req: AuthenticatedRequest, res: Response) => {
    const actor = requireActiveUser(req, res);
    if (!actor) return;

    const orderId = String(req.params.orderId);
    const order = db
      .prepare(
        `SELECT o.*, s.owner_id FROM orders o JOIN shops s ON s.id = o.shop_id WHERE o.id = ?`,
      )
      .get(orderId) as { id: string; status: string; owner_id: string } | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.owner_id !== actor.id) {
      res.status(403).json({ error: 'Only the store owner can update order status.' });
      return;
    }

    const nextStatus = req.body?.status;
    if (nextStatus !== 'Confirmed' && nextStatus !== 'Fulfilled' && nextStatus !== 'Cancelled') {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    db.transaction(() => {
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, orderId);
      if (order.status !== 'Cancelled' && nextStatus === 'Cancelled') {
        const items = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
          .all(orderId) as Array<{ product_id: string | null; quantity: number }>;
        for (const item of items) {
          if (item.product_id) {
            db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(
              item.quantity,
              item.product_id,
            );
          }
        }
      }
    })();

    res.json({ ok: true, status: nextStatus });
  });

  // Safe JSON error handler (prevents leaking stack traces or internal errors)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if ((err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}
