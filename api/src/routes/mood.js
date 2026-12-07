import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as moodController from '../controllers/moodController.js';

const router = Router();

router.use(requireAuth);

// Work even with the tracker turned off: the user can always take or erase their data.
router.get('/export', moodController.exportData);
router.delete('/', moodController.removeAll);

router.use(moodController.requireMoodEnabled);
router.get('/', moodController.list);
router.get('/stats', moodController.stats); // before /:date
router.put('/:date', moodController.save);
router.delete('/:date', moodController.remove);

export default router;
