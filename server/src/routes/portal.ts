
import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma, redis } from '../index.js';

const router = Router();

type AuthReq = Request & {
  user?: {
    userId: string;
    role: 'PATIENT' | 'DOCTOR';
  };
};

function auth(req: AuthReq, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');

  if (!token) {
    res.status(401).json({ error: 'Please log in' });
    return;
  }

  try {
    req.user = jwt.verify(
      token,
      process.env.JWT_SECRET || 'development-only-secret-change-me'
    ) as any;

    next();
  } catch {
    res.status(401).json({
      error: 'Session expired. Please log in again'
    });
  }
}

const wrap =
  (fn: (req: AuthReq, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req as AuthReq, res).catch(next);

// Get doctors
router.get(
  '/doctors',
  auth,
  wrap(async (_req, res) => {
    const cacheKey = 'doctors:list';

    try {
      const cachedDoctors = await redis.get(cacheKey);

      if (cachedDoctors) {
        return res.json(JSON.parse(cachedDoctors));
      }
    } catch {
      console.warn('Redis cache read failed; using database');
    }

    const doctors = await prisma.user.findMany({
      where: { role: 'DOCTOR' },
      select: {
        id: true,
        name: true,
        specialization: true
      },
      orderBy: { name: 'asc' }
    });

    try {
      await redis.set(cacheKey, JSON.stringify(doctors), {
        EX: 300
      });
    } catch {
      console.warn('Redis cache write failed; continuing');
    }

    res.json(doctors);
  })
);

// Get appointments
router.get(
  '/appointments',
  auth,
  wrap(async (req, res) => {
    const where =
      req.user!.role === 'PATIENT'
        ? { patientId: req.user!.userId }
        : { doctorId: req.user!.userId };

    const rows = await prisma.appointment.findMany({
      where,
      include: {
        patient: {
          select: { id: true, name: true, email: true }
        },
        doctor: {
          select: { id: true, name: true, specialization: true }
        }
      },
      orderBy: { scheduledAt: 'desc' }
    });

    res.json(rows);
  })
);

// Book appointment
router.post(
  '/appointments',
  auth,
  wrap(async (req, res) => {
    if (req.user!.role !== 'PATIENT') {
      return res.status(403).json({
        error: 'Only patients can book appointments'
      });
    }

    const parsed = z.object({
      doctorId: z.string(),
      scheduledAt: z.string().datetime(),
      reason: z.string().min(3).max(500)
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Enter a valid doctor, date and reason'
      });
    }

    const doctor = await prisma.user.findFirst({
      where: {
        id: parsed.data.doctorId,
        role: 'DOCTOR'
      }
    });

    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    const when = new Date(parsed.data.scheduledAt);

    if (when <= new Date()) {
      return res.status(400).json({
        error: 'Choose a future date and time'
      });
    }

    const appointment = await prisma.appointment.create({
      data: {
        patientId: req.user!.userId,
        doctorId: doctor.id,
        scheduledAt: when,
        reason: parsed.data.reason
      },
      include: {
        doctor: {
          select: { name: true, specialization: true }
        }
      }
    });

    res.status(201).json(appointment);
  })
);

// Update appointment status
router.patch(
  '/appointments/:id/status',
  auth,
  wrap(async (req, res) => {
    if (req.user!.role !== 'DOCTOR') {
      return res.status(403).json({
        error: 'Only doctors can update appointment status'
      });
    }

    const status = z.enum([
      'CONFIRMED',
      'COMPLETED',
      'CANCELLED'
    ]).safeParse(req.body.status);

    if (!status.success) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const existing = await prisma.appointment.findFirst({
      where: {
        id: String(req.params.id),
        doctorId: req.user!.userId
      }
    });

    if (!existing) {
      return res.status(404).json({
        error: 'Appointment not found'
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: existing.id },
      data: { status: status.data }
    });

    res.json(updated);
  })
);

// Get medical records
router.get(
  '/records',
  auth,
  wrap(async (req, res) => {
    const where =
      req.user!.role === 'PATIENT'
        ? { patientId: req.user!.userId }
        : { doctorId: req.user!.userId };

    const records = await prisma.medicalRecord.findMany({
      where,
      include: {
        patient: { select: { name: true } },
        doctor: {
          select: { name: true, specialization: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(records);
  })
);

// Create medical record
router.post(
  '/records',
  auth,
  wrap(async (req, res) => {
    if (req.user!.role !== 'DOCTOR') {
      return res.status(403).json({
        error: 'Only doctors can create records'
      });
    }

    const parsed = z.object({
      patientId: z.string(),
      diagnosis: z.string().min(2).max(1000),
      prescription: z.string().max(2000).optional(),
      notes: z.string().max(3000).optional()
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Please complete the required record fields'
      });
    }

    const patient = await prisma.user.findFirst({
      where: {
        id: parsed.data.patientId,
        role: 'PATIENT'
      }
    });

    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const completedAppointment = await prisma.appointment.findFirst({
  where: {
    patientId: patient.id,
    doctorId: req.user!.userId,
    status: 'COMPLETED'
  }
});

if (!completedAppointment) {
  return res.status(403).json({
    error: 'You can only create medical records for patients with completed appointments'
  });
}

    const record = await prisma.medicalRecord.create({
      data: {
        ...parsed.data,
        doctorId: req.user!.userId
      }
    });

    res.status(201).json(record);
  })
);

// Get patients
router.get(
  '/patients',
  auth,
  wrap(async (req, res) => {
    if (req.user!.role !== 'DOCTOR') {
      return res.status(403).json({
        error: 'Doctor access only'
      });
    }

    const patients = await prisma.user.findMany({
      where: { role: 'PATIENT' },
      select: {
        id: true,
        name: true,
        email: true
      },
      orderBy: { name: 'asc' }
    });

    res.json(patients);
  })
);

export default router;
