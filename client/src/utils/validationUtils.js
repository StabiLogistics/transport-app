export const formatTourInput = (rawVal) => {
  if (!rawVal) return "";
  const formatted = rawVal
    .split("-")
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return "";
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    })
    .join(" - ");

  return rawVal.endsWith(" ") && !formatted.endsWith(" - ")
    ? `${formatted} - `
    : formatted;
};

export const getCityCount = (tourStr) => {
  if (!tourStr) return 0;
  return tourStr.split(/[\s\-/,]+/).filter(Boolean).length;
};

export const calculateDroveKm = (abfahrtKm, ankunftKm) => {
  const start = parseInt(abfahrtKm, 10) || 0;
  const end = parseInt(ankunftKm, 10) || 0;
  return end > start ? end - start : 0;
};

export const calculatePricePerLiter = (liters, fuelCost) => {
  const l = parseFloat(liters) || 0;
  const cost = parseFloat(fuelCost) || 0;
  return l > 0 && cost > 0 ? Number((cost / l).toFixed(3)) : 0;
};
