const express = require('express');
const {
  getCommentsByTask,
  createComment,
  deleteComment,
} = require('../controllers/commentController');

const router = express.Router();

router.get('/task/:taskId', getCommentsByTask);
router.post('/', createComment);
router.delete('/:id', deleteComment);

module.exports = router;
