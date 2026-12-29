import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import QRCode from 'qrcode';
import rateLimit from 'express-rate-limit';
import { otpRequestSchema, otpVerifySchema, loginSchema } from '../shared';
import { prisma } from '../lib/prisma';
import {
  createTotpSecret,
  decryptText,
  encryptText,
  signAccessToken,
  verifyTotpCode,
} from '../lib/crypto';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { dispatchNotification } from '../services/notifications.service';
import { authenticate } from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import { verifyFirebaseIdToken } from '../services/firebase.service';
import { getSocketServer } from '../lib/realtime';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const strictOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(authLimiter);

router.post('/otp/request', strictOtpLimiter, async (req, res) => {
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { identifier, channel, turnstileToken } = parsed.data;
  const turnstileOk = await verifyTurnstileToken(turnstileToken, req.ip);
  if (!turnstileOk) {
    return res.status(400).json({ error: 'Spam verification failed' });
  }

  const rawCode =
    process.env.NODE_ENV === 'test'
      ? '123456'
      : String(crypto.randomInt(100000, 999999));
  const codeHash = await bcrypt.hash(rawCode, 8);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.otpCode.create({
    data: { identifier: identifier.toLowerCase(), channel, codeHash, expiresAt },
  });

  await dispatchNotification({
    ...(channel === 'EMAIL' ? { email: identifier } : {}),
    title: 'Your College Esports Verification Code',
    message: `Your verification OTP is ${rawCode}. Valid for 10 minutes.`,
    category: 'OTP',
  });

  return res.json({
    sent: true,
    channel,
    expiresAt,
    ...(process.env.NODE_ENV === 'test' ? { devCode: rawCode } : {}),
  });
});

router.post('/otp/verify', strictOtpLimiter, async (req, res) => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const identifier = parsed.data.identifier.toLowerCase();
  const latestOtp = await prisma.otpCode.findFirst({
    where: { identifier, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!latestOtp || !(await bcrypt.compare(parsed.data.code, latestOtp.codeHash))) {
    return res.status(400).json({ error: 'Invalid or expired OTP code' });
  }

  await prisma.otpCode.update({ where: { id: latestOtp.id }, data: { usedAt: new Date() } });

  const isEmail = identifier.includes('@');
  let user = await prisma.user.findFirst({
    where: isEmail ? { email: identifier } : { phone: identifier },
    include: { collegeAdminOf: { select: { id: true, status: true, name: true } } },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: isEmail ? identifier : null,
        phone: !isEmail ? identifier : null,
        name: parsed.data.name || identifier.split('@')[0],
        role: 'PLAYER',
      },
      include: { collegeAdminOf: { select: { id: true, status: true, name: true } } },
    });
  } else if (!user.isActive || user.isSuspended) {
    return res.status(403).json({ error: 'Account is suspended or inactive' });
  }

  const token = signAccessToken({
    sub: user.id,
    role: user.role,
    totpVerified: !user.totpEnabled,
    tokenVersion: user.tokenVersion,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role,
      totpEnabled: user.totpEnabled,
      college: user.collegeAdminOf,
    },
  });
});

router.post('/signup', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim();
  if (!email.includes('@') || password.length < 6 || name.length < 2) {
    return res.status(400).json({
      error: 'Valid name (min 2 chars), email, and password (min 6 chars) are required.',
    });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'PLAYER',
    },
  });

  const token = signAccessToken({
    sub: user.id,
    role: user.role,
    totpVerified: true,
    tokenVersion: user.tokenVersion,
  });

  return res.status(201).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  });
});

router.post('/recover-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (user && user.isActive && !user.isSuspended) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt },
      }),
    ]);

    const frontendBase = (process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/$/, '');
    const resetLink = frontendBase ? `${frontendBase}/reset-password?token=${rawToken}` : rawToken;

    await dispatchNotification({
      email,
      title: 'GodLike Warriors Password Recovery',
      message: [
        'A password recovery request was received for your GodLike Warriors account.',
        'This single-use reset link/token expires in 15 minutes:',
        resetLink,
      ].join('\n\n'),
      category: 'SECURITY',
    });
  }
  return res.json({
    sent: true,
    message: 'If an account matches that email, recovery instructions have been sent.',
  });
});

