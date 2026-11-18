const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const pool = require("../db");
const { verifyToken, verifyAdmin } = require("../middleware/auth");

// Ensure status column exists on vehicle_inspections
const ensureDamageStatusColumn = async () => {
  try {
    await pool.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT FROM information_schema.tables WHERE table_name = 'vehicle_inspections'
        ) THEN
          ALTER TABLE vehicle_inspections ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'open';
        END IF;
      END $$;
    `);
  } catch (err) {
    console.warn(
      "Could not ensure status column on vehicle_inspections:",
      err.message,
    );
  }
};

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

const formatDeDate = (raw) => {
  if (!raw) return "";
  const str = String(raw).slice(0, 10);
  const parts = str.split("-");
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return str;
};

// Get KPIs & Shift Lists
router.get("/kpis", verifyToken, verifyAdmin, async (req, res) => {
  try {
    await ensureFuelPricePerLiterColumn();

    const summaryQuery = `
      SELECT 
        COUNT(*) AS total_shifts,
        COALESCE(SUM(s.drove_km), 0) AS total_company_km,
        COALESCE((SELECT SUM(liters) FROM fuel_logs), 0) AS total_fuel_liters,
        COALESCE((SELECT SUM(cost) FROM fuel_logs), 0) AS total_fuel_cost
      FROM shifts s;
    `;
    const summaryResult = await pool.query(summaryQuery);

    const shiftsQuery = `
      SELECT s.*, s.date::text AS date, u.name AS employee_name, 
             COALESCE(fl.tanken_km, 0) AS tanken_km,
             COALESCE(fl.liters, 0) AS liters, 
             COALESCE(fl.cost, 0) AS fuel_cost,
             COALESCE(
               NULLIF(fl.price_per_liter, 0),
               CASE WHEN COALESCE(fl.liters, 0) > 0 AND COALESCE(fl.cost, 0) > 0 
                    THEN ROUND((fl.cost / fl.liters)::numeric, 3) 
                    ELSE 0 END
             ) AS price_per_liter,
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
        total_fuel_cost: 0,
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

// Edit Shift + Notify Employee about Date, Time, or Tour Changes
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
    await ensureFuelPricePerLiterColumn();
    await ensureNotificationsTable();

    const prevRes = await pool.query(
      `SELECT employee_id, date::text AS date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, bemerkung
       FROM shifts WHERE id = $1`,
      [id],
    );
    const prevShift = prevRes.rows[0] || null;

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

    const parsedLiters = parseFloat(liters) || 0;
    const parsedCost = parseFloat(fuel_cost) || 0;
    const parsedTankenKm = parseInt(tanken_km, 10) || 0;
    const pricePerLiter =
      parsedLiters > 0 && parsedCost > 0
        ? Number((parsedCost / parsedLiters).toFixed(3))
        : 0;

    const checkFuel = await pool.query(
      `SELECT id FROM fuel_logs WHERE shift_id = $1`,
      [id],
    );
    if (checkFuel.rows.length > 0) {
      await pool.query(
        `UPDATE fuel_logs 
         SET tanken_km = $1, liters = $2, cost = $3, price_per_liter = $4, kfz = $5, date = $6 
         WHERE shift_id = $7`,
        [
          parsedTankenKm,
          parsedLiters,
          parsedCost,
          pricePerLiter,
          kfz,
          date,
          id,
        ],
      );
    } else if (parsedLiters > 0 || parsedTankenKm > 0 || parsedCost > 0) {
      if (prevShift?.employee_id) {
        await pool.query(
          `INSERT INTO fuel_logs (shift_id, employee_id, kfz, date, tanken_km, liters, cost, price_per_liter) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            id,
            prevShift.employee_id,
            kfz,
            date,
            parsedTankenKm,
            parsedLiters,
            parsedCost,
            pricePerLiter,
          ],
        );
      }
    }

    if (prevShift?.employee_id) {
      const changes = [];
      const oldDate = String(prevShift.date || "").slice(0, 10);
      const newDate = String(date || "").slice(0, 10);

      if (oldDate !== newDate) {
        changes.push(
          `Datum: ${formatDeDate(oldDate)} → ${formatDeDate(newDate)}`,
        );
      }
      if (
        (prevShift.shift_start || "") !== (shift_start || "") ||
        (prevShift.shift_end || "") !== (shift_end || "")
      ) {
        changes.push(
          `Zeit: ${prevShift.shift_start || "--:--"}–${
            prevShift.shift_end || "--:--"
          } → ${shift_start || "--:--"}–${shift_end || "--:--"}`,
        );
      }
      if ((prevShift.tour || "") !== (tour || "")) {
        changes.push(`Tour: ${prevShift.tour || "—"} → ${tour || "—"}`);
      }
      if ((prevShift.kfz || "") !== (kfz || "")) {
        changes.push(`KFZ: ${prevShift.kfz || "—"} → ${kfz || "—"}`);
      }
      if (
        Number(prevShift.abfahrt_km || 0) !== startKm ||
        Number(prevShift.ankunft_km || 0) !== endKm
      ) {
        changes.push(
          `KM: ${prevShift.abfahrt_km || 0}–${prevShift.ankunft_km || 0} → ${startKm}–${endKm}`,
        );
      }

      const detailSummary =
        changes.length > 0
          ? changes.join(" | ")
          : `Eintrag für ${formatDeDate(newDate)} (${tour || "Schicht"}) wurde aktualisiert.`;

      await pool.query(
        `INSERT INTO employee_notifications (employee_id, title, message, category)
         VALUES ($1, $2, $3, 'shift_update')`,
        [
          prevShift.employee_id,
          "Schicht durch Admin geändert",
          `Deine Schicht am ${formatDeDate(newDate)} wurde vom Admin angepasst: ${detailSummary}`,
        ],
      );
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

// Delete Shift + Notify Employee
router.delete("/shifts/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    await ensureNotificationsTable();
    const existingRes = await pool.query(
      `SELECT employee_id, date::text AS date, tour FROM shifts WHERE id = $1`,
      [req.params.id],
    );
    const existing = existingRes.rows[0];

    await pool.query("DELETE FROM shifts WHERE id = $1", [req.params.id]);

    if (existing?.employee_id) {
      await pool.query(
        `INSERT INTO employee_notifications (employee_id, title, message, category)
         VALUES ($1, $2, $3, 'shift_delete')`,
        [
          existing.employee_id,
          "Schichteintrag entfernt",
          `Dein Eintrag vom ${formatDeDate(existing.date)} (${
            existing.tour || "Schicht"
          }) wurde vom Admin entfernt.`,
        ],
      );
    }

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
      await ensureFuelPricePerLiterColumn();

      const usersRes = await pool.query(
        `SELECT id, name, role, COALESCE(annual_allowance, 30) AS "annualAllowance" FROM users`,
      );

      const currentYear = new Date().getFullYear().toString();

      const users = await Promise.all(
        usersRes.rows.map(async (u) => {
          const shiftsRes = await pool.query(
            `SELECT s.id, s.date::text as date, s.shift_start, s.shift_end, s.tour, s.kfz, 
                  COALESCE(s.abfahrt_km, 0) as abfahrt_km, COALESCE(s.ankunft_km, 0) as ankunft_km, 
                  COALESCE(s.drove_km, 0) as drove_km, s.bemerkung, s.shift_type, s.approval_status, s.role_played, s.inspection_data,
                  COALESCE(fl.tanken_km, 0) as tanken_km,
                  COALESCE(fl.liters, 0) as liters, COALESCE(fl.cost, 0) as fuel_cost,
                  COALESCE(fl.price_per_liter, 0) as price_per_liter
           FROM shifts s
           LEFT JOIN fuel_logs fl ON fl.shift_id = s.id
           WHERE s.employee_id = $1`,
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

// Approve/Reject Holiday or Sick Leave + Notify Employee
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
    await ensureNotificationsTable();
    const targetIds = Array.isArray(ids) && ids.length > 0 ? ids : [shiftId];
    const targetTable = table === "sick_leaves" ? "sick_leaves" : "vacations";
    const leaveLabel =
      targetTable === "sick_leaves" ? "Krankmeldung" : "Urlaubsantrag";
    const statusLabel = status === "approved" ? "genehmigt" : "abgelehnt";

    const updatedRows = await pool.query(
      `UPDATE ${targetTable}
       SET approval_status = $1
       WHERE id = ANY($2::int[])
       RETURNING employee_id, date::text AS date`,
      [status, targetIds],
    );

    const byEmp = {};
    updatedRows.rows.forEach((r) => {
      if (!byEmp[r.employee_id]) byEmp[r.employee_id] = [];
      byEmp[r.employee_id].push(formatDeDate(r.date));
    });

    for (const [empId, datesArr] of Object.entries(byEmp)) {
      const sortedDates = datesArr.sort();
      const dateDisplay =
        sortedDates.length > 1
          ? `${sortedDates[0]} bis ${sortedDates[sortedDates.length - 1]} (${
              sortedDates.length
            } Tage)`
          : sortedDates[0];

      await pool.query(
        `INSERT INTO employee_notifications (employee_id, title, message, category)
         VALUES ($1, $2, $3, 'leave_status')`,
        [
          Number(empId),
          `${leaveLabel} ${statusLabel}`,
          `Dein ${leaveLabel} für ${dateDisplay} wurde vom Admin ${statusLabel}.`,
        ],
      );
    }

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

// Get Vehicle Damages & Checklist Failures
router.get("/vehicle-damages", verifyToken, verifyAdmin, async (req, res) => {
  try {
    await ensureDamageStatusColumn();

    const inspectionTableCheck = await pool.query(
      `SELECT EXISTS (
         SELECT FROM information_schema.tables 
         WHERE table_name = 'vehicle_inspections'
       );`,
    );

    let vehicleInspections = [];
    if (inspectionTableCheck.rows[0].exists) {
      const result = await pool.query(
        `SELECT vi.id, vi.kfz, vi.date::text as date, vi.damage_notes, vi.damage_photo_url, 
                vi.created_at, vi.has_damage, COALESCE(vi.status, 'open') AS status,
                vi.cleanliness_ok, vi.lights_ok, vi.fluids_ok, vi.tires_ok,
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

    const damagesList = vehicleInspections.filter(
      (d) =>
        d.has_damage === true ||
        (d.status || "").toLowerCase() === "repaired" ||
        (d.status || "").toLowerCase() === "resolved" ||
        (d.damage_notes && String(d.damage_notes).trim() !== ""),
    );

    res.json({
      success: true,
      damages: damagesList,
      vehicleInspections: vehicleInspections,
      shiftInspections: shiftInspections.rows,
    });
  } catch (err) {
    console.error("Error fetching vehicle damages:", err);
    res
      .status(500)
      .json({ success: false, error: "Server error fetching damage reports." });
  }
});

// Update Vehicle Damage Report
router.put(
  "/vehicle-damages/:id",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { id } = req.params;
    const { kfz, damage_notes, status = "open" } = req.body;
    try {
      await ensureDamageStatusColumn();
      const isRepaired = status === "repaired" || status === "resolved";
      const hasDamage = !isRepaired;

      const updated = await pool.query(
        `UPDATE vehicle_inspections
         SET kfz = COALESCE($1, kfz),
             damage_notes = COALESCE($2, damage_notes),
             status = $3,
             has_damage = $4
         WHERE id = $5
         RETURNING *`,
        [kfz, damage_notes, status, hasDamage, id],
      );

      res.json({
        success: true,
        damage: updated.rows[0] || null,
        message: "Damage report updated successfully.",
      });
    } catch (err) {
      console.error("Error updating vehicle damage:", err.message);
      res
        .status(500)
        .json({ success: false, error: "Failed to update damage report." });
    }
  },
);

// Delete Vehicle Damage / Inspection Record
router.delete(
  "/vehicle-damages/:id",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    const { id } = req.params;
    try {
      await pool.query(`DELETE FROM vehicle_inspections WHERE id = $1`, [id]);
      res.json({ success: true, message: "Damage report deleted." });
    } catch (err) {
      console.error("Error deleting vehicle damage:", err.message);
      res
        .status(500)
        .json({ success: false, error: "Failed to delete damage report." });
    }
  },
);

module.exports = router;
