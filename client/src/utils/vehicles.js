export const FLEET_VEHICLES = [
  "B - CW 8201",
  "E - HW 4301",
  "E - HW 4302",
  "E - HW 4304",
];

export const normalizeKfz = (raw) => {
  if (!raw) return "";
  const cleaned = String(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const matched = FLEET_VEHICLES.find(
    (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "") === cleaned,
  );
  return matched || String(raw).trim().toUpperCase();
};
