const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const pool = require("../db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

// Get KPIs & Shift Lists (inkl. inspection_data falls vorhanden)
router.get("/kpis", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const summaryQuery = `
      SELECT 
        COUNT(*) AS total_shifts,
        COALESCE(SUM(drove_km), 0) AS total_company_km,
        (SELECT COALESCE(SUM(liters), 0) FROM fuel_logs) AS total_fuel_liters
      FROM shifts;
    `;
    const summaryResult = await pool.query(summaryQuery);

    const shiftsQuery = `
      SELECT s.*, s.date::text AS date, u.name AS employee_name, fl.liters, fl.cost AS fuel_cost,
             s.inspection_data
      FROM shifts s 
      JOIN users u ON s.employee_id = u.id 
      LEFT JOIN fuel_logs fl ON fl.shift_id = s.id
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

// Create User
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

// Edit Shift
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
    fuel_cost,
    bemerkung,
    role_played,
  } = req.body;

  try {
    const startKm = parseInt(abfahrt_km, 10) || 0;
    const endKm = parseInt(ankunft_km, 10) || 0;
    const droveKm = endKm >= startKm ? endKm - startKm : 0;

    await pool.query(
      `UPDATE shifts 
       SET date = $1, tour = $2, kfz = $3, shift_start = $4, shift_end = $5, 
           abfahrt_km = $6, ankunft_km = $7, drove_km = $8, bemerkung = $9,
           role_played = COALESCE($10, role_played)
       WHERE id = $11`,
      [
        date,
        tour,
        kfz,
        shift_start,
        shift_end,
        startKm,
        endKm,
        droveKm,
        bemerkung,
        role_played,
        id,
      ],
    );

    const checkFuel = await pool.query(
      `SELECT id FROM fuel_logs WHERE shift_id = $1`,
      [id],
    );
    if (checkFuel.rows.length > 0) {
      await pool.query(
        `UPDATE fuel_logs SET tanken_km = $1, liters = $2, cost = $3, kfz = $4, date = $5 WHERE shift_id = $6`,
        [tanken_km || 0, liters || 0, fuel_cost || 0, kfz, date, id],
      );
    } else if (
      (liters && liters > 0) ||
      (tanken_km && tanken_km > 0) ||
      (fuel_cost && fuel_cost > 0)
    ) {
      const shiftRes = await pool.query(
        `SELECT employee_id FROM shifts WHERE id = $1`,
        [id],
      );
      if (shiftRes.rows.length > 0) {
        await pool.query(
          `INSERT INTO fuel_logs (shift_id, employee_id, kfz, date, tanken_km, liters, cost) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            id,
            shiftRes.rows[0].employee_id,
            kfz,
            date,
            tanken_km || 0,
            liters || 0,
            fuel_cost || 0,
          ],
        );
      }
    }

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
                  COALESCE(abfahrt_km, 0) as abfahrt_km, COALESCE(ankunft_km, 0) as ankunft_km, 
                  COALESCE(drove_km, 0) as drove_km, bemerkung, shift_type, approval_status, role_played, inspection_data 
           FROM shifts WHERE employee_id = $1`,
            [u.id],
          );

          const vacationsRes = await pool.query(
            `SELECT id, date::text as date, COALESCE(approval_status, status, 'approved') AS approval_status, bemerkung, 'urlaub' AS shift_type FROM vacations WHERE employee_id = $1`,
            [u.id],
          );

          const sickRes = await pool.query(
            `SELECT id, date::text as date, COALESCE(approval_status, status, 'approved') AS approval_status, bemerkung, 'krank' AS shift_type FROM sick_leaves WHERE employee_id = $1`,
            [u.id],
          );

          const allShifts = [
            ...shiftsRes.rows,
            ...vacationsRes.rows,
            ...sickRes.rows,
          ].sort((a, b) => new Date(b.date) - new Date(a.date));

          const takenYearlyHolidays = vacationsRes.rows.filter((v) => {
            if (!v.date) return false;
            return (
              v.date.startsWith(currentYear) &&
              (v.approval_status === "approved" || !v.approval_status)
            );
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
    const vacationsPending = await pool.query(
      `SELECT v.id, v.date, 'urlaub' AS shift_type, v.bemerkung, COALESCE(v.approval_status, v.status, 'pending') AS approval_status, u.name AS "userName", 'driver' AS role, 'vacations' AS source_table
       FROM vacations v JOIN users u ON v.employee_id = u.id WHERE COALESCE(v.approval_status, v.status) = 'pending'`,
    );

    const sickPending = await pool.query(
      `SELECT s.id, s.date, 'krank' AS shift_type, s.bemerkung, COALESCE(s.approval_status, s.status, 'pending') AS approval_status, u.name AS "userName", 'driver' AS role, 'sick_leaves' AS source_table
       FROM sick_leaves s JOIN users u ON s.employee_id = u.id WHERE COALESCE(s.approval_status, s.status) = 'pending'`,
    );

    const pendingRequests = [
      ...vacationsPending.rows,
      ...sickPending.rows,
    ].sort((a, b) => new Date(a.date) - new Date(b.date));

    res.json({ success: true, pendingRequests });
  } catch (err) {
    console.error("Error fetching pending leaves:", err);
    res
      .status(500)
      .json({ success: false, error: "Failed to load pending requests." });
  }
});

// Approve/Reject Leave
router.patch("/approve-leave", verifyToken, verifyAdmin, async (req, res) => {
  const { shiftId, ids, status, table = "vacations" } = req.body;
  if (
    (!shiftId && (!ids || ids.length === 0)) ||
    !["approved", "rejected"].includes(status)
  ) {
    return res
      .status(400)
      .json({ success: false, error: "Invalid parameter payload." });
  }
  try {
    const targetIds = Array.isArray(ids) && ids.length > 0 ? ids : [shiftId];
    const targetTable = table === "sick_leaves" ? "sick_leaves" : "vacations";

    await pool.query(
      `UPDATE ${targetTable} SET approval_status = $1 WHERE id = ANY($2::int[])`,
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
    const inspectionTableCheck = await pool.query(
      `SELECT EXISTS (
         SELECT FROM information_schema.tables 
         WHERE table_name = 'vehicle_inspections'
       );`,
    );

    let vehicleInspections = [];
    if (inspectionTableCheck.rows[0].exists) {
      // Alle relevanten Checklisten-Spalten und Schäden auslesen
      const result = await pool.query(
        `SELECT vi.id, vi.kfz, vi.date::text as date, vi.damage_notes, vi.damage_photo_url, 
                vi.created_at, vi.has_damage, vi.cleanliness_ok, vi.lights_ok, vi.fluids_ok, vi.tires_ok,
                u.name as driver_name
         FROM vehicle_inspections vi
         LEFT JOIN users u ON vi.employee_id = u.id
         ORDER BY vi.created_at DESC`,
      );
      vehicleInspections = result.rows;
    }

    const shiftInspections = await pool.query(
      `SELECT s.id, s.kfz, s.date::text as date, s.inspection_data, u.name as driver_name, s.created_at
       FROM shifts s
       LEFT JOIN users u ON s.employee_id = u.id
       WHERE s.inspection_data IS NOT NULL`,
    );

    res.json({
      success: true,
      damages: vehicleInspections.filter((d) => d.has_damage === true),
      vehicleInspections: vehicleInspections, // Wichtig: Rohdaten für die Mängelprüfung
      shiftInspections: shiftInspections.rows,
    });
  } catch (err) {
    console.error("Error fetching vehicle damages:", err);
    res
      .status(500)
      .json({ success: false, error: "Server error fetching damage reports." });
  }
});

module.exports = router;
