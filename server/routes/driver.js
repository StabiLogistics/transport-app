const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");

// Helper function to calculate yearly & monthly leave stats and shifts
async function getLeaveStats(userId, roleType) {
  const currentYear = new Date().getFullYear();

  // 1. Fetch user allowance (defaults to 30)
  const userRes = await pool.query(
    `SELECT COALESCE(annual_holiday_allowance, 30) AS allowance FROM users WHERE id = $1`,
    [userId],
  );
  const allowance = userRes.rows[0]?.allowance || 30;

  // 2. Fetch shifts depending on role table
  const tableName = roleType === "driver" ? "driver_shifts" : "codriver_shifts";
  const idColumn = roleType === "driver" ? "driver_id" : "codriver_id";

  const shiftsRes = await pool.query(
    `SELECT * FROM ${tableName} WHERE ${idColumn} = $1 ORDER BY date DESC`,
    [userId],
  );

  const shifts = shiftsRes.rows;

  // 3. Compute yearly holiday & sick leaves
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

// Unified GET /leave-stats (Handles both /api/driver/leave-stats and /api/codriver/leave-stats)
router.get("/leave-stats", verifyToken, async (req, res) => {
  try {
    const role = req.user.role;
    let roleType = "driver";

    if (role === "fahrer") {
      roleType = "driver";
    } else if (
      role === "coDriver" ||
      role === "beifahrer" ||
      role === "codriver"
    ) {
      roleType = "codriver";
    } else {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const stats = await getLeaveStats(req.user.id, roleType);
    res.json(stats);
  } catch (err) {
    console.error("Error fetching leave stats:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to load leave stats." });
  }
});

module.exports = router;
