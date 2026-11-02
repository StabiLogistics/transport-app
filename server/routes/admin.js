const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const pool = require("../db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");
const nodemailer = require("nodemailer");

// Get KPIs & Shift Lists
router.get("/kpis", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const summaryQuery = `
      SELECT 
        (SELECT COUNT(*) FROM driver_shifts) + (SELECT COUNT(*) FROM codriver_shifts) AS total_shifts,
        COALESCE(SUM(driver_shifts.drove_km), 0) AS total_company_km,
        COALESCE(SUM(driver_shifts.liters), 0) AS total_fuel_liters
      FROM driver_shifts;
    `;
    const summaryResult = await pool.query(summaryQuery);

    const driverShiftsQuery = `
      SELECT ds.*, ds.date::text AS date, u.name AS driver_name 
      FROM driver_shifts ds 
      JOIN users u ON ds.driver_id = u.id 
      ORDER BY ds.date DESC, ds.id DESC;
    `;
    const driverShiftsResult = await pool.query(driverShiftsQuery);

    const codriverShiftsQuery = `
      SELECT cs.*, cs.date::text AS date, u.name AS codriver_name 
      FROM codriver_shifts cs 
      JOIN users u ON cs.codriver_id = u.id 
      ORDER BY cs.date DESC, cs.id DESC;
    `;
    const codriverShiftsResult = await pool.query(codriverShiftsQuery);

    res.json({
      success: true,
      companySummary: summaryResult.rows[0] || {
        total_company_km: 0,
        total_fuel_liters: 0,
      },
      driverShifts: driverShiftsResult.rows,
      coDriverShifts: codriverShiftsResult.rows,
    });
  } catch (err) {
    console.error("KPI Route Error:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while fetching KPIs." });
  }
});
// Create User
router.post("/users", verifyToken, verifyAdmin, async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    const existing = await pool.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: "A user with this email already exists.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role",
      [name, email, hashedPassword, role],
    );

    res.json({ success: true, user: newUser.rows[0] });
  } catch (err) {
    console.error(err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while creating user." });
  }
});

// Reset User Password
router.put(
  "/users/:id/reset-password",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { id } = req.params;
    const { newPassword } = req.body;
    try {
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
        hashedPassword,
        id,
      ]);
      res.json({ success: true, message: "Password reset successfully." });
    } catch (err) {
      console.error(err.message);
      res.status(500).json({
        success: false,
        error: "Server error while resetting password.",
      });
    }
  },
);

// Edit Driver Shift
router.put("/driver-shifts/:id", verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const {
    date,
    tour,
    kfz,
    shift_start,
    shift_end,
    abfahrt_km,
    ankunft_km,
    tanken_km,
    liters,
    bemerkung,
  } = req.body;

  try {
    // Note: drove_km is omitted because PostgreSQL automatically calculates it STORED
    await pool.query(
      `UPDATE driver_shifts 
       SET date = $1, 
           tour = $2, 
           kfz = $3, 
           shift_start = $4, 
           shift_end = $5, 
           abfahrt_km = $6, 
           ankunft_km = $7, 
           tanken_km = $8, 
           liters = $9, 
           bemerkung = $10 
       WHERE id = $11`,
      [
        date,
        tour,
        kfz,
        shift_start,
        shift_end,
        abfahrt_km,
        ankunft_km,
        tanken_km,
        liters,
        bemerkung,
        id,
      ],
    );

    res.json({
      success: true,
      message: "Driver shift log updated successfully.",
    });
  } catch (err) {
    console.error("Error updating driver shift:", err.message);
    res.status(500).json({
      success: false,
      error: "Server error while updating shift: " + err.message,
    });
  }
});

// Delete Driver Shift
router.delete(
  "/driver-shifts/:id",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      await pool.query("DELETE FROM driver_shifts WHERE id = $1", [
        req.params.id,
      ]);
      res.json({ success: true, message: "Driver shift log deleted." });
    } catch (err) {
      console.error(err.message);
      res
        .status(500)
        .json({ success: false, error: "Server error while deleting shift." });
    }
  },
);

// Edit Co-Driver Shift
router.put(
  "/codriver-shifts/:id",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { id } = req.params;
    const { date, tour, kfz, shift_start, shift_end, bemerkung } = req.body;
    try {
      await pool.query(
        `UPDATE codriver_shifts 
       SET date = $1, tour = $2, kfz = $3, shift_start = $4, shift_end = $5, bemerkung = $6 
       WHERE id = $7`,
        [date, tour, kfz, shift_start, shift_end, bemerkung, id],
      );
      res.json({
        success: true,
        message: "Co-driver shift log updated successfully.",
      });
    } catch (err) {
      console.error(err.message);
      res
        .status(500)
        .json({ success: false, error: "Server error while updating shift." });
    }
  },
);

