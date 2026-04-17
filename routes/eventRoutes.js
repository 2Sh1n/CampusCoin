import express from "express";
import protect from '../middleware/authMiddleware.js';
import {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  joinEvent,
  getEventParticipants,
  markStudentAttendance,
  finalizeEvent,
  getJoinedCompletedEventsCount
} from "../controllers/eventController.js";

const router = express.Router();

// Create event
router.post("/create", protect, createEvent);
router.post("/:eventId/join", protect, joinEvent);
router.get("/:eventId/participants", protect, getEventParticipants);
router.get("/events/joined/completed/count", protect, getJoinedCompletedEventsCount);
// Mark student attendance (admin only)
router.post("/:eventId/attendance", protect, markStudentAttendance);
// Finalize event (admin only)
router.post("/:eventId/finalize", protect, finalizeEvent);
// Get all events
router.get("/all-events", getEvents);
// Get single event
router.get("/:id", getEventById);
// Update event
router.put("/:id", updateEvent);
// Delete event
router.delete("/:id", deleteEvent);

export default router;
