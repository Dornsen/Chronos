import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as noteController from '../controllers/noteController.js';

const router = Router();

router.use(requireAuth);

router.get('/', noteController.list);
router.post('/', noteController.create);
router.patch('/:id', noteController.update);
router.delete('/:id', noteController.remove);

export default router;
