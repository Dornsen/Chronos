import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as calendarController from '../controllers/calendarController.js';

const router = Router();

// Every calendar route needs a logged-in user.
// Role checks happen inside the service (getCalendarForUser).
router.use(requireAuth);

router.get('/', calendarController.list);
router.post('/', calendarController.create);
router.get('/:id', calendarController.getOne);
router.patch('/:id', calendarController.update);
router.patch('/:id/me', calendarController.updateMySettings);
router.delete('/:id', calendarController.remove);

export default router;
