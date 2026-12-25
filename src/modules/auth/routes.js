import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.js';
import { serializeCookie, clearCookie } from '../../lib/cookies.js';
import { asyncHandler } from '../../lib/http.js';
import { parse } from '../../lib/validate.js';
import { loginRateLimit } from '../../middleware/rateLimit.js';
import { authenticate, requireAuth, requireRole } from '../../middleware/auth.js';
import {
  activateInvitation,
  changePassword,
  createInvitation,
  createUser,
  currentUser,
  listOrganisations,
  listUsers,
  login,
  logout,
  mfaStatus,
  beginMfaSetup,
  enableMfa,
  verifyMfaChallenge,
  updateUser,
  requestPasswordReset,
  resetPassword,
  sendEmailVerificationForUserByEmail,
  verifyEmailAddress,
} from './service.js';
import { sendInvitationEmail } from '../../lib/email.js';
import { email } from '../../lib/validate.js';

const router = Router();

const cookieBase = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSecure ? 'None' : 'Lax',
  path: '/',
};

const loginSchema = z.object({ email, password: z.string().min(1).max(200) });

router.post(
  '/login',
  loginRateLimit,
  asyncHandler(async (req, res) => {
    const input = parse(loginSchema, req.body);
    const result = await login({ ...input, ip: req.ip, userAgent: req.get('user-agent') });
    if (result.mfaRequired) {
      return res.json({ data: { mfaRequired: true, challengeToken: result.challengeToken, challengeExpires: result.challengeExpires } });
    }
    res.setHeader('set-cookie', [
      serializeCookie(config.sessionCookie, result.token, {
        ...cookieBase,
        maxAge: config.sessionHours * 3600,
        expires: result.expires,
      }),
      serializeCookie(config.csrfCookie, result.csrf, {
        ...cookieBase,
        httpOnly: false,
        maxAge: config.sessionHours * 3600,
        expires: result.expires,
      }),
    ]);
    res.json({ data: { user: result.user, org: result.org, csrfToken: result.csrf } });
  }),
);

const activationSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(14).max(200),
  confirmPassword: z.string().min(14).max(200),
  fullName: z.string().trim().min(2).max(255).optional(),
}).superRefine((value, ctx) => {
  if (value.password !== value.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Passwords do not match' });
  }
});

router.post(
  '/activate',
  loginRateLimit,
  asyncHandler(async (req, res) => {
    const input = parse(activationSchema, req.body);
    const result = await activateInvitation(input);
    const origin = config.publicOrigin || req.protocol + '://' + req.get('host');
    let verification;
    try { verification = await sendEmailVerificationForUserByEmail(result.email, origin); }
    catch { verification = { sent: false }; }
    res.json({ data: { ...result, verificationEmailSent: Boolean(verification.sent) } });
  }),
);

const mfaCodeSchema = z.object({ code: z.string().trim().min(6).max(24) });

router.post('/resend-verification', loginRateLimit, asyncHandler(async(req,res)=>{
 const input=parse(z.object({email}),req.body);
 const origin=config.publicOrigin||req.protocol+'://'+req.get('host');
 try { await sendEmailVerificationForUserByEmail(input.email,origin); } catch { /* Return the same response to avoid account enumeration. */ }
 res.json({data:{requested:true,message:'If verification is available for that account, an email will be sent.'}});
}));

router.post('/forgot-password', loginRateLimit, asyncHandler(async(req,res)=>{
 const input=parse(z.object({email}),req.body);
 const origin=config.publicOrigin||req.protocol+'://'+req.get('host');
 await requestPasswordReset(input.email,origin);
 res.json({data:{requested:true,message:'If an active account exists for that address, password-reset instructions will be sent.'}});
}));
router.post('/reset-password', loginRateLimit, asyncHandler(async(req,res)=>{
 const input=parse(z.object({token:z.string().min(20).max(200),password:z.string().min(14).max(200),confirmPassword:z.string().min(14).max(200)}).superRefine((v,ctx)=>{if(v.password!==v.confirmPassword)ctx.addIssue({code:z.ZodIssueCode.custom,path:['confirmPassword'],message:'Passwords do not match'});}),req.body);
 res.json({data:await resetPassword(input)});
}));
router.post('/verify-email', loginRateLimit, asyncHandler(async(req,res)=>{
 const input=parse(z.object({token:z.string().min(20).max(200)}),req.body);
 res.json({data:await verifyEmailAddress(input.token)});
}));


router.get('/mfa/status', authenticate, requireAuth, asyncHandler(async (req, res) => {
  res.json({ data: await mfaStatus(req.auth) });
}));

