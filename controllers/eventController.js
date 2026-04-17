// controllers/eventController.js - Merged with notifications
import Event from "../models/Event.js";
import User from "../models/User.js";
import notificationService from '../services/notificationService.js';
import { applyBalanceGain } from '../services/balanceService.js';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';

const getAttendanceSecret = () => process.env.ATTENDANCE_QR_SECRET || process.env.JWT_SECRET;
const DEFAULT_QR_TOKEN_TTL_SECONDS = 180; // 3 minutes
const parsedTtl = Number(process.env.ATTENDANCE_QR_EXPIRES_SECONDS);
const QR_TOKEN_TTL_SECONDS = Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : DEFAULT_QR_TOKEN_TTL_SECONDS;
const parsedGrace = Number(process.env.ATTENDANCE_QR_POST_EVENT_GRACE_MINUTES);
const QR_POST_EVENT_GRACE_MINUTES = Number.isFinite(parsedGrace) && parsedGrace >= 0 ? parsedGrace : 5;

const getEventEndDate = (event) => {
  if (!event?.date) return null;
  const eventEnd = new Date(event.date);
  if (!event?.time?.end) {
    eventEnd.setHours(23, 59, 59, 999);
    return eventEnd;
  }
  const [endHourStr, endMinuteStr] = event.time.end.replace(/AM|PM/i, "").split(":");
  let endHour = Number(endHourStr);
  const endMinute = Number(endMinuteStr || 0);
  if (/PM/i.test(event.time.end) && endHour !== 12) endHour += 12;
  if (/AM/i.test(event.time.end) && endHour === 12) endHour = 0;
  eventEnd.setHours(endHour, endMinute, 0, 0);
  return eventEnd;
};

const getQrGraceDeadline = (event) => {
  const eventEnd = getEventEndDate(event);
  if (!eventEnd) return null;
  return new Date(eventEnd.getTime() + QR_POST_EVENT_GRACE_MINUTES * 60 * 1000);
};

const buildAttendanceToken = (eventId, studentId) => {
  const secret = getAttendanceSecret();
  if (!secret) {
    throw new Error('Attendance QR secret not configured. Set ATTENDANCE_QR_SECRET or JWT_SECRET.');
  }
  return jwt.sign(
    {
      eventId,
      studentId,
      purpose: 'event_attendance'
    },
    secret,
    { expiresIn: QR_TOKEN_TTL_SECONDS }
  );
};

const buildAttendanceQrPayload = async (req, event, studentId) => {
  const eventId = event._id.toString();
  const token = buildAttendanceToken(eventId, studentId);
  const baseUrl = (process.env.ATTENDANCE_QR_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const scanUrl = `${baseUrl}/api/events/attendance/scan?token=${token}`;
  const qrCode = await QRCode.toDataURL(scanUrl, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 300
  });

  const nowMs = Date.now();
  let expiresAtMs = nowMs + QR_TOKEN_TTL_SECONDS * 1000;
  const graceDeadline = getQrGraceDeadline(event);
  if (graceDeadline) {
    expiresAtMs = Math.min(expiresAtMs, graceDeadline.getTime());
  }
  if (expiresAtMs <= nowMs) {
    const availabilityError = new Error('Attendance QR is no longer available for this event');
    availabilityError.status = 410;
    throw availabilityError;
  }

  return {
    message: 'Attendance QR generated',
    scanUrl,
    qrCode,
    expiresAt: new Date(expiresAtMs).toISOString()
  };
};

