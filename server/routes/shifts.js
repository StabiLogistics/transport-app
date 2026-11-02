const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");
const nodemailer = require("nodemailer");

// Email notification helper for admin leave alerts
const notifyAdminOnLeave = async (userName, role, leaveType, dateRange) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log(
      "SMTP credentials missing in .env — skipping admin notification email.",
    );
    return;
  }

  try {
    const adminRes = await pool.query(
      `SELECT email FROM users WHERE role = 'admin'`,
    );
    const adminEmails = adminRes.rows.map((a) => a.email).filter(Boolean);

    if (adminEmails.length === 0) return;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Fleet Portal" <${process.env.SMTP_USER}>`,
      to: adminEmails.join(", "),
      subject: `New Leave Request: ${userName} (${leaveType.toUpperCase()})`,
      html: `
        <h3>New Leave Submission Pending Approval</h3>
        <p><strong>Employee:</strong> ${userName} (${role})</p>
        <p><strong>Type:</strong> ${leaveType === "urlaub" ? "Urlaub (Holiday)" : "Krankmeldung (Sick Leave)"}</p>
        <p><strong>Date / Period:</strong> ${dateRange}</p>
        <p>Please log in to the Fleet Management Command Center to review and approve/reject this request.</p>
      `,
    });
    console.log("Admin notification email sent successfully.");
  } catch (err) {
    console.error(
      "Failed to send admin leave notification email:",
      err.message,
    );
  }
};

// Helper to calculate decimal hours on the backend (handles overnight shifts)
const getDecimalHours = (start, end) => {
  if (!start || !end) return 0;
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);

  let startTotalMins = startH * 60 + startM;
  let endTotalMins = endH * 60 + endM;

  if (endTotalMins <= startTotalMins) {
    endTotalMins += 24 * 60; // Handle overnight shifts (e.g., 22:00 to 06:00)
  }

  const diffMins = endTotalMins - startTotalMins;
  return Number((diffMins / 60).toFixed(2));
};

// Email notification helper for urgent vehicle damage alerts
const notifyAdminOnDamage = async (userName, kfz, damageNotes, photoUrl) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log(
      "SMTP credentials missing in .env — skipping admin damage email.",
    );
    return;
  }

  try {
    const adminRes = await pool.query(
      `SELECT email FROM users WHERE role = 'admin'`,
    );
    const adminEmails = adminRes.rows.map((a) => a.email).filter(Boolean);

    if (adminEmails.length === 0) return;

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Fleet Command" <${process.env.SMTP_USER}>`,
      to: adminEmails.join(", "),
      subject: `🚨 URGENT: Vehicle Damage Reported on KFZ ${kfz}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #0f172a; color: #ffffff; borderRadius: 12px;">
          <h2 style="color: #ef4444; margin-top: 0;">🚨 Vehicle Damage Alert</h2>
          <p><strong>Reported By:</strong> ${userName}</p>
          <p><strong>Vehicle KFZ:</strong> <span style="background: #1e293b; padding: 4px 8px; border-radius: 6px; font-weight: bold;">${kfz}</span></p>
          <p><strong>Damage Description:</strong></p>
          <blockquote style="background: #1e293b; border-left: 4px solid #ef4444; margin: 10px 0; padding: 10px; color: #cbd5e1;">
            "${damageNotes || "No notes provided."}"
          </blockquote>
          ${
            photoUrl
              ? `<p><strong>Photo Evidence attached:</strong> <a style="color: #38bdf8;" href="${photoUrl}" target="_blank">View Damage Photo</a></p>`
              : ""
          }
          <p style="margin-top: 20px; font-size: 12px; color: #94a3b8;">Log in to the Admin Dashboard to review and mark as resolved.</p>
        </div>
      `,
    });
    console.log("Admin damage notification email sent.");
  } catch (err) {
    console.error("Failed to send damage alert email:", err.message);
  }
};

