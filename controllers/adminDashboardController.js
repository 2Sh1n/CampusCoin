import Event from '../models/Event.js';
import User from '../models/User.js';
import ExcelJS from 'exceljs';

export const getAnalytics = async (req, res) => {
    // --- Attendance by category (for bar chart) ---
    // Aggregate finalized events, group by category, sum attendedStudents
    const attendanceByCategoryAgg = await Event.aggregate([
      { $match: { finalized: true } },
      { $group: {
        _id: '$category',
        totalAttendance: { $sum: { $size: { $ifNull: ['$attendedStudents', []] } } },
        eventCount: { $sum: 1 }
      } },
      { $sort: { totalAttendance: -1 } }
    ]);
    const attendanceByCategory = attendanceByCategoryAgg.map(cat => ({
      category: cat._id,
      totalAttendance: cat.totalAttendance,
      eventCount: cat.eventCount
    }));

    // --- Events and attendance over time (for line chart) ---
    // Get all events for event count, and finalized events for attendance
    const allEvents = await Event.find({}).sort({ date: 1 }).select('date finalized attendedStudents').lean();
    // Group by date (YYYY-MM-DD)
    const timelineMap = new Map();
    allEvents.forEach(ev => {
      const dateKey = ev.date.toISOString().split('T')[0];
      if (!timelineMap.has(dateKey)) {
        timelineMap.set(dateKey, { date: ev.date, eventCount: 0, attendance: 0 });
      }
      const entry = timelineMap.get(dateKey);
      entry.eventCount += 1;
      if (ev.finalized && Array.isArray(ev.attendedStudents)) {
        entry.attendance += ev.attendedStudents.length;
      }
    });
    const eventAttendanceTimeline = Array.from(timelineMap.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
    // Attendance summary for 5 most recent finalized events
    const recentEvents = await Event.find({ finalized: true })
      .sort({ date: -1 })
      .limit(5)
      .lean();

    let totalAttended = 0;
    let totalPossible = 0;
    recentEvents.forEach(ev => {
      // Use attendedStudents array length for attended
      totalAttended += Array.isArray(ev.attendedStudents) ? ev.attendedStudents.length : 0;
      // Use registeredStudents array length for possible (or maxStudents if you prefer)
      totalPossible += Array.isArray(ev.registeredStudents) ? ev.registeredStudents.length : 0;
    });
    // Fallback: if no registeredStudents, use maxStudents
    if (totalPossible === 0) {
      totalPossible = recentEvents.reduce((sum, ev) => sum + (ev.maxStudents || 0), 0);
    }
  try {
    // Total events
    const totalEvents = await Event.countDocuments();
    // Total students
    const totalStudents = await User.countDocuments({ role: 'student' });
    // Total campuscoin balance (sum of all users' balances)
    const balanceAgg = await User.aggregate([
      { $group: { _id: null, total: { $sum: '$balance' } } }
    ]);
    const totalCampusCoin = balanceAgg[0]?.total || 0;

    // Count of active (upcoming) events
    const activeEvents = await Event.countDocuments({ status: 'upcoming' });

    // Count of verified students
    const verifiedStudents = await User.countDocuments({ role: 'student', isVerified: true });

    res.json({
      totalEvents,
      totalStudents,
      totalCampusCoin,
      activeEvents,
      verifiedStudents,
      attendanceSummary: {
        totalAttended,
        totalPossible
      },
      attendanceByCategory,
      eventAttendanceTimeline
    });
  } catch (err) {
    console.error('Error in getAnalytics:', err);
    res.status(500).json({ error: 'Failed to fetch analytics', details: err.message });
  }
};



export const exportEventsExcel = async (req, res) => {
  try {
    // Fetch events and populate registeredStudents with names and emails
    const events = await Event.find({ status: { $in: ['upcoming', 'completed'] } })
      .populate('registeredStudents', 'firstName lastName email')
      .sort({ date: 1 })
      .lean();

    // Create workbook and worksheet
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Events');

    // Define columns
    worksheet.columns = [
      { header: 'Title', key: 'title', width: 30 },
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Start Time', key: 'start', width: 12 },
      { header: 'End Time', key: 'end', width: 12 },
      { header: 'Location', key: 'location', width: 25 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Reward', key: 'reward', width: 10 },
      { header: 'Max Students', key: 'maxStudents', width: 12 },
      { header: 'Registered Count', key: 'registeredCount', width: 16 },
      { header: 'Registered Students', key: 'registeredStudents', width: 50 }, // student names
      { header: 'Attended Count', key: 'attendedCount', width: 14 },
      { header: 'Finalized', key: 'finalized', width: 10 },
      { header: 'Organized By', key: 'organizedBy', width: 22 }
    ];

    // Add rows
    events.forEach(ev => {
      const registeredList = Array.isArray(ev.registeredStudents)
        ? ev.registeredStudents.map(stu =>
            `${stu.firstName || ''} ${stu.lastName || ''} (${stu.email || ''})`.trim()
          ).join(', ')
        : '';

      worksheet.addRow({
        title: ev.title,
        date: ev.date ? new Date(ev.date).toISOString().split('T')[0] : '',
        start: ev.time?.start || '',
        end: ev.time?.end || '',
        location: ev.location || '',
        category: ev.category || '',
        status: ev.status || '',
        reward: ev.reward ?? 0,
        maxStudents: ev.maxStudents ?? '',
        registeredCount: Array.isArray(ev.registeredStudents) ? ev.registeredStudents.length : 0,
        registeredStudents: registeredList,
        attendedCount: Array.isArray(ev.attendedStudents) ? ev.attendedStudents.length : 0,
        finalized: ev.finalized ? 'Yes' : 'No',
        organizedBy: ev.organizedBy || ''
      });
    });

    worksheet.autoFilter = {
      from: 'A1',
      to: 'N1'
    };

    // Prepare response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="events_export.xlsx"');

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Error exporting events to Excel:', err);
    res.status(500).json({ error: 'Failed to export events', details: err.message });
  }
};

