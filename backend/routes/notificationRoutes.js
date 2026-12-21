const express = require('express');
const {
  getNotificationsByUser,
  markNotificationRead,
  deleteNotification,
} = require('../controllers/notificationController');

const router = express.Router();

router.get('/:userId', getNotificationsByUser);
router.patch('/:id/read', markNotificationRead);
router.delete('/:id', deleteNotification);

module.exports = router;
