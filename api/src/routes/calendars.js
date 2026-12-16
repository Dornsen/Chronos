import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as calendarController from '../controllers/calendarController.js';

const router = Router();

router.use(requireAuth);

router.get('/', calendarController.list);
router.post('/', calendarController.create);
router.get('/:id', calendarController.getOne);
router.patch('/:id', calendarController.update);
router.patch('/:id/me', calendarController.updateMySettings);
router.delete('/:id', calendarController.remove);

router.post('/:id/members', calendarController.addMember);
router.patch('/:id/members/:userId', calendarController.changeMemberRole);
router.delete('/:id/members/:userId', calendarController.removeMember);

export default router;