router.post('/mfa/setup', authenticate, requireAuth, asyncHandler(async (req, res) => {
  res.json({ data: await beginMfaSetup(req.auth) });
}));

router.post('/mfa/enable', authenticate, requireAuth, asyncHandler(async (req, res) => {
  const input = parse(mfaCodeSchema, req.body);
  res.json({ data: await enableMfa(req.auth, input.code) });
}));

router.post('/mfa/verify', loginRateLimit, asyncHandler(async (req, res) => {
  const input = parse(z.object({ challengeToken: z.string().min(20).max(200), code: z.string().trim().min(6).max(24) }), req.body);
  const result = await verifyMfaChallenge({ ...input, ip: req.ip, userAgent: req.get('user-agent') });
  res.setHeader('set-cookie', [
    serializeCookie(config.sessionCookie, result.token, { ...cookieBase, maxAge: config.sessionHours * 3600, expires: result.expires }),
    serializeCookie(config.csrfCookie, result.csrf, { ...cookieBase, httpOnly: false, maxAge: config.sessionHours * 3600, expires: result.expires }),
  ]);
  res.json({ data: { user: result.user, org: result.org, csrfToken: result.csrf } });
}));

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.auth?.sessionId) await logout(req.auth.sessionId);
    res.setHeader('set-cookie', [
      clearCookie(config.sessionCookie, cookieBase),
      clearCookie(config.csrfCookie, { ...cookieBase, httpOnly: false }),
    ]);
    res.json({ data: { loggedOut: true } });
  }),
);

router.get(
  '/me',
  authenticate,
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await currentUser(req.auth);
    res.json({ data: { user, org: req.auth.org, role: req.auth.role, authType: req.auth.type } });
  }),
);

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12).max(200),
});

router.post(
  '/password',
  authenticate,
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = parse(passwordSchema, req.body);
    res.json({ data: await changePassword(req.auth, input.currentPassword, input.newPassword) });
  }),
);

router.get(
  '/users',
  authenticate,
  requireAuth,
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    res.json({ data: await listUsers(req.auth) });
  }),
);

const createUserSchema = z.object({
  email,
  fullName: z.string().trim().min(2).max(255),
  password: z.string().min(12).max(200),
  role: z.enum(['institution_admin', 'institution_analyst', 'business_admin', 'business_user', 'auditor']),
});

const invitationSchema = z.object({
  email,
  fullName: z.string().trim().min(2).max(255),
  role: z.enum(['system_admin', 'institution_admin', 'institution_analyst', 'business_admin', 'business_user', 'auditor']),
});

router.post(
  '/invitations',
  authenticate,
  requireAuth,
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    const input = parse(invitationSchema, req.body);
    if (input.role === 'system_admin' && req.auth.role !== 'system_admin') {
      return res.status(403).json({ error: { code: 'forbidden', message: 'Only a system administrator may invite system administrators' } });
    }
    const result = await createInvitation(req.auth, input);
    const origin = config.publicOrigin || `${req.protocol}://${req.get('host')}`;
    const activationUrl = `${origin}/activate/${result.token}`;
    let delivery;
    try { delivery = await sendInvitationEmail({ to: result.email, fullName: result.fullName, activationUrl, expiresAt: result.expiresAt }); }
    catch { delivery = { sent: false, reason: 'delivery_failed' }; }
    const data = delivery.sent
      ? { id: result.id, email: result.email, fullName: result.fullName, role: result.role, status: result.status, expiresAt: result.expiresAt, emailSent: true }
      : { ...result, activationUrl, emailSent: false, emailDeliveryReason: delivery.reason };
    res.status(201).json({ data });
  }),
);

router.post(
  '/users',
  authenticate,
  requireAuth,
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    const input = parse(createUserSchema, req.body);
    res.status(201).json({ data: await createUser(req.auth, input) });
  }),
);

router.patch(
  '/users/:id',
  authenticate,
  requireAuth,
  requireRole('system_admin', 'institution_admin', 'business_admin'),
  asyncHandler(async (req, res) => {
    const input = parse(
      z.object({
        role: z.enum(['institution_admin', 'institution_analyst', 'business_admin', 'business_user', 'auditor']).optional(),
        status: z.enum(['active', 'disabled']).optional(),
        fullName: z.string().trim().min(2).max(255).optional(),
      }),
      req.body,
    );
    res.json({ data: await updateUser(req.auth, req.params.id, input) });
  }),
);

router.get(
  '/organisations',
  authenticate,
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ data: await listOrganisations(req.auth) });
  }),
);

export default router;