// Delete Co-Driver Shift
router.delete(
  "/codriver-shifts/:id",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      await pool.query("DELETE FROM codriver_shifts WHERE id = $1", [
        req.params.id,
      ]);
      res.json({ success: true, message: "Co-driver shift log deleted." });
    } catch (err) {
      console.error(err.message);
      res
        .status(500)
        .json({ success: false, error: "Server error while deleting shift." });
    }
  },
);

// Get list of all users (Admin only)
router.get("/users", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, email, role, created_at FROM users ORDER BY id DESC",
    );
    res.json({ success: true, users: result.rows });
  } catch (err) {
    console.error("Error fetching users:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while fetching users." });
  }
});

// GET /api/admin/attendance-summary
router.get(
  "/attendance-summary",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const usersRes = await pool.query(
        `SELECT id, name, role, COALESCE(annual_allowance, 30) AS "annualAllowance"
         FROM users WHERE role IN ('fahrer', 'coDriver', 'beifahrer', 'driver', 'codriver')`,
      );

      const currentYear = new Date().getFullYear().toString();

      const users = await Promise.all(
        usersRes.rows.map(async (u) => {
          const isDriver = u.role === "fahrer" || u.role === "driver";
          const tableName = isDriver ? "driver_shifts" : "codriver_shifts";
          const idCol = isDriver ? "driver_id" : "codriver_id";

          // Select kilometer and fuel metrics safely for drivers and co-drivers
          const shiftQuery = isDriver
            ? `SELECT id, date::text as date, shift_start, shift_end, tour, kfz, 
                      COALESCE(abfahrt_km, 0) as abfahrt_km, 
                      COALESCE(ankunft_km, 0) as ankunft_km, 
                      COALESCE(drove_km, 0) as drove_km, 
                      COALESCE(tanken_km, 0) as tanken_km, 
                      COALESCE(liters, 0) as liters, 
                      bemerkung, shift_type, approval_status 
               FROM driver_shifts WHERE driver_id = $1 ORDER BY date DESC`
            : `SELECT id, date::text as date, shift_start, shift_end, tour, kfz, 
                      0 as abfahrt_km, 0 as ankunft_km, 0 as drove_km, 0 as tanken_km, 0 as liters,
                      bemerkung, shift_type, approval_status 
               FROM codriver_shifts WHERE codriver_id = $1 ORDER BY date DESC`;

          const shiftsRes = await pool.query(shiftQuery, [u.id]);
          const allShifts = shiftsRes.rows;

          // Count ONLY APPROVED holidays for annual allowance deduction
          const takenYearlyHolidays = allShifts.filter((s) => {
            if (!s.date) return false;
            const dateStr = String(s.date);
            const remark = (s.bemerkung || "").toLowerCase();
            const isHoliday =
              s.shift_type === "urlaub" ||
              s.tour === "Urlaub" ||
              remark.includes("urlaub");
            const isApproved =
              s.approval_status === "approved" || !s.approval_status;

            return dateStr.startsWith(currentYear) && isHoliday && isApproved;
          }).length;

          const annualAllowance = parseInt(u.annualAllowance, 10) || 30;

          return {
            id: u.id,
            name: u.name,
            role: isDriver ? "Fahrer" : "Co-Driver",
            annualAllowance,
            takenYearlyHolidays,
            remainingHolidays: Math.max(
              0,
              annualAllowance - takenYearlyHolidays,
            ),
            allShifts,
          };
        }),
      );

      res.json({ success: true, users });
    } catch (err) {
      console.error("Error fetching attendance summary:", err);
      res
        .status(500)
        .json({ success: false, error: "Server error loading attendance." });
    }
  },
);

// Route to share attendance summary report via email
router.post(
  "/share-attendance-report",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { recipientEmail, period, selectedMonth, summaryData } = req.body;

    if (!recipientEmail || !summaryData) {
      return res.status(400).json({
        success: false,
        error: "Recipient email and report data are required.",
      });
    }

    try {
      // Configure NodeMailer transporter (using SMTP environment variables or ethereal test account)
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: process.env.SMTP_PORT || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      // Build HTML Table for the Email
      const tableRows = summaryData
        .map(
          (u) => `
        <tr>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.name}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.role}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.shifts}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.takenHolidays}</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.yearlyTaken} / ${u.remainingHolidays} days left</td>
          <td style="padding: 8px; border: 1px solid #ddd;">${u.sickDays}</td>
        </tr>
      `,
        )
        .join("");

      const mailOptions = {
        from: `"Fleet Management" <${process.env.SMTP_USER || "noreply@fleet.com"}>`,
        to: recipientEmail,
        subject: `Staff Attendance & Leave Report (${period === "month" ? selectedMonth : "Yearly"})`,
        html: `
        <h2>Fleet Staff Attendance & Leave Report</h2>
        <p><strong>Period:</strong> ${period === "month" ? selectedMonth : "Full Year"}</p>
        <table style="width: 100%; border-collapse: collapse; font-family: Arial, sans-serif;">
          <thead>
            <tr style="background-color: #f2f2f2;">
              <th style="padding: 8px; border: 1px solid #ddd;">Staff Member</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Role</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Worked Shifts</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Holidays (${period})</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Yearly Used / Left</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Sick Days</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      `,
      };

      await transporter.sendMail(mailOptions);
      res.json({
        success: true,
        message: "Attendance report emailed successfully!",
      });
    } catch (err) {
      console.error("Error sending email report:", err);
      res
        .status(500)
        .json({ success: false, error: "Failed to send email report." });
    }
  },
);

