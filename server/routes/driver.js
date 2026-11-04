const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");

async function getLeaveStats(userId) {
  const currentYear = new Date().getFullYear();

  const userRes = await pool.query(
    `SELECT COALESCE(annual_allowance, 30) AS allowance FROM users WHERE id = $1`,
    [userId],
  );
  const allowance = userRes.rows[0]?.allowance || 30;

  const shiftsRes = await pool.query(
    `SELECT id, date::text as date, shift_start, shift_end, tour, kfz, COALESCE(abfahrt_km, 0) as abfahrt_km, COALESCE(ankunft_km, 0) as ankunft_km, COALESCE(drove_km, 0) as drove_km, bemerkung, shift_type, approval_status, role_played FROM shifts WHERE employee_id = $1`,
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

module.exports = router;
