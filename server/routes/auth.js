const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const { verifyToken } = require("../middleware/auth");

const JWT_SECRET = process.env.JWT_SECRET;

// Login Route
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const isTabletClient = req.headers["x-client-platform"] === "android-tablet";

  try {
    const userRes = await pool.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    if (userRes.rows.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid email or password." });
    }

    const user = userRes.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid email or password." });
    }

    // Prevent issuing Admin JWT tokens to Android vehicle tablets
    if (isTabletClient && user.role === "admin") {
      return res.status(403).json({
        success: false,
        error:
          "Admin-Anmeldung ist auf Fahrzeug-Tablets deaktiviert. Bitte Mitarbeiter-Konto verwenden.",
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: "8h" },
    );

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error during login." });
  }
});

// Update Password Route
router.put("/update-password", verifyToken, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  try {
    const userRes = await pool.query("SELECT * FROM users WHERE id = $1", [
      req.user.id,
    ]);
    const user = userRes.rows[0];

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res
        .status(400)
        .json({ success: false, error: "Current password is incorrect." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
      hashedPassword,
      req.user.id,
    ]);

    res.json({ success: true, message: "Password updated successfully." });
  } catch (err) {
    console.error("Password update error:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Server error updating password." });
  }
});

module.exports = router;
