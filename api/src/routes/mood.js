import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as moodController from '../controllers/moodController.js';

const router = Router();

router.use(requireAuth);

router.get('/export', moodController.exportData);
router.delete('/', moodController.removeAll);

router.use(moodController.requireMoodEnabled);
router.get('/', moodController.list);
router.get('/stats', moodController.stats);
router.put('/:date', moodController.save);
router.delete('/:date', moodController.remove);

export default router;
