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

const corsOptions = {
  origin: true, // Allows your live Strato domain + Capacitor origins (https://localhost, capacitor://localhost)
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Client-Platform"],
};

app.use(cors(corsOptions));
app.use(express.json());

// Hard block on all /api/admin routes when accessed from a vehicle tablet
app.use("/api/admin", (req, res, next) => {
  if (req.headers["x-client-platform"] === "android-tablet") {
    return res.status(403).json({
      success: false,
      error: "Admin-Zugriff ist auf Fahrzeug-Tablets nicht erlaubt.",
    });
  }
  next();
});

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

app.use("/api", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", shiftRoutes);
app.use("/api", driverRoutes);
app.use("/uploads", express.static("uploads"));

app.listen(PORT, () => {
  console.log(`Server is running cleanly on port ${PORT}`);
});
