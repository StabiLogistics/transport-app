const express = require("express");
const cors = require("cors");
require("dotenv").config();
const pool = require("./db");

const authRoutes = require("./routes/auth");
const shiftRoutes = require("./routes/shifts");
const adminRoutes = require("./routes/admin");
const driverRoutes = require("./routes/driver");

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json());

// Test Database Connection Route
app.get("/api/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({ success: true, currentTime: result.rows[0].now });
  } catch (err) {
    console.error(err.message);
    res
      .status(500)
      .json({ success: false, error: "Database connection failed" });
  }
});

// Mount modular routes cleanly
app.use("/api", authRoutes); // handles /api/login, /api/update-password
app.use("/api/admin", adminRoutes); // handles KPIs, user management, attendance summary

// Shift entries & leave stats
app.use("/api/driver", shiftRoutes); // handles POST /api/driver/shifts
app.use("/api/driver", driverRoutes); // handles GET /api/driver/leave-stats

app.use("/api/codriver", shiftRoutes); // handles POST /api/codriver/shifts
app.use("/api/codriver", driverRoutes); // handles GET /api/codriver/leave-stats

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
