const express = require('express');
const router = express.Router();
const messagesController = require('../controllers/messagesController');

router.post('/', messagesController.createMessage);
router.get('/', messagesController.getMessages);
router.put('/:id', messagesController.updateMessage);

module.exports = router;