router.post('/reset-password', async (req, res) => {
  const rawToken = String(req.body?.token || '').trim();
  const newPassword = String(req.body?.newPassword || '');
  if (!rawToken || newPassword.length < 8) {
    return res.status(400).json({ error: 'Valid reset token and newPassword (min 8 chars) are required.' });
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    return res.status(400).json({ error: 'Invalid or expired password reset token.' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const consumed = await prisma.$transaction(async (tx) => {
    const updated = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (updated.count === 0) return false;

    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });
    return true;
  });

  if (!consumed) {
    return res.status(400).json({ error: 'Reset token has already been used or expired.' });
  }

  await recordAuditLog({
    actorUserId: record.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: record.userId,
    ipAddress: req.ip,
  });

  return res.json({ reset: true, message: 'Password updated. All previous sessions have been invalidated.' });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { identifier, password, totpCode, turnstileToken } = parsed.data;
  const turnstileOk = await verifyTurnstileToken(turnstileToken, req.ip);
  if (!turnstileOk) {
    return res.status(400).json({ error: 'Spam verification failed' });
  }

  const normalized = identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: normalized.includes('@') ? { email: normalized } : { phone: normalized },
    include: { collegeAdminOf: { select: { id: true, status: true, name: true, slug: true } } },
  });

  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (!user.isActive || user.isSuspended) {
    return res.status(403).json({ error: 'Account is suspended or inactive' });
  }

  let totpVerified = !user.totpEnabled;
  if (user.totpEnabled) {
    if (!totpCode) {
      return res.status(200).json({
        requiresTotp: true,
        message: 'Enter your 6-digit authenticator TOTP code to complete login.',
      });
    }
    if (!user.totpSecretEncrypted) {
      return res.status(401).json({ error: 'Invalid TOTP 2FA code' });
    }
    let plainTotpSecret: string;
    try {
      plainTotpSecret = decryptText(user.totpSecretEncrypted);
    } catch {
      return res.status(409).json({
        error:
          'Your 2FA secret could not be decrypted with the server encryption key. Ask a Super Admin to reset 2FA or check DOCUMENT_ENCRYPTION_KEY.',
      });
    }
    if (!verifyTotpCode(plainTotpSecret, totpCode)) {
      return res.status(401).json({ error: 'Invalid TOTP 2FA code' });
    }
    totpVerified = true;
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  const token = signAccessToken({
    sub: user.id,
    role: user.role,
    totpVerified,
    tokenVersion: user.tokenVersion,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role,
      totpEnabled: user.totpEnabled,
      college: user.collegeAdminOf,
    },
  });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      collegeAdminOf: true,
      notifications: {
        where: { readAt: null },
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
    },
  });
  return res.json({
    user: {
      id: user?.id,
      email: user?.email,
      phone: user?.phone,
      name: user?.name,
      role: user?.role,
      permissions: req.user!.permissions,
      totpEnabled: user?.totpEnabled,
      totpVerified: req.user!.totpVerified,
      college: user?.collegeAdminOf,
      unreadNotifications: user?.notifications ?? [],
    },
  });
});

router.post('/totp/setup', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Step-up authentication required when re-enrolling an existing active 2FA secret
  if (user.totpEnabled && user.totpSecretEncrypted) {
    const currentCode = String(req.body?.currentTotpCode || '');
    if (!/^\d{6}$/.test(currentCode)) {
      return res.status(403).json({
        error: 'Current 6-digit TOTP code is required to re-enroll 2FA.',
        code: 'STEP_UP_TOTP_REQUIRED',
      });
    }
    const valid = verifyTotpCode(decryptText(user.totpSecretEncrypted), currentCode);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid current TOTP code.' });
    }
  }

  const { base32, otpauthUrl } = createTotpSecret(user.email || user.phone || user.name);
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      totpSecretEncrypted: encryptText(base32),
      totpEnabled: false,
      ...(user.totpEnabled ? { tokenVersion: { increment: 1 } } : {}),
    },
  });

  if (user.totpEnabled) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'TOTP_REENROLLED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });
  }

  const freshToken = user.totpEnabled
    ? signAccessToken({
        sub: updatedUser.id,
        role: updatedUser.role,
        totpVerified: false,
        tokenVersion: updatedUser.tokenVersion,
      })
    : undefined;

  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
  return res.json({
    secret: base32,
    otpauthUrl,
    qrCodeDataUrl,
    ...(freshToken ? { token: freshToken } : {}),
  });
});

