const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");
const nodemailer = require("nodemailer");
const multer = require("multer");
const path = require("path");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/damages/");
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `damage-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|webp/;
    const extname = filetypes.test(
      path.extname(file.originalname).toLowerCase(),
    );
    const mimetype = filetypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error("Only images (JPEG, PNG, WEBP) are allowed."));
    }
  },
});

const notifyAdminOnLeave = async (userName, leaveType, dateRange) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;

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
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });

    await transporter.sendMail({
      from: `"Fleet Portal" <${process.env.SMTP_USER}>`,
      to: adminEmails.join(", "),
      subject: `New Leave Request: ${userName} (${leaveType.toUpperCase()})`,
      html: `
        <h3>New Leave Submission Pending Approval</h3>
        <p><strong>Employee:</strong> ${userName}</p>
        <p><strong>Type:</strong> ${leaveType === "urlaub" ? "Urlaub (Holiday)" : "Krankmeldung (Sick Leave)"}</p>
        <p><strong>Date / Period:</strong> ${dateRange}</p>
        <p>Please log in to the Fleet Management Command Center to review and approve/reject this request.</p>
      `,
    });
  } catch (err) {
    console.error(
      "Failed to send admin leave notification email:",
      err.message,
    );
  }
};

const getDecimalHours = (start, end) => {
  if (!start || !end) return 0;
  const [startH, startM] = start.split(":").map(Number);
  const [endH, endM] = end.split(":").map(Number);
  let startTotalMins = startH * 60 + startM;
  let endTotalMins = endH * 60 + endM;
  if (endTotalMins <= startTotalMins) endTotalMins += 24 * 60;
  return Number(((endTotalMins - startTotalMins) / 60).toFixed(2));
};

const notifyAdminOnDamage = async (userName, kfz, damageNotes, photoUrl) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;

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
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });

    const photoHTML = photoUrl
      ? `<p><strong>Photo Evidence attached:</strong> <br/><a href="${photoUrl}" target="_blank" style="color: #38bdf8; text-decoration: underline;">View Damage Photo</a></p>
         <div style="margin-top: 10px;"><img src="${photoUrl}" alt="Damage Photo" style="max-width: 100%; max-height: 400px; border-radius: 8px; border: 1px solid #334155;"/></div>`
      : `<p><em>No damage photo provided.</em></p>`;

    await transporter.sendMail({
      from: `"Fleet Command" <${process.env.SMTP_USER}>`,
      to: adminEmails.join(", "),
      subject: `🚨 URGENT: Vehicle Damage Reported on KFZ ${kfz}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #0f172a; color: #ffffff; border-radius: 12px; max-width: 600px;">
          <h2 style="color: #ef4444; margin-top: 0; border-bottom: 2px solid #ef4444; padding-bottom: 8px;">🚨 Vehicle Damage Alert</h2>
          <p><strong>Reported By:</strong> ${userName}</p>
          <p><strong>Vehicle KFZ:</strong> <span style="background: #1e293b; padding: 4px 8px; border-radius: 6px; font-weight: bold; color: #f87171;">${kfz}</span></p>
          <p><strong>Damage Description:</strong></p>
          <blockquote style="background: #1e293b; border-left: 4px solid #ef4444; margin: 10px 0; padding: 12px; color: #cbd5e1; border-radius: 4px;">
            "${damageNotes || "No notes provided."}"
          </blockquote>
          ${photoHTML}
        </div>
      `,
    });
  } catch (err) {
    console.error("Failed to send damage alert email:", err.message);
  }
};

router.post(
  "/upload-damage-photo",
  verifyToken,
  upload.single("damage_photo"),
  (req, res) => {
    try {
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, error: "No image file uploaded." });
      }
      const host = req.get("host");
      const protocol = req.protocol;
      const photoUrl = `${protocol}://${host}/uploads/damages/${req.file.filename}`;

      res.json({
        success: true,
        message: "Damage photo uploaded successfully.",
        photo_url: photoUrl,
        filename: req.file.filename,
      });
    } catch (err) {
      console.error("Image upload error:", err.message);
      res
        .status(500)
        .json({ success: false, error: "Failed to upload damage photo." });
    }
  },
);

router.post("/shifts", verifyToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      shift_type = "regulär",
      role_played = "driver",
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
      if (!date)
        return res
          .status(400)
          .json({ success: false, error: "Date is required." });
      datesList.push(date);
    }

    const existingCheck = await pool.query(
      `SELECT date::text as date_str FROM shifts 
       WHERE employee_id = $1 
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

    if (isLeave) {
      for (const d of datesList) {
        await pool.query(
          `INSERT INTO shifts 
            (employee_id, date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, tanken_km, liters, bemerkung, shift_type, approval_status, total_hours, role_played, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)`,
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
            role_played,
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
      notifyAdminOnLeave(
        req.user.name || "Employee",
        shift_type,
        datesList.join(" to "),
      );
      return res.json({
        success: true,
        message: "Leave submitted successfully!",
      });
    }

    const d = datesList[0];
    const startKm = parseInt(abfahrt_km, 10) || 0;
    const endKm = parseInt(ankunft_km, 10) || 0;

    const result = await pool.query(
      `INSERT INTO shifts 
        (employee_id, date, shift_start, shift_end, tour, kfz, abfahrt_km, ankunft_km, tanken_km, liters, bemerkung, shift_type, approval_status, total_hours, role_played, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
       RETURNING *;`,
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
        role_played,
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
        req.user.name || "Employee",
        kfz,
        inspection_data.damage_notes,
        inspection_data.damage_photo_url,
      );
    }

    return res.status(201).json({
      success: true,
      message: "Shift recorded successfully!",
      shift: result.rows[0],
    });
  } catch (err) {
    console.error("Shift insert error detail:", err.message);
    res
      .status(500)
      .json({ success: false, error: err.message || "Server error." });
  }
});

module.exports = router;
