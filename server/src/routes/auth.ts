
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { prisma } from '../index.js';

const router = Router();

const schema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['PATIENT', 'DOCTOR']),
  specialization: z.string().max(100).optional()
});

const secret = process.env.JWT_SECRET;

if (!secret) {
  throw new Error('JWT_SECRET must be configured in server/.env');
}

const accessExpiry = '15m';
const refreshDays = 7;

function createAccessToken(user: { id: string; role: string }) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    secret!,
    { expiresIn: accessExpiry }
  );
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(user: { id: string; role: string }) {
  const refreshToken = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      userId: user.id,
      expiresAt
    }
  });

  return {
    token: createAccessToken(user),
    refreshToken
  };
}

function publicUser(user: any) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    specialization: user.specialization
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid details'
      });
    }

    const { name, email, password, role, specialization } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    if (await prisma.user.findUnique({ where: { email: normalizedEmail } })) {
      return res.status(409).json({
        error: 'An account with this email already exists'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        role,
        specialization: role === 'DOCTOR' ? specialization : undefined
      }
    });

    const session = await createSession(user);

    res.status(201).json({
      ...session,
      user: publicUser(user)
    });
  } catch (e) {
    next(e);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').toLowerCase();
    const password = String(req.body.password || '');

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const session = await createSession(user);

    res.json({
      ...session,
      user: publicUser(user)
    });
  } catch (e) {
    next(e);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const oldToken = String(req.body.refreshToken || '');

    if (!/^[a-f0-9]{96}$/.test(oldToken)) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const tokenHash = hashToken(oldToken);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true }
    });

    if (!stored || stored.revokedAt || stored.expiresAt <= new Date()) {
      return res.status(401).json({ error: 'Refresh session expired. Please log in again.' });
    }

    const newToken = crypto.randomBytes(48).toString('hex');
    const newHash = hashToken(newToken);
    const newExpiry = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);

    const rotated = await prisma.$transaction(async (tx) => {
      const result = await tx.refreshToken.updateMany({
        where: {
          id: stored.id,
          revokedAt: null,
          expiresAt: { gt: new Date() }
        },
        data: { revokedAt: new Date() }
      });

      if (result.count !== 1) {
        throw new Error('REFRESH_TOKEN_REUSED');
      }

      await tx.refreshToken.create({
        data: {
          tokenHash: newHash,
          userId: stored.userId,
          expiresAt: newExpiry
        }
      });

      return true;
    });

    if (!rotated) {
      return res.status(401).json({ error: 'Unable to refresh session' });
    }

    res.json({
      token: createAccessToken(stored.user),
      refreshToken: newToken
    });
  } catch (e: any) {
    if (e.message === 'REFRESH_TOKEN_REUSED') {
      return res.status(401).json({
        error: 'Refresh token already used. Please log in again.'
      });
    }
    next(e);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const refreshToken = String(req.body.refreshToken || '');

    if (/^[a-f0-9]{96}$/.test(refreshToken)) {
      await prisma.refreshToken.updateMany({
        where: {
          tokenHash: hashToken(refreshToken),
          revokedAt: null
        },
        data: { revokedAt: new Date() }
      });
    }

    res.json({ message: 'Logged out successfully' });
  } catch (e) {
    next(e);
  }
});

export default router;