router.post('/totp/verify', authenticate, async (req, res) => {
  const code = String(req.body?.code || '');
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: '6-digit TOTP code required' });
  }
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user?.totpSecretEncrypted) {
    return res.status(400).json({ error: 'Run TOTP setup first' });
  }
  const valid = verifyTotpCode(decryptText(user.totpSecretEncrypted), code);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid TOTP code' });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { totpEnabled: true },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'TOTP_ENABLED',
    entityType: 'User',
    entityId: user.id,
    ipAddress: req.ip,
  });

  const token = signAccessToken({
    sub: user.id,
    role: user.role,
    totpVerified: true,
    tokenVersion: user.tokenVersion,
  });

  return res.json({ totpEnabled: true, token });
});

// Neon Managed Better Auth bridge: verifies a Neon Auth session cookie/header against NEON_AUTH_BASE_URL
// and issues an RBAC + TOTP-aware platform JWT.
router.post('/neon-session', async (req, res) => {
  const neonBase = process.env.NEON_AUTH_BASE_URL;
  if (!neonBase) {
    return res.status(503).json({ error: 'NEON_AUTH_BASE_URL is not configured on backend' });
  }
  const sessionToken = req.body?.sessionToken || req.headers.authorization?.replace('Bearer ', '');
  if (!sessionToken) {
    return res.status(400).json({ error: 'Neon Auth sessionToken required' });
  }
  try {
    const resp = await fetch(`${neonBase.replace(/\/$/, '')}/get-session`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    if (!resp.ok) {
      return res.status(401).json({ error: 'Invalid Neon Auth session' });
    }
    const sessionData = (await resp.json()) as { user?: { email?: string; name?: string; id?: string } };
    const email = sessionData?.user?.email?.toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Neon Auth session missing user email' });
    }

    let user = await prisma.user.findUnique({
      where: { email },
      include: { collegeAdminOf: { select: { id: true, status: true, name: true } } },
    });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name: sessionData.user?.name || email.split('@')[0],
          oauthProvider: 'neon-auth',
          oauthProviderId: sessionData.user?.id || null,
          emailVerified: true,
          role: 'PLAYER',
        },
        include: { collegeAdminOf: { select: { id: true, status: true, name: true } } },
      });
    } else if (!user.isActive || user.isSuspended) {
      return res.status(403).json({ error: 'Account is suspended or inactive' });
    }

    const token = signAccessToken({
      sub: user.id,
      role: user.role,
      totpVerified: !user.totpEnabled,
      tokenVersion: user.tokenVersion,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
        role: user.role,
        totpEnabled: user.totpEnabled,
        college: user.collegeAdminOf,
      },
    });
  } catch (err: any) {
    return res.status(502).json({ error: `Neon Auth verification error: ${err.message}` });
  }
});

