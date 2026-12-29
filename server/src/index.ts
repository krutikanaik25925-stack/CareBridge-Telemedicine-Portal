import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { PrismaClient } from '@prisma/client';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import swaggerUi from 'swagger-ui-express';
import { createClient } from 'redis';
import authRoutes from './routes/auth.js';
import appRoutes from './routes/portal.js';

export const prisma = new PrismaClient();
export const redis = createClient({url:process.env.REDIS_URL});
const app = express();
const httpServer = createServer(app);
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
export const io = new Server(httpServer, { cors: { origin: clientUrl, methods: ['GET','POST'] } });
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: clientUrl }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan((tokens, req, res) => {
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    method: tokens.method(req, res),
    url: tokens.url(req, res),
    status: Number(tokens.status(req, res)),
    responseTimeMs: Number(tokens['response-time'](req, res)),
    contentLength: tokens.res(req, res, 'content-length')
  });
}));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 250, standardHeaders: true, legacyHeaders: false }));
app.get('/api/health', (_req,res) => res.json({ status:'ok', service:'telemedicine-api' }));
const openapi = {
  openapi: '3.0.0',
  info: {
    title: 'Healthcare Telemedicine Portal API',
    version: '1.0.0',
    description: 'API documentation for the CareBridge Telemedicine Portal'
  },
  servers: [
    {
      url: 'http://localhost:5000/api',
      description: 'Local development server'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    }
  },
  paths: {
    '/health': {
      get: {
        summary: 'API health check',
        responses: {
          '200': { description: 'API is healthy' }
        }
      }
    },
    '/auth/register': {
      post: {
        summary: 'Register a patient or doctor',
        responses: {
          '201': { description: 'Account created successfully' },
          '400': { description: 'Invalid registration details' },
          '409': { description: 'Email already exists' }
        }
      }
    },
    '/auth/login': {
      post: {
        summary: 'Login and receive access and refresh tokens',
        responses: {
          '200': { description: 'Login successful' },
          '401': { description: 'Invalid credentials' }
        }
      }
    },
    '/auth/refresh': {
      post: {
        summary: 'Refresh access token and rotate refresh token',
        responses: {
          '200': { description: 'Tokens refreshed successfully' },
          '401': { description: 'Invalid or expired refresh token' }
        }
      }
    },
    '/auth/logout': {
      post: {
        summary: 'Revoke refresh token and log out',
        responses: {
          '200': { description: 'Logged out successfully' },
          '401': { description: 'Invalid or expired session' }
        }
      }
    },
    '/doctors': {
      get: {
        summary: 'List available doctors',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Doctor list returned successfully' },
          '401': { description: 'Authentication required' }
        }
      }
    },
    '/appointments': {
      get: {
        summary: 'List appointments for the logged-in user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Appointments returned successfully' },
          '401': { description: 'Authentication required' }
        }
      },
      post: {
        summary: 'Book a new appointment',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Appointment created' },
          '400': { description: 'Invalid appointment details' },
          '401': { description: 'Authentication required' }
        }
      }
    },
    '/records': {
      get: {
        summary: 'List medical records',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Medical records returned successfully' },
          '401': { description: 'Authentication required' }
        }
      },
      post: {
        summary: 'Create a medical record (doctor only)',
        security: [{ bearerAuth: [] }],
        responses: {
          '201': { description: 'Medical record created' },
          '403': { description: 'Doctor access required' },
          '401': { description: 'Authentication required' }
        }
      }
    }
  }
};
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use('/api/auth', authRoutes);
app.use('/api', appRoutes);
app.use((err:any,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{ console.error(err); res.status(500).json({error:'Something went wrong. Please try again.'}); });

io.on('connection', socket => {
  socket.on('join-room', (room:string) => { if (typeof room === 'string' && room.length < 100) socket.join(room); });
  socket.on('webrtc-offer', ({room, offer}) => socket.to(room).emit('webrtc-offer', offer));
  socket.on('webrtc-answer', ({room, answer}) => socket.to(room).emit('webrtc-answer', answer));
  socket.on('webrtc-ice-candidate', ({room, candidate}) => socket.to(room).emit('webrtc-ice-candidate', candidate));
});

async function start(){
  try { await prisma.$connect(); console.log('PostgreSQL connected'); }
  catch(e){ console.error('Database connection failed. Check DATABASE_URL and PostgreSQL.', e); process.exit(1); }
  if(process.env.REDIS_URL){
    
    redis.on('error', e=>console.warn('Redis unavailable; app continues without cache:', e.message));
    try { await redis.connect(); console.log('Redis connected'); } catch { console.warn('Redis unavailable; continuing without cache'); }
  }
  const port = Number(process.env.PORT || 5000);
  httpServer.listen(port, ()=>console.log(`API running at http://localhost:${port}`));
}
start();
