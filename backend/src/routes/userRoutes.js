'use strict';

const express = require('express');
const userController = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { validateObjectIdParam } = require('../validators/common');
const { updateProfileValidator } = require('../validators/userValidator');

const router = express.Router();

router.use(authenticate);

router.get('/profile', userController.getProfile);
router.patch('/profile', updateProfileValidator, validate, userController.updateProfile);
router.get('/:id', validateObjectIdParam('id'), validate, userController.getUserById);

module.exports = router;
