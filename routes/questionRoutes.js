const express = require('express');
const { toggleQuestion, updateQuestionNote, addQuestionsToSession } = require('../controllers/questionController');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

router.post('/add', protect, addQuestionsToSession);
router.post('/:id/pin', protect, toggleQuestion);
router.put('/:id/note', protect, updateQuestionNote);

module.exports = router;