// Firebase Auth sync: verifies Firebase ID token (Google or Email/Password)
// and stores/updates the user in Neon PostgreSQL.
router.post('/firebase', async (req, res) => {
  const idToken = String(req.body?.idToken || '');
  const overrideName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const totpCode = req.body?.totpCode ? String(req.body.totpCode) : undefined;

  if (!idToken) {
    return res.status(400).json({ error: 'Firebase idToken is required' });
  }

  try {
    const fbUser = await verifyFirebaseIdToken(idToken);
    let user = await prisma.user.findUnique({
      where: { email: fbUser.email },
      include: { collegeAdminOf: { select: { id: true, status: true, name: true, slug: true } } },
    });

    const isNewUser = !user;
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: fbUser.email,
          name: overrideName || fbUser.name || fbUser.email.split('@')[0],
          oauthProvider: fbUser.provider,
          oauthProviderId: fbUser.uid,
          emailVerified: fbUser.emailVerified,
          role: 'PLAYER',
          lastLoginAt: new Date(),
        },
        include: { collegeAdminOf: { select: { id: true, status: true, name: true, slug: true } } },
      });
    } else {
      if (!user.isActive || user.isSuspended) {
        return res.status(403).json({ error: 'Account is suspended or inactive' });
      }
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          oauthProvider: user.oauthProvider || fbUser.provider,
          oauthProviderId: user.oauthProviderId || fbUser.uid,
          ...(fbUser.emailVerified ? { emailVerified: true } : {}),
          ...(overrideName && !user.name ? { name: overrideName } : {}),
          lastLoginAt: new Date(),
        },
        include: { collegeAdminOf: { select: { id: true, status: true, name: true, slug: true } } },
      });
    }

    if (fbUser.provider === 'password' && !fbUser.emailVerified) {
      await recordAuditLog({
        actorUserId: user.id,
        actorRole: user.role,
        action: isNewUser ? 'USER_REGISTERED_UNVERIFIED_FIREBASE' : 'USER_LOGIN_UNVERIFIED_FIREBASE',
        entityType: 'User',
        entityId: user.id,
        afterValue: { email: user.email, provider: fbUser.provider, emailVerified: false },
        ipAddress: req.ip,
      });

      return res.status(isNewUser ? 201 : 200).json({
        requiresEmailVerification: true,
        message: 'Verification email sent. Please verify your email before signing in.',
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          emailVerified: false,
        },
      });
    }

    const silentRestore = Boolean(req.body?.silentRestore);
    let totpVerified = !user.totpEnabled;
    if (user.totpEnabled) {
      if (!totpCode) {
        if (!silentRestore) {
          return res.status(200).json({
            requiresTotp: true,
            message: 'Enter your 6-digit authenticator TOTP code to complete login.',
          });
        }
        totpVerified = false;
      } else {
        if (!user.totpSecretEncrypted) {
          return res.status(401).json({ error: 'Invalid TOTP 2FA code' });
        }
        let plainTotpSecret: string;
        try {
          plainTotpSecret = decryptText(user.totpSecretEncrypted);
        } catch {
          return res.status(409).json({
            error:
              'Your 2FA secret could not be decrypted with the server encryption key. Ask a Super Admin to reset 2FA or check DOCUMENT_ENCRYPTION_KEY.',
          });
        }
        if (!verifyTotpCode(plainTotpSecret, totpCode)) {
          return res.status(401).json({ error: 'Invalid TOTP 2FA code' });
        }
        totpVerified = true;
      }
    }

    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: isNewUser ? 'USER_REGISTERED_FIREBASE' : 'USER_LOGIN_FIREBASE',
      entityType: 'User',
      entityId: user.id,
      afterValue: { email: user.email, provider: fbUser.provider, firebaseUid: fbUser.uid },
      ipAddress: req.ip,
    });

    const token = signAccessToken({
      sub: user.id,
      role: user.role,
      totpVerified,
      tokenVersion: user.tokenVersion,
    });

    return res.status(isNewUser ? 201 : 200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
        role: user.role,
        totpEnabled: user.totpEnabled,
        college: user.collegeAdminOf,
      },
    });
  } catch (err: any) {
    return res.status(401).json({ error: err.message || 'Invalid Firebase token' });
  }
});

// Provides Neon Realtime endpoint info (secret remains strictly server-side or scoped)
router.get('/realtime-config', authenticate, (_req, res) => {
  return res.json({
    socketEnabled: Boolean(getSocketServer()) && process.env.VERCEL !== '1',
    neonRealtimeUrl: process.env.NEON_REALTIME_URL || null,
    configured: Boolean(process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET),
  });
});

export default router;
