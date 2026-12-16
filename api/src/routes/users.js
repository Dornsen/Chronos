import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import * as userController from '../controllers/userController.js';

const router = Router();

router.use(requireAuth);

router.patch('/me', userController.updateMe);
router.patch('/me/settings', userController.updateSettings);
router.patch('/me/password', authLimiter, userController.changePassword);
router.delete('/me', authLimiter, userController.deleteAccount);

export default router;