// Helper for grouping contiguous dates
const groupConsecutiveLeaves = (shifts) => {
  if (!shifts.length) return [];
  const map = {};

  shifts.forEach((s) => {
    let rawDate =
      s.date instanceof Date
        ? s.date.toISOString().split("T")[0]
        : String(s.date).split("T")[0];
    const key = `${s.userName}_${s.role}_${s.shift_type}_${s.bemerkung || ""}`;

    if (!map[key]) {
      map[key] = {
        ids: [s.id],
        userName: s.userName,
        role: s.role,
        shift_type: s.shift_type,
        bemerkung: s.bemerkung,
        approval_status: s.approval_status,
        dates: [rawDate],
      };
    } else {
      map[key].ids.push(s.id);
      map[key].dates.push(rawDate);
    }
  });

  return Object.values(map).map((group) => {
    const sortedDates = group.dates.sort();
    const startDate = sortedDates[0];
    const endDate = sortedDates[sortedDates.length - 1];

    return {
      id: group.ids[0],
      ids: group.ids,
      userName: group.userName,
      role: group.role,
      shift_type: group.shift_type,
      bemerkung: group.bemerkung,
      approval_status: group.approval_status,
      startDate,
      endDate,
      totalDays: sortedDates.length,
      dateDisplay:
        startDate === endDate ? startDate : `${startDate} to ${endDate}`,
    };
  });
};

// GET /api/admin/pending-leaves
router.get("/pending-leaves", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const driverLeaves = await pool.query(
      `SELECT ds.id, ds.date, ds.shift_type, ds.bemerkung, ds.approval_status, u.name AS "userName", 'Fahrer' AS role
       FROM driver_shifts ds
       JOIN users u ON ds.driver_id = u.id
       WHERE ds.approval_status = 'pending'
       ORDER BY ds.date ASC`,
    );

    const codriverLeaves = await pool.query(
      `SELECT cs.id, cs.date, cs.shift_type, cs.bemerkung, cs.approval_status, u.name AS "userName", 'Co-Driver' AS role
       FROM codriver_shifts cs
       JOIN users u ON cs.codriver_id = u.id
       WHERE cs.approval_status = 'pending'
       ORDER BY cs.date ASC`,
    );

    const rawPending = [...driverLeaves.rows, ...codriverLeaves.rows];
    res.json({
      success: true,
      pendingRequests: groupConsecutiveLeaves(rawPending),
    });
  } catch (err) {
    console.error("Error fetching pending leaves:", err);
    res
      .status(500)
      .json({ success: false, error: "Failed to load pending requests." });
  }
});

// PATCH /api/admin/approve-leave
router.patch("/approve-leave", verifyToken, verifyAdmin, async (req, res) => {
  const { shiftId, ids, role, status } = req.body;

  if (!shiftId || !role || !["approved", "rejected"].includes(status)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid parameter payload." });
  }

  const isDriver = role === "Fahrer" || role === "driver" || role === "fahrer";
  const tableName = isDriver ? "driver_shifts" : "codriver_shifts";

  try {
    const targetIds = Array.isArray(ids) && ids.length > 0 ? ids : [shiftId];

    await pool.query(
      `UPDATE ${tableName} SET approval_status = $1 WHERE id = ANY($2::int[])`,
      [status, targetIds],
    );

    return res.json({
      success: true,
      message: `Leave status updated to ${status}.`,
    });
  } catch (err) {
    console.error("Error updating approval status:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to update leave approval status.",
    });
  }
});

router.get(
  "/admin/vehicle-damages",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT 
        v.id, 
        v.kfz, 
        v.date::text as date, 
        v.damage_notes, 
        v.damage_photo_url, 
        v.created_at,
        u.name as driver_name
       FROM vehicle_inspections v
       LEFT JOIN users u ON v.driver_id = u.id
       WHERE v.has_damage = true
       ORDER BY v.created_at DESC`,
      );

      res.json({ success: true, damages: result.rows });
    } catch (err) {
      console.error("Error fetching vehicle damages:", err);
      res.status(500).json({
        success: false,
        error: "Server error fetching damage reports.",
      });
    }
  },
);

module.exports = router;
