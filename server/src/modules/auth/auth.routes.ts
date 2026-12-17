import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import { clearAuthCookie, createToken, setAuthCookie } from '../../utils/auth';
import { loginSchema, type LoginInput } from './auth.validation';
import * as authService from './auth.service';

export const authRouter = Router();

/** POST /api/auth/login — checks the password, sets the login cookie, returns the user. */
authRouter.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const user = await authService.login(req.body as LoginInput);
  setAuthCookie(res, createToken(user));
  res.json({ data: user });
});

/** POST /api/auth/logout — removes the login cookie. */
authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ data: { loggedOut: true } });
});

/** GET /api/auth/me — returns the logged-in user, or 401 if not logged in. */
authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ data: req.user });
});