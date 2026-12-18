const express = require("express");
const router = express.Router();
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");
const nodemailer = require("nodemailer");
const multer = require("multer");
const path = require("path");

const ensureFuelPricePerLiterColumn = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS kfz (
        id SERIAL PRIMARY KEY,
        kennzeichen VARCHAR(50) UNIQUE NOT NULL,
        brand VARCHAR(100),
        model VARCHAR(100),
        year INT,
        vin VARCHAR(50),
        fuel_type VARCHAR(50) DEFAULT 'Diesel',
        initial_km INT DEFAULT 0,
        tuev_date DATE,
        status VARCHAR(32) DEFAULT 'active',
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      DO $$
      BEGIN
        IF EXISTS (
          SELECT FROM information_schema.tables WHERE table_name = 'fuel_logs'
        ) THEN
          ALTER TABLE fuel_logs ADD COLUMN IF NOT EXISTS price_per_liter NUMERIC(10, 3) DEFAULT 0;
          ALTER TABLE fuel_logs ADD COLUMN IF NOT EXISTS kfz_id INT REFERENCES kfz(id) ON DELETE SET NULL;
        END IF;
        IF EXISTS (
          SELECT FROM information_schema.tables WHERE table_name = 'shifts'
        ) THEN
          ALTER TABLE shifts ADD COLUMN IF NOT EXISTS kfz_id INT REFERENCES kfz(id) ON DELETE SET NULL;
        END IF;
        IF EXISTS (
          SELECT FROM information_schema.tables WHERE table_name = 'vehicle_inspections'
        ) THEN
          ALTER TABLE vehicle_inspections ADD COLUMN IF NOT EXISTS kfz_id INT REFERENCES kfz(id) ON DELETE SET NULL;
        END IF;
      END $$;
    `);
  } catch (err) {
    console.warn("Could not ensure columns:", err.message);
  }
};

const resolveKfzId = async (plate) => {
  if (
    !plate ||
    !String(plate).trim() ||
    String(plate).toUpperCase() === "N/A"
  ) {
    return null;
  }
  const cleanPlate = String(plate).trim().toUpperCase();
  const existing = await pool.query(
    "SELECT id FROM kfz WHERE UPPER(TRIM(kennzeichen)) = $1 LIMIT 1",
    [cleanPlate],
  );
  if (existing.rows.length > 0) return existing.rows[0].id;

  const inserted = await pool.query(
    "INSERT INTO kfz (kennzeichen) VALUES ($1) ON CONFLICT (kennzeichen) DO NOTHING RETURNING id",
    [cleanPlate],
  );
  if (inserted.rows.length > 0) return inserted.rows[0].id;

  const retry = await pool.query(
    "SELECT id FROM kfz WHERE UPPER(TRIM(kennzeichen)) = $1 LIMIT 1",
    [cleanPlate],
  );
  return retry.rows.length > 0 ? retry.rows[0].id : null;
};

// GET active vehicles for Employee Dashboard dropdown
router.get("/kfz", verifyToken, async (req, res) => {
  try {
    await ensureFuelPricePerLiterColumn();
    const result = await pool.query(
      `SELECT id, kennzeichen, brand, model, status
       FROM kfz
       WHERE status IS NULL OR status <> 'inactive'
       ORDER BY kennzeichen ASC`,
    );
    res.json({ success: true, vehicles: result.rows });
  } catch (err) {
    console.error("Error fetching KFZ list:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error while fetching vehicles." });
  }
});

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

    const leaveLabel =
      leaveType === "urlaub" ? "Urlaub (Holiday)" : "Krankmeldung (Sick Leave)";

    await transporter.sendMail({
      from: `"Fleet Portal" <${process.env.SMTP_USER}>`,
      to: adminEmails.join(", "),
      subject: `New Leave Request: ${userName} (${leaveLabel})`,
      html: `
        <h3>New Leave Submission Pending Approval</h3>
        <p><strong>Employee:</strong> ${userName}</p>
        <p><strong>Type:</strong> ${leaveLabel}</p>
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
    await ensureFuelPricePerLiterColumn();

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
      fuel_cost,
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

    // Handle Leave Submissions
    if (isLeave) {
      const targetTable = shift_type === "urlaub" ? "vacations" : "sick_leaves";
      const actualEndDate = end_date || date;

      for (const d of datesList) {
        await pool.query(
          `INSERT INTO ${targetTable} (employee_id, date, start_date, end_date, approval_status, bemerkung)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            userId,
            d,
            d,
            actualEndDate,
            approval_status,
            bemerkung || (shift_type === "urlaub" ? "Urlaub" : "Krankmeldung"),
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
        message: `${shift_type === "urlaub" ? "Vacation" : "Sick leave"} request submitted successfully!`,
      });
    }

    // Validate mandatory tanken_km when refueled
    const litersVal = parseFloat(liters) || 0;
    const tankenKmVal = parseInt(tanken_km, 10) || 0;
    const costVal = parseFloat(fuel_cost) || 0;

    if ((litersVal > 0 || costVal > 0) && tankenKmVal <= 0) {
      return res.status(400).json({
        success: false,
        error: "Tanken km-Stand ist ein Pflichtfeld, wenn getankt wurde.",
      });
    }

    // Resolve KFZ foreign key id
    const kfzId = await resolveKfzId(kfz);

    // Handle Regular Working Shift
    const d = datesList[0];
    const startKm = parseInt(abfahrt_km, 10) || 0;
    const endKm = parseInt(ankunft_km, 10) || 0;

    // 1. Insert Core Shift Record
    const shiftResult = await pool.query(
      `INSERT INTO shifts 
        (employee_id, date, shift_start, shift_end, total_hours, tour, kfz, kfz_id, shift_type, approval_status, abfahrt_km, ankunft_km, bemerkung, role_played)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *;`,
      [
        userId,
        d,
        shift_start,
        shift_end,
        totalHours,
        tour,
        kfz,
        kfzId,
        "regulär",
        "approved",
        startKm,
        endKm,
        bemerkung || null,
        role_played,
      ],
    );

    const newShiftId = shiftResult.rows[0].id;

    // 2. Insert Normalized Vehicle Inspection Record (if provided)
    if (inspection_data) {
      await pool.query(
        `INSERT INTO vehicle_inspections 
          (shift_id, employee_id, kfz, kfz_id, date, tires_ok, lights_ok, fluids_ok, cleanliness_ok, has_damage, damage_notes, damage_photo_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          newShiftId,
          userId,
          kfz,
          kfzId,
          d,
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

    // 3. Insert Normalized Fuel Log Record (if fuel data exists)
    const pricePerLiter =
      litersVal > 0 && costVal > 0
        ? Number((costVal / litersVal).toFixed(3))
        : 0;

    if (litersVal > 0 || tankenKmVal > 0 || costVal > 0) {
      await pool.query(
        `INSERT INTO fuel_logs 
          (shift_id, employee_id, kfz, kfz_id, date, tanken_km, liters, cost, price_per_liter)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          newShiftId,
          userId,
          kfz,
          kfzId,
          d,
          tankenKmVal,
          litersVal,
          costVal,
          pricePerLiter,
        ],
      );
    }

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
      shift: shiftResult.rows[0],
    });
  } catch (err) {
    console.error("Shift insert error detail:", err.message);
    res
      .status(500)
      .json({ success: false, error: err.message || "Server error." });
  }
});

module.exports = router;
