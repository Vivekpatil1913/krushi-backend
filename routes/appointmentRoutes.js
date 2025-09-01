// krishivishwa-backend/routes/appointmentRoutes.js
const express = require("express");
const router = express.Router();
const appointmentController = require("../controllers/appointmentController");

router.get("/", appointmentController.getAppointments); // admin/list
router.post("/", appointmentController.createAppointment); // user/booking form
router.put("/:id", appointmentController.updateAppointment); // admin update
router.delete("/:id", appointmentController.deleteAppointment); // admin delete

module.exports = router;