router.post("/shifts", verifyToken, async (req, res) => {
  try {
    const role = req.user.role;
    const isDriver = role === "fahrer" || role === "driver";
    const isCoDriver =
      role === "coDriver" || role === "beifahrer" || role === "codriver";

    if (!isDriver && !isCoDriver) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const userId = req.user.id;
    const {
      shift_type = "regulär",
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
      bemerkung,
      inspection_data = {},
    } = req.body;

    const isLeave = shift_type === "urlaub" || shift_type === "krank";
    const approval_status = isLeave ? "pending" : "approved";

    const totalHours =
      shift_type === "regulär" ? getDecimalHours(shift_start, shift_end) : 0;

    // Safe timezone-independent date range generator
    const getDatesBetween = (startDateStr, endDateStr) => {
      const dates = [];
      let curr = new Date(startDateStr);
      let end = new Date(endDateStr);

      curr.setHours(0, 0, 0, 0);
      end.setHours(0, 0, 0, 0);

      while (curr <= end) {
        const year = curr.getFullYear();
        const month = String(curr.getMonth() + 1).padStart(2, "0");
        const day = String(curr.getDate()).padStart(2, "0");
        dates.push(`${year}-${month}-${day}`);
        curr.setDate(curr.getDate() + 1);
      }
      return dates;
    };

    let datesList = [];
    if (isLeave && end_date && end_date > date) {
      datesList = getDatesBetween(date, end_date);
    } else {
      if (!date) {
        return res
          .status(400)
          .json({ success: false, error: "Date is required." });
      }
      datesList.push(date);
    }

    const tableName = isDriver ? "driver_shifts" : "codriver_shifts";
    const idCol = isDriver ? "driver_id" : "codriver_id";

    const existingCheck = await pool.query(
      `SELECT date::text as date_str, approval_status FROM ${tableName} 
       WHERE ${idCol} = $1 
       AND date::text = ANY($2::text[]) 
       AND LOWER(COALESCE(approval_status, 'approved')) != 'rejected'`,
      [userId, datesList],
    );

    if (existingCheck.rows.length > 0) {
      const existingDates = existingCheck.rows
        .map((r) => r.date_str)
        .join(", ");

      return res.status(400).json({
        success: false,
        error: `You already have an existing shift or leave request on: ${existingDates}.`,
      });
    }

    // Multi-Day Leave Requests Insertion
    if (isLeave && end_date && end_date > date) {
      for (const d of datesList) {
        if (isDriver) {
          await pool.query(
            `INSERT INTO driver_shifts 
              (driver_id, date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, tanken_km, liters, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
            [
              userId,
              d,
              "00:00",
              "00:00",
              shift_type === "urlaub" ? "Urlaub" : "Krankmeldung",
              "N/A",
              0,
              0,
              0,
              0,
              bemerkung ||
                (shift_type === "urlaub" ? "Urlaub" : "Krankmeldung"),
              shift_type,
              approval_status,
              0,
              inspection_data.tires_ok ?? true,
              inspection_data.lights_ok ?? true,
              inspection_data.fluids_ok ?? true,
              inspection_data.cleanliness_ok ?? true,
              inspection_data.has_damage ?? false,
              inspection_data.damage_notes || null,
              inspection_data.damage_photo_url || null,
            ],
          );
        } else {
          await pool.query(
            `INSERT INTO codriver_shifts 
              (codriver_id, date, shift_start, shift_end, tour, kfz, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
            [
              userId,
              d,
              "00:00",
              "00:00",
              shift_type === "urlaub" ? "Urlaub" : "Krankmeldung",
              "N/A",
              bemerkung ||
                (shift_type === "urlaub" ? "Urlaub" : "Krankmeldung"),
              shift_type,
              approval_status,
              0,
              inspection_data.tires_ok ?? true,
              inspection_data.lights_ok ?? true,
              inspection_data.fluids_ok ?? true,
              inspection_data.cleanliness_ok ?? true,
              inspection_data.has_damage ?? false,
              inspection_data.damage_notes || null,
              inspection_data.damage_photo_url || null,
            ],
          );
        }
      }

      const dateRangeDisplay = `${datesList[0]} to ${datesList[datesList.length - 1]}`;
      if (typeof notifyAdminOnLeave === "function") {
        notifyAdminOnLeave(
          req.user.name || "Employee",
          isDriver ? "Driver" : "Co-Driver",
          shift_type,
          dateRangeDisplay,
        );
      }

      return res.json({
        success: true,
        message: `${shift_type === "urlaub" ? "Holiday" : "Sick"} leave submitted for approval (${datesList.length} days)!`,
      });
    }

    // Single-Day Leave Requests Insertion
    if (isLeave) {
      const d = datesList[0];
      if (isDriver) {
        await pool.query(
          `INSERT INTO driver_shifts (driver_id, date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, tanken_km, liters, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
          [
            userId,
            d,
            "00:00",
            "00:00",
            shift_type === "urlaub" ? "Urlaub" : "Krankmeldung",
            "N/A",
            0,
            0,
            0,
            0,
            bemerkung || (shift_type === "urlaub" ? "Urlaub" : "Krankmeldung"),
            shift_type,
            approval_status,
            0,
            inspection_data.tires_ok ?? true,
            inspection_data.lights_ok ?? true,
            inspection_data.fluids_ok ?? true,
            inspection_data.cleanliness_ok ?? true,
            inspection_data.has_damage ?? false,
            inspection_data.damage_notes || null,
            inspection_data.damage_photo_url || null,
          ],
        );
      } else {
        await pool.query(
          `INSERT INTO codriver_shifts (codriver_id, date, shift_start, shift_end, tour, kfz, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
          [
            userId,
            d,
            "00:00",
            "00:00",
            shift_type === "urlaub" ? "Urlaub" : "Krankmeldung",
            "N/A",
            bemerkung || (shift_type === "urlaub" ? "Urlaub" : "Krankmeldung"),
            shift_type,
            approval_status,
            0,
            inspection_data.tires_ok ?? true,
            inspection_data.lights_ok ?? true,
            inspection_data.fluids_ok ?? true,
            inspection_data.cleanliness_ok ?? true,
            inspection_data.has_damage ?? false,
            inspection_data.damage_notes || null,
            inspection_data.damage_photo_url || null,
          ],
        );
      }

      if (typeof notifyAdminOnLeave === "function") {
        notifyAdminOnLeave(
          req.user.name || "Employee",
          isDriver ? "Driver" : "Co-Driver",
          shift_type,
          d,
        );
      }

      return res.status(201).json({
        success: true,
        message: `${shift_type === "urlaub" ? "Holiday" : "Sick"} leave submitted for approval!`,
      });
    }

    // Regular Shift Insertion (Auto-Approved with Pre-Shift Inspection Data)
    const d = datesList[0];
    if (isDriver) {
      const startKm = parseInt(abfahrt_km, 10);
      const endKm = parseInt(ankunft_km, 10);

      const result = await pool.query(
        `INSERT INTO driver_shifts 
          (driver_id, date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, tanken_km, liters, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
         RETURNING id, driver_id AS codriver_id, date::text AS date, shift_start, shift_end, tour, kfz, created_at, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url;`,
        [
          userId,
          d,
          shift_start,
          shift_end,
          tour,
          kfz,
          startKm,
          endKm,
          parseInt(tanken_km, 10) || 0,
          parseFloat(liters) || 0,
          bemerkung || null,
          "regulär",
          "approved",
          totalHours,
          inspection_data.tires_ok ?? true,
          inspection_data.lights_ok ?? true,
          inspection_data.fluids_ok ?? true,
          inspection_data.cleanliness_ok ?? true,
          inspection_data.has_damage ?? false,
          inspection_data.damage_notes || null,
          inspection_data.damage_photo_url || null,
        ],
      );

      if (inspection_data.has_damage) {
        notifyAdminOnDamage(
          req.user.name || "Driver",
          kfz,
          inspection_data.damage_notes,
          inspection_data.damage_photo_url,
        );
      }

      return res.status(201).json({
        success: true,
        message: "Driver shift recorded successfully!",
        shift: result.rows[0],
      });
    } else {
      const result = await pool.query(
        `INSERT INTO codriver_shifts 
          (codriver_id, date, shift_start, shift_end, tour, kfz, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING id, codriver_id, date::text AS date, shift_start, shift_end, tour, kfz, created_at, bemerkung, shift_type, approval_status, total_hours, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url;`,
        [
          userId,
          d,
          shift_start,
          shift_end,
          tour,
          kfz,
          bemerkung || null,
          "regulär",
          "approved",
          totalHours,
          inspection_data.tires_ok ?? true,
          inspection_data.lights_ok ?? true,
          inspection_data.fluids_ok ?? true,
          inspection_data.cleanliness_ok ?? true,
          inspection_data.has_damage ?? false,
          inspection_data.damage_notes || null,
          inspection_data.damage_photo_url || null,
        ],
      );

      return res.status(201).json({
        success: true,
        message: "Co-Driver shift recorded successfully!",
        shift: result.rows[0],
      });
    }
  } catch (err) {
    console.error("Shift insert error detail:", err.message);
    res.status(500).json({
      success: false,
      error: err.message || "Server error while recording shift.",
    });
  }
});

// Get all unacknowledged vehicle damages for Admin Dashboard
router.get("/admin/damages", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const result = await pool.query(`
      SELECT 
        s.id,
        s.date::text AS date,
        s.kfz,
        s.damage_notes,
        s.damage_photo_url,
        s.tires_ok,
        s.lights_ok,
        s.fluids_ok,
        s.cleanliness_ok,
        u.name as driver_name,
        u.email as driver_email
      FROM driver_shifts s
      JOIN users u ON s.driver_id = u.id
      WHERE s.has_damage = true
      ORDER BY s.date DESC
      LIMIT 20
    `);

    res.json({ success: true, damages: result.rows });
  } catch (err) {
    console.error("Error fetching damage alerts:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch damage reports." });
  }
});

module.exports = router;
