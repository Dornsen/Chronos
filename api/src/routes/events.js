import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as eventController from '../controllers/eventController.js';

const router = Router();

router.use(requireAuth);

router.get('/', eventController.list);
router.get('/search', eventController.search);
router.post('/', eventController.create);
router.get('/:id', eventController.getOne);
router.patch('/:id', eventController.update);
router.delete('/:id', eventController.remove);

router.post('/:id/invitees', eventController.invite);
router.delete('/:id/invitees/:email', eventController.removeInvitee);
router.patch('/:id/invitation', eventController.answerInvitation);

export default router;
