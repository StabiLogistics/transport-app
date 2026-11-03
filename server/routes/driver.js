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
    `SELECT * FROM shifts WHERE employee_id = $1 ORDER BY date DESC`,
    [userId],
  );

  const shifts = shiftsRes.rows;

  const isHoliday = (s) => {
    const r = (s.bemerkung || "").toLowerCase();
    return (
      s.shift_type === "urlaub" ||
      s.tour === "Urlaub" ||
      r.includes("urlaub") ||
      r.includes("holiday")
    );
  };

  const isSick = (s) => {
    const r = (s.bemerkung || "").toLowerCase();
    return (
      s.shift_type === "krank" ||
      s.tour === "Krankmeldung" ||
      r.includes("krank") ||
      r.includes("sick")
    );
  };

  const yearlyShifts = shifts.filter(
    (s) => s.date && new Date(s.date).getFullYear() === currentYear,
  );

  const takenYearlyHolidays = yearlyShifts.filter(isHoliday).length;
  const yearlySickDays = yearlyShifts.filter(isSick).length;

  return {
    success: true,
    currentYear,
    annualAllowance: allowance,
    takenYearlyHolidays,
    remainingHolidays: Math.max(0, allowance - takenYearlyHolidays),
    yearlySickDays,
    shifts,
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
