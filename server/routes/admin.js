const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const pool = require("../db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

// Get KPIs & Shift Lists from unified 'shifts' table and 'users'
router.get("/kpis", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const summaryQuery = `
      SELECT 
        COUNT(*) AS total_shifts,
        COALESCE(SUM(drove_km), 0) AS total_company_km,
        COALESCE(SUM(liters), 0) AS total_fuel_liters
      FROM shifts;
    `;
    const summaryResult = await pool.query(summaryQuery);

    const shiftsQuery = `
      SELECT s.*, s.date::text AS date, u.name AS employee_name 
      FROM shifts s 
      JOIN users u ON s.employee_id = u.id 
      ORDER BY s.date DESC, s.id DESC;
    `;
    const shiftsResult = await pool.query(shiftsQuery);

    res.json({
      success: true,
      companySummary: summaryResult.rows[0] || {
        total_company_km: 0,
        total_fuel_liters: 0,
      },
      shifts: shiftsResult.rows,
    });
  } catch (err) {
    console.error("KPI Route Error:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while fetching KPIs." });
  }
});

// Create User (System Role: 'admin' or 'employee')
router.post("/users", verifyToken, verifyAdmin, async (req, res) => {
  const { name, email, password, role = "employee" } = req.body;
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

// Edit Shift (Unified)
router.put("/shifts/:id", verifyToken, verifyAdmin, async (req, res) => {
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
    role_played,
  } = req.body;

  try {
    await pool.query(
      `UPDATE shifts 
       SET date = $1, 
           tour = $2, 
           kfz = $3, 
           shift_start = $4, 
           shift_end = $5, 
           abfahrt_km = $6, 
           ankunft_km = $7, 
           tanken_km = $8, 
           liters = $9, 
           bemerkung = $10,
           role_played = COALESCE($11, role_played)
       WHERE id = $12`,
      [
        date,
        tour,
        kfz,
        shift_start,
        shift_end,
        abfahrt_km || 0,
        ankunft_km || 0,
        tanken_km || 0,
        liters || 0,
        bemerkung,
        role_played,
        id,
      ],
    );

    res.json({ success: true, message: "Shift log updated successfully." });
  } catch (err) {
    console.error("Error updating shift:", err.message);
    res.status(500).json({
      success: false,
      error: "Server error while updating shift: " + err.message,
    });
  }
});

// Delete Shift
router.delete("/shifts/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM shifts WHERE id = $1", [req.params.id]);
    res.json({ success: true, message: "Shift log deleted successfully." });
  } catch (err) {
    console.error(err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while deleting shift." });
  }
});

// Get list of all users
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

// Attendance Summary
router.get(
  "/attendance-summary",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const usersRes = await pool.query(
        `SELECT id, name, role, COALESCE(annual_allowance, 30) AS "annualAllowance" FROM users`,
      );

      const currentYear = new Date().getFullYear().toString();

      const users = await Promise.all(
        usersRes.rows.map(async (u) => {
          const shiftsRes = await pool.query(
            `SELECT id, date::text as date, shift_start, shift_end, tour, kfz, 
                  COALESCE(abfahrt_km, 0) as abfahrt_km, 
                  COALESCE(ankunft_km, 0) as ankunft_km, 
                  COALESCE(drove_km, 0) as drove_km, 
                  COALESCE(tanken_km, 0) as tanken_km, 
                  COALESCE(liters, 0) as liters, 
                  bemerkung, shift_type, approval_status, role_played 
           FROM shifts WHERE employee_id = $1 ORDER BY date DESC`,
            [u.id],
          );
          const allShifts = shiftsRes.rows;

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
            role: u.role,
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

// Pending Leaves
router.get("/pending-leaves", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const leavesRes = await pool.query(
      `SELECT s.id, s.date, s.shift_type, s.bemerkung, s.approval_status, u.name AS "userName", s.role_played AS role
       FROM shifts s
       JOIN users u ON s.employee_id = u.id
       WHERE s.approval_status = 'pending' AND s.shift_type IN ('urlaub', 'krank')
       ORDER BY s.date ASC`,
    );
    res.json({ success: true, pendingRequests: leavesRes.rows });
  } catch (err) {
    console.error("Error fetching pending leaves:", err);
    res
      .status(500)
      .json({ success: false, error: "Failed to load pending requests." });
  }
});

// Approve/Reject Leave
router.patch("/approve-leave", verifyToken, verifyAdmin, async (req, res) => {
  const { shiftId, ids, status } = req.body;
  if (!shiftId || !["approved", "rejected"].includes(status)) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid parameter payload." });
  }
  try {
    const targetIds = Array.isArray(ids) && ids.length > 0 ? ids : [shiftId];
    await pool.query(
      `UPDATE shifts SET approval_status = $1 WHERE id = ANY($2::int[])`,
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

router.get("/vehicle-damages", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.id, s.kfz, s.date::text as date, s.damage_notes, s.damage_photo_url, s.created_at, s.role_played, u.name as driver_name
       FROM shifts s
       LEFT JOIN users u ON s.employee_id = u.id
       WHERE s.has_damage = true
       ORDER BY s.created_at DESC`,
    );
    res.json({ success: true, damages: result.rows });
  } catch (err) {
    console.error("Error fetching vehicle damages:", err);
    res
      .status(500)
      .json({ success: false, error: "Server error fetching damage reports." });
  }
});

module.exports = router;
