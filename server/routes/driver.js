const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");

// Ensure price_per_liter column exists on fuel_logs
const ensureFuelPricePerLiterColumn = async () => {
  try {
    await pool.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT FROM information_schema.tables WHERE table_name = 'fuel_logs'
        ) THEN
          ALTER TABLE fuel_logs ADD COLUMN IF NOT EXISTS price_per_liter NUMERIC(10, 3) DEFAULT 0;
        END IF;
      END $$;
    `);
  } catch (err) {
    console.warn("Could not ensure price_per_liter column:", err.message);
  }
};

async function getLeaveStats(userId) {
  await ensureFuelPricePerLiterColumn();
  const currentYear = new Date().getFullYear();

  const userRes = await pool.query(
    `SELECT COALESCE(annual_allowance, 30) AS allowance FROM users WHERE id = $1`,
    [userId],
  );
  const allowance = userRes.rows[0]?.allowance || 30;

  const shiftsRes = await pool.query(
    `SELECT s.id, s.date::text as date, s.shift_start, s.shift_end, s.tour, s.kfz, 
            COALESCE(s.abfahrt_km, 0) as abfahrt_km, COALESCE(s.ankunft_km, 0) as ankunft_km, 
            COALESCE(s.drove_km, 0) as drove_km, s.bemerkung, s.shift_type, s.approval_status, s.role_played,
            COALESCE(fl.tanken_km, 0) AS tanken_km,
            COALESCE(fl.liters, 0) AS liters,
            COALESCE(fl.cost, 0) AS fuel_cost,
            COALESCE(fl.price_per_liter, 0) AS price_per_liter
     FROM shifts s
     LEFT JOIN fuel_logs fl ON fl.shift_id = s.id
     WHERE s.employee_id = $1`,
    [userId],
  );

  const vacationsRes = await pool.query(
    `SELECT id, date::text as date, COALESCE(approval_status, status, 'approved') AS approval_status, bemerkung, 'urlaub' AS shift_type FROM vacations WHERE employee_id = $1`,
    [userId],
  );

  const sickRes = await pool.query(
    `SELECT id, date::text as date, COALESCE(approval_status, status, 'approved') AS approval_status, bemerkung, 'krank' AS shift_type FROM sick_leaves WHERE employee_id = $1`,
    [userId],
  );

  const allShifts = [
    ...shiftsRes.rows,
    ...vacationsRes.rows,
    ...sickRes.rows,
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  const yearlyRecords = allShifts.filter(
    (s) => s.date && new Date(s.date).getFullYear() === currentYear,
  );

  const takenYearlyHolidays = yearlyRecords.filter(
    (s) =>
      s.shift_type === "urlaub" &&
      (s.approval_status === "approved" || !s.approval_status),
  ).length;

  const yearlySickDays = yearlyRecords.filter(
    (s) => s.shift_type === "krank",
  ).length;

  return {
    success: true,
    currentYear,
    annualAllowance: allowance,
    takenYearlyHolidays,
    remainingHolidays: Math.max(0, allowance - takenYearlyHolidays),
    yearlySickDays,
    shifts: allShifts,
  };
}

router.get("/leave-stats", verifyToken, async (req, res) => {
  try {
    const stats = await getLeaveStats(req.user.id);
    res.json(stats);
  } catch (err) {
    console.error("Error fetching leave stats:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to load leave stats." });
  }
});

// Submit Shift / Leave / Refueling (Driver & Co-Driver) with mandatory tanken_km when refueled
router.post("/shifts", verifyToken, async (req, res) => {
  const {
    date,
    end_date,
    shift_start,
    shift_end,
    tour,
    kfz,
    abfahrt_km,
    ankunft_km,
    tanken_km,
    liters,
    fuel_cost,
    bemerkung,
    shift_type = "regulär",
    role_played = "driver",
    inspection_data = null,
  } = req.body;

  try {
    await ensureFuelPricePerLiterColumn();

    if (shift_type === "urlaub" || shift_type === "krank") {
      const targetTable = shift_type === "urlaub" ? "vacations" : "sick_leaves";
      const start = date;
      const end = end_date && end_date >= start ? end_date : start;

      let curr = new Date(start);
      const endObj = new Date(end);
      while (curr <= endObj) {
        const ymd = curr.toISOString().slice(0, 10);
        await pool.query(
          `INSERT INTO ${targetTable} (employee_id, date, bemerkung, approval_status)
           VALUES ($1, $2, $3, 'pending')`,
          [req.user.id, ymd, bemerkung || ""],
        );
        curr.setDate(curr.getDate() + 1);
      }

      return res.json({
        success: true,
        message: "Leave request submitted successfully.",
      });
    }

    const parsedLiters = parseFloat(liters) || 0;
    const parsedCost = parseFloat(fuel_cost) || 0;
    const parsedTankenKm = parseInt(tanken_km, 10) || 0;

    if ((parsedLiters > 0 || parsedCost > 0) && parsedTankenKm <= 0) {
      return res.status(400).json({
        success: false,
        error: "Tanken km-Stand ist ein Pflichtfeld, wenn getankt wurde.",
      });
    }

    const startKm = parseInt(abfahrt_km, 10) || 0;
    const endKm = parseInt(ankunft_km, 10) || 0;
    const droveKm = endKm >= startKm ? endKm - startKm : 0;

    const shiftInsert = await pool.query(
      `INSERT INTO shifts (
         employee_id, date, shift_start, shift_end, tour, kfz,
         abfahrt_km, ankunft_km, drove_km, bemerkung, shift_type, role_played, inspection_data
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        req.user.id,
        date,
        shift_start,
        shift_end,
        tour,
        kfz,
        startKm,
        endKm,
        droveKm,
        bemerkung || "",
        shift_type,
        role_played,
        inspection_data ? JSON.stringify(inspection_data) : null,
      ],
    );

    const newShiftId = shiftInsert.rows[0].id;
    const pricePerLiter =
      parsedLiters > 0 && parsedCost > 0
        ? Number((parsedCost / parsedLiters).toFixed(3))
        : 0;

    if (parsedLiters > 0 || parsedCost > 0 || parsedTankenKm > 0) {
      await pool.query(
        `INSERT INTO fuel_logs (shift_id, employee_id, kfz, date, tanken_km, liters, cost, price_per_liter)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          newShiftId,
          req.user.id,
          kfz,
          date,
          parsedTankenKm,
          parsedLiters,
          parsedCost,
          pricePerLiter,
        ],
      );
    }

    res.json({
      success: true,
      shiftId: newShiftId,
      pricePerLiter,
      message: "Shift logged successfully.",
    });
  } catch (err) {
    console.error("Error submitting shift:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while saving shift." });
  }
});

// Ensure employee_notifications table exists
const ensureNotificationsTable = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS employee_notifications (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(160) NOT NULL,
        message TEXT NOT NULL,
        category VARCHAR(40) DEFAULT 'info',
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
  } catch (err) {
    console.warn("Could not ensure employee_notifications table:", err.message);
  }
};

// Get notifications for logged-in employee
router.get("/notifications", verifyToken, async (req, res) => {
  try {
    await ensureNotificationsTable();
    const result = await pool.query(
      `SELECT id, title, message, category, is_read, created_at
       FROM employee_notifications
       WHERE employee_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id],
    );
    res.json({ success: true, notifications: result.rows });
  } catch (err) {
    console.error("Error fetching notifications:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to load notifications." });
  }
});

// Mark all notifications as read for logged-in employee
router.patch("/notifications/read", verifyToken, async (req, res) => {
  try {
    await ensureNotificationsTable();
    await pool.query(
      `UPDATE employee_notifications
       SET is_read = TRUE
       WHERE employee_id = $1 AND is_read = FALSE`,
      [req.user.id],
    );
    res.json({ success: true });
  } catch (err) {
    console.error("Error marking notifications read:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to mark notifications read." });
  }
});

module.exports = router;