// CREATE EVENT - with notifications
export const createEvent = async (req, res) => {
  try {
  const { title, date, time, location, category, reward, description, speakers, maxStudents, minStudents, organizedBy } = req.body;

    const event = new Event({
      title,
      date,
      time,
      location,
      category,
      reward: Number(reward) || 0,
      description,
      speakers,
      maxStudents,
      minStudents,
      createdBy: req.user._id,
      organizedBy: organizedBy && organizedBy.trim() ? organizedBy : (req.user.first_name + ' ' + req.user.last_name)
    });

    await event.save();

    // 🔔 SEND NOTIFICATION TO ALL STUDENTS
    await notificationService.notifyNewEvent({
      _id: event._id,
      title: event.title,
      date: event.date,
      reward: event.reward,
      location: event.location,
      organizedBy: event.organizedBy
    });

    res.status(201).json({ message: "Event created successfully", event });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// JOIN EVENT - with notifications
export const joinEvent = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ error: "Event not found" });

    if (event.registeredStudents.includes(userId)) {
      return res.status(400).json({ error: "Already registered" });
    }

    if (event.maxStudents && event.registeredStudents.length >= event.maxStudents) {
      return res.status(400).json({ error: "Event registration is full" });
    }

    event.registeredStudents.push(userId);
    await event.save();

    // 🔔 SEND CONFIRMATION NOTIFICATION TO STUDENT
    await notificationService.createNotification(
      userId,
      'event_registration',
      '✅ Event Registration Confirmed!',
      `You have successfully registered for "${event.title}" on ${new Date(event.date).toLocaleDateString()}`,
      {
        eventId: event._id,
        eventTitle: event.title,
        eventDate: event.date,
        eventLocation: event.location,
        reward: event.reward
      }
    );

    // 🔔 SEND NOTIFICATION TO ADMINS ABOUT STUDENT JOINING EVENT
    const student = await User.findById(userId).select('first_name last_name');
    if (student) {
      // Get all admins
      const admins = await User.find({ 
        role: { $in: ['admin', 'superadmin'] }, 
        accountStatus: 'approved',
        adminStatus: 'active'
      }).select('_id');

      // Send notification to all admins
      for (const admin of admins) {
        await notificationService.createNotification(
          admin._id,
          'student_joined_event',
          '🎓 Student Joined Event!',
          `${student.first_name} ${student.last_name} joined "${event.title}"`,
          {
            eventId: event._id,
            eventTitle: event.title,
            studentName: `${student.first_name} ${student.last_name}`,
            studentId: userId,
            eventDate: event.date,
            eventLocation: event.location
          }
        );
      }
    }

    res.status(200).json({ message: "Successfully joined the event" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// FINALIZE EVENT (admin only, status must be completed)
export const finalizeEvent = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { finalizedBy } = req.body;
    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.status !== 'completed') {
      return res.status(400).json({ error: 'Event must be completed before finalizing.' });
    }
    if (event.finalized) {
      return res.status(400).json({ error: 'Event already finalized.' });
    }

    // Ensure all registered students are marked present or absent
    const registered = event.registeredStudents.map(id => id.toString());
    const attended = new Set(event.attendedStudents.map(id => id.toString()));
    const absent = new Set(event.absentStudents.map(id => id.toString()));
    const unmarked = registered.filter(id => !attended.has(id) && !absent.has(id));
    if (unmarked.length > 0) {
      return res.status(400).json({
        error: 'All registered students must be marked as present or absent before finalizing.',
        unmarkedStudentIds: unmarked
      });
    }

    event.finalized = true;
    event.finalizedBy = finalizedBy || null;
    await event.save();
    res.status(200).json({
      message: 'Event finalized.',
      finalizedBy: event.finalizedBy
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// MARK STUDENT ATTENDANCE (ADMIN ONLY)
export const markStudentAttendance = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { studentId, status, generateQr } = req.body; // status: 'attended' or 'absent'
    const shouldGenerateQr = generateQr === true || generateQr === 'true';

    if (!['superadmin', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only admins can manage attendance' });
    }

    if (!studentId) {
      return res.status(400).json({ error: 'studentId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ error: "Event not found" });
    }

    // Check if student is registered
    if (!event.registeredStudents.some(id => id.toString() === studentId)) {
      return res.status(400).json({ error: "Student is not registered for this event" });
    }

    if (shouldGenerateQr) {
      if (Array.isArray(event.qrIssuedStudents) && event.qrIssuedStudents.some(id => id.toString() === studentId)) {
      return res.status(409).json({ error: 'Attendance QR has already been issued for this student.' });
      }
      const eventEnd = getEventEndDate(event);
      if (eventEnd && Date.now() < eventEnd.getTime()) {
        return res.status(403).json({ error: 'Attendance QR codes are only available after the event ends' });
      }
      const graceDeadline = getQrGraceDeadline(event);
      if (graceDeadline && Date.now() > graceDeadline.getTime()) {
        return res.status(410).json({ error: 'Attendance QR is no longer available for this event' });
      }
      const qrPayload = await buildAttendanceQrPayload(req, event, studentId);
      if (!Array.isArray(event.qrIssuedStudents)) {
        event.qrIssuedStudents = [];
      }
      if (!event.qrIssuedStudents.some(id => id.toString() === studentId)) {
        event.qrIssuedStudents.push(studentId);
        await event.save();
      }
      return res.status(200).json(qrPayload);
    }

    if (!['attended', 'absent'].includes(status)) {
      return res.status(400).json({ error: "Invalid status. Must be 'attended' or 'absent'." });
    }

    const scannedViaQr = Array.isArray(event.qrScannedStudents) && event.qrScannedStudents.some(id => id.toString() === studentId);
    if (scannedViaQr && status !== 'attended') {
      return res.status(409).json({ error: 'Attendance was already recorded via QR scan and cannot be changed to absent.' });
    }

    // Remove student from both arrays first (to ensure exclusivity)
    event.attendedStudents = event.attendedStudents.filter(id => id.toString() !== studentId);
    event.absentStudents = event.absentStudents.filter(id => id.toString() !== studentId);

    // Add to the correct array
    if (status === 'attended') {
      if (!event.attendedStudents.some(id => id.toString() === studentId)) {
        event.attendedStudents.push(studentId);
      }
      if (scannedViaQr && !event.qrScannedStudents.some(id => id.toString() === studentId)) {
        event.qrScannedStudents.push(studentId);
      }
    } else {
      if (!event.absentStudents.some(id => id.toString() === studentId)) {
        event.absentStudents.push(studentId);
      }
    }

    await event.save();
    res.status(200).json({ message: `Student marked as ${status}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getJoinedCompletedEventsCount = async (req, res) => {
  try {
    const userId = req.user._id;

    const events = await Event.find({
      registeredStudents: userId,
      status: "completed",
    });

    res.status(200).json({ count: events.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const claimReward = async (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user._id;

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ error: "Event not found" });

    if (!event.finalized) {
      return res.status(400).json({ error: "Event is not finalized yet" });
    }

    if (!event.registeredStudents.map(id => id.toString()).includes(userId.toString())) {
      return res.status(400).json({ error: "You are not registered for this event" });
    }

    if (!event.attendedStudents.map(id => id.toString()).includes(userId.toString())) {
      return res.status(403).json({ error: "You are not marked present for this event and cannot claim the reward." });
    }

    if (event.claimedStudents.map(id => id.toString()).includes(userId.toString())) {
      return res.status(400).json({ error: "Reward already claimed" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const reward = Number(event.reward || 0);

    // Use helper to update balance & counters + history
    await applyBalanceGain(user, reward);

    const userIdStr = userId.toString();

    // mark claimed
    if (!event.claimedStudents.some(id => id.toString() === userIdStr)) {
      event.claimedStudents.push(userIdStr);
    }

    // track rewarded students for admin views
    if (!Array.isArray(event.rewardedStudents)) {
      event.rewardedStudents = [];
    }
    if (!event.rewardedStudents.some(id => id.toString() === userIdStr)) {
      event.rewardedStudents.push(userIdStr);
    }

    // mark completed if all registered claimed
    if (event.registeredStudents.length === event.claimedStudents.length) {
      event.status = "completed";
    }

    await event.save();

    res.status(200).json({
      message: "Reward claimed",
      newBalance: user.balance,
      eventStatus: event.status
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const markPastEventsCompleted = async () => {
  const now = new Date();

  const events = await Event.find({ status: { $ne: "completed" } });

  for (let event of events) {
    // Skip events without proper time
    if (!event.time || !event.time.end) continue;

    const eventEnd = new Date(event.date);
    const [endHourStr, endMinuteStr] = event.time.end.replace(/AM|PM/i, "").split(":");
    const endHour = Number(endHourStr);
    const endMinute = Number(endMinuteStr || 0);

    if (/PM/i.test(event.time.end) && endHour !== 12) eventEnd.setHours(endHour + 12);
    else eventEnd.setHours(endHour === 12 ? 0 : endHour);

    eventEnd.setMinutes(endMinute);

    if (now > eventEnd) {
      event.status = "completed";
      await event.save();
    }
  }
};

export const generateAttendanceQr = async (req, res) => {
  try {
    const { eventId, studentId } = req.params;
    const isAdmin = ['superadmin', 'admin'].includes(req.user.role);
    const isSelf = req.user._id?.toString() === studentId;
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ error: 'Not authorized to generate this QR code' });
    }

    if (!studentId) {
      return res.status(400).json({ error: 'studentId is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    if (!event.registeredStudents.some(id => id.toString() === studentId)) {
      return res.status(400).json({ error: 'Student is not registered for this event' });
    }

    if (Array.isArray(event.qrIssuedStudents) && event.qrIssuedStudents.some(id => id.toString() === studentId)) {
      return res.status(409).json({ error: 'Attendance QR has already been issued for this student.' });
    }

    const eventEnd = getEventEndDate(event);
    if (eventEnd && Date.now() < eventEnd.getTime()) {
      return res.status(403).json({ error: 'Attendance QR codes are only available after the event ends' });
    }

    const graceDeadline = getQrGraceDeadline(event);
    if (graceDeadline && Date.now() > graceDeadline.getTime()) {
      return res.status(410).json({ error: 'Attendance QR is no longer available for this event' });
    }

    const payload = await buildAttendanceQrPayload(req, event, studentId);
    if (!Array.isArray(event.qrIssuedStudents)) {
      event.qrIssuedStudents = [];
    }
    if (!event.qrIssuedStudents.some(id => id.toString() === studentId)) {
      event.qrIssuedStudents.push(studentId);
      await event.save();
    }
    return res.status(200).json(payload);
  } catch (err) {
    const status = err.status || (err.message?.includes('no longer available') ? 410 : 500);
    return res.status(status).json({ error: err.message });
  }
};

export const scanAttendanceQr = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ error: 'QR token is required' });
    }

    const secret = getAttendanceSecret();
    if (!secret) {
      return res.status(500).json({ error: 'Attendance QR secret not configured' });
    }

    const payload = jwt.verify(token, secret);

    if (!payload || payload.purpose !== 'event_attendance') {
      return res.status(400).json({ error: 'Invalid QR token' });
    }

    const { eventId, studentId } = payload;
    const event = await Event.findById(eventId);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    if (!event.registeredStudents.some(id => id.toString() === studentId)) {
      return res.status(400).json({ error: 'Student is not registered for this event' });
    }

    const graceDeadline = getQrGraceDeadline(event);
    if (graceDeadline && Date.now() > graceDeadline.getTime()) {
      if (req.accepts && req.accepts('html') && !req.xhr) {
        const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;padding:24px"><h1 style="color:#ef4444">QR Unavailable</h1><p>The QR code can no longer be used for this event.</p></body></html>`;
        return res.status(410).send(html);
      }
      return res.status(410).json({ error: 'Attendance QR is no longer available for this event' });
    }

    event.attendedStudents = event.attendedStudents.filter(id => id.toString() !== studentId);
    event.absentStudents = event.absentStudents.filter(id => id.toString() !== studentId);

    if (!event.attendedStudents.some(id => id.toString() === studentId)) {
      event.attendedStudents.push(studentId);
    }

    if (!event.qrScannedStudents) {
      event.qrScannedStudents = [];
    }
    if (!event.qrScannedStudents.some(id => id.toString() === studentId)) {
      event.qrScannedStudents.push(studentId);
    }

    await event.save();

    const student = await User.findById(studentId).select('first_name last_name');
    const studentName = student ? `${student.first_name} ${student.last_name}` : undefined;

    // If the request comes from a browser (camera scan) return a friendly HTML page
    if (req.accepts && req.accepts('html') && !req.xhr) {
      const html = `
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width,initial-scale=1" />
            <title>Attendance Recorded</title>
            <style>body{font-family:Arial,Helvetica,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;background:#f7fafc;margin:0} .card{background:#fff;padding:24px;border-radius:8px;box-shadow:0 6px 18px rgba(15,23,42,0.08);max-width:420px;text-align:center} h1{color:#10b981;margin:0 0 8px} p{color:#374151;margin:8px 0}</style>
          </head>
          <body>
            <div class="card">
              <h1>Attendance Recorded</h1>
              <p>${studentName ? `Thank you, ${studentName}.` : 'Thank you.'}</p>
              <p>Your attendance for event <strong>${eventId}</strong> has been recorded.</p>
              <p style="margin-top:12px;font-size:13px;color:#6b7280">You may close this page.</p>
            </div>
          </body>
        </html>
      `;
      return res.status(200).send(html);
    }

    return res.status(200).json({
      message: 'Attendance recorded successfully',
      eventId,
      studentId,
      studentName
    });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      if (req.accepts && req.accepts('html') && !req.xhr) {
        const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;padding:24px"><h1 style="color:#ef4444">QR Expired</h1><p>The QR code has expired.</p></body></html>`;
        return res.status(410).send(html);
      }
      return res.status(410).json({ error: 'QR code has expired' });
    }
    if (err.name === 'JsonWebTokenError') {
      if (req.accepts && req.accepts('html') && !req.xhr) {
        const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;padding:24px"><h1 style="color:#ef4444">Invalid QR</h1><p>The QR token is invalid.</p></body></html>`;
        return res.status(400).send(html);
      }
      return res.status(400).json({ error: 'Invalid QR token' });
    }
    return res.status(500).json({ error: err.message });
  }
};

// GET EVENT PARTICIPANTS
export const getEventParticipants = async (req, res) => {
  try {
    const { eventId } = req.params;

    // Find event + populate registeredStudents
    const event = await Event.findById(eventId)
      .populate("registeredStudents", "student_id first_name last_name course");

    if (!event) {
      return res.status(404).json({ error: "Event not found" });
    }

    res.status(200).json({
      eventId: event._id,
      title: event.title,
      participants: event.registeredStudents, // populated with student details
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get all events
export const getEvents = async (req, res) => {
  try {
    await markPastEventsCompleted();

    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = 9;
    const skip = (page - 1) * limit;

    // Determine sort order from query
    let sortOrder = { date: -1, createdAt: -1 };
    if (req.query.sort === "oldest") {
      sortOrder = { date: 1, createdAt: 1 };
    }

    // Build filter object
    let filter = {};
    if (req.query.status && req.query.status !== "all") {
      filter.status = req.query.status;
    }
    if (req.query.category && req.query.category !== "all") {
      filter.category = req.query.category;
    }
    if (req.query.finalized && req.query.finalized !== "all") {
      if (req.query.finalized === "finalized") filter.finalized = true;
      else if (req.query.finalized === "not_finalized") filter.finalized = false;
    }
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, "i");
      filter.$or = [
        { title: searchRegex },
        { location: searchRegex }
      ];
    }

    // First filter, then count, then paginate
    const totalEvents = await Event.countDocuments(filter);
    const events = await Event.find(filter)
      .sort(sortOrder)
      .skip(skip)
      .limit(limit);

    const mappedEvents = events.map(ev => {
      const obj = ev.toObject();
      obj.minRegistrations = typeof obj.minStudents === 'number' ? obj.minStudents : undefined;
      obj.maxRegistrations = typeof obj.maxStudents === 'number' ? obj.maxStudents : undefined;
      return obj;
    });

    res.json({
      events: mappedEvents,
      totalEvents,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(totalEvents / limit),
        hasNext: skip + mappedEvents.length < totalEvents,
        hasPrev: page > 1
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get a single event by ID
export const getEventById = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found" });
    res.json(event);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Update an event
export const updateEvent = async (req, res) => {
  try {
    // Ensure reward remains numeric if provided
    if (typeof req.body.reward !== 'undefined') {
      req.body.reward = Number(req.body.reward) || 0;
    }
    const event = await Event.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!event) return res.status(404).json({ message: "Event not found" });
    // 🔔 SEND UPDATE NOTIFICATION TO REGISTERED STUDENTS
    if (event.registeredStudents && event.registeredStudents.length > 0) {
      const registeredStudentIds = event.registeredStudents;
      await notificationService.createBulkNotifications(
        registeredStudentIds,
        'event_update',
        '📝 Event Update',
        `The event "${event.title}" has been updated. Please check the latest details.`,
        {
          eventId: event._id,
          eventTitle: event.title,
          eventDate: event.date,
          eventLocation: event.location
        }
      );
    }
    // Always return a JSON response, even if no changes
    return res.status(200).json({ message: "Event updated successfully", event });
  } catch (err) {
    // Always return JSON error
    return res.status(400).json({ error: err.message });
  }
};

// Delete an event
export const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found" });
    
    // 🔔 SEND CANCELLATION NOTIFICATION TO REGISTERED STUDENTS
    if (event.registeredStudents && event.registeredStudents.length > 0) {
      const registeredStudentIds = event.registeredStudents;
      
      await notificationService.createBulkNotifications(
        registeredStudentIds,
        'event_cancelled',
        '❌ Event Cancelled',
        `Unfortunately, the event "${event.title}" scheduled for ${new Date(event.date).toLocaleDateString()} has been cancelled.`,
        {
          eventId: event._id,
          eventTitle: event.title,
          eventDate: event.date,
          eventLocation: event.location
        }
      );
    }

    res.json({ message: "Event deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};