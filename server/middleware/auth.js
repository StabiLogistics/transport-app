const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET;

const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res
      .status(401)
      .json({ success: false, error: "Access denied. No token provided." });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res
        .status(403)
        .json({ success: false, error: "Invalid or expired token." });
    }
    req.user = user;
    next();
  });
};

const verifyAdmin = (req, res, next) => {
  if (req.headers["x-client-platform"] === "android-tablet") {
    return res.status(403).json({
      success: false,
      error: "Admin-Bereich ist auf Fahrzeug-Tablets gesperrt.",
    });
  }

  if (!req.user || req.user.role !== "admin") {
    return res
      .status(403)
      .json({ success: false, error: "Access denied. Admins only." });
  }
  next();
};

module.exports = { verifyToken, verifyAdmin };
