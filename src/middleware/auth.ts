import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, VerifiedUser } from '../lib/supabaseAuth.ts';

export interface AuthRequest extends Request {
  user?: VerifiedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Please sign in to use this feature.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    req.user = await verifyAccessToken(token);
    next();
  } catch (error) {
    console.error('Sign-in token check failed:', (error as Error).message);
    return res.status(401).json({ error: 'Unauthorized: Session expired or invalid token.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];
    try {
      req.user = await verifyAccessToken(token);
    } catch {
      // Proceed unauthenticated for public endpoints
    }
  }
  next();
};
