/**
 * SMS Platform - Express Middleware
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../prisma/client.js';
import { config } from '../config/index.js';
import { UserRole, ApiResponse } from '../types/index.js';

/**
 * JWT payload structure
 */
interface JwtPayload {
  userId: string;
  sid: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

/**
 * Authentication middleware
 * Validates JWT token and attaches user to request
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;
  const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('sms_session='))?.slice('sms_session='.length);
  const token = bearer || cookie;
  if (!token) { res.status(401).json({ success: false, error: 'Authentication required' }); return; }
  // Cookie sessions require the configured frontend origin for mutations.
  if (!bearer && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== config.frontendUrl) {
    res.status(403).json({ success: false, error: 'Invalid request origin' }); return;
  }
  let decoded: JwtPayload;
  try { decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as JwtPayload; }
  catch { res.status(401).json({ success: false, error: 'Session expired or invalid' }); return; }
  try {
    const session = typeof decoded.sid === 'string' ? await prisma.userSession.findUnique({ where: { id: decoded.sid }, include: { user: true } }) : null;
    const user = session?.user;
    if (!session || !user || user.disabledAt || user.id !== decoded.userId || session.expiresAt <= new Date()) { res.status(401).json({ success: false, error: 'User no longer exists' }); return; }
    req.user = { id: user.id, email: user.email, role: user.role };
    res.locals.sessionId = session.id;
    next();
  } catch { res.status(503).json({ success: false, error: 'Authentication service unavailable' }); }
}

/**
 * Role-based authorization middleware factory
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
      } as ApiResponse);
      return;
    }

    next();
  };
}

/**
 * Request logging middleware
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`
    );
  });

  next();
}

/**
 * JSON body parser size limit
 */
export const jsonBodyLimit = '10mb';

/**
 * CORS configuration
 */
export const corsOptions = {
  origin: config.frontendUrl,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  maxAge: 86400, // 24 hours
};