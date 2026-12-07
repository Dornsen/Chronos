import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as userController from '../controllers/userController.js';

const router = Router();

router.use(requireAuth);

// GET of the current user is /auth/me.
router.patch('/me', userController.updateMe);
router.patch('/me/settings', userController.updateSettings);

export default router;
