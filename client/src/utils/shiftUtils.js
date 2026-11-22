import { formatDate, toCleanDate } from "./dateUtils";

export const isFreeEntry = (item) => {
  if (!item) return false;
  const type = (item.shift_type || "").trim().toLowerCase();
  const tour = (item.tour || "").trim().toLowerCase();
  const remark = (item.bemerkung || "").trim().toLowerCase();

  return (
    type === "frei" ||
    type === "free" ||
    tour === "frei" ||
    tour === "free" ||
    tour === "nicht geplant" ||
    remark === "frei"
  );
};

export const detectShiftCategory = (item) => {
  if (!item) return "regulär";
  if (isFreeEntry(item)) return "frei";

  const type = (item.shift_type || "").toLowerCase();
  const tour = (item.tour || "").toLowerCase();
  const remark = (item.bemerkung || "").toLowerCase();

  if (
    type === "urlaub" ||
    tour.includes("urlaub") ||
    remark.includes("urlaub") ||
    remark.includes("holiday")
  ) {
    return "urlaub";
  }

  if (
    type === "krank" ||
    tour.includes("krank") ||
    remark.includes("krank") ||
    remark.includes("sick")
  ) {
    return "krank";
  }

  return "regulär";
};

export const calculateShiftHours = (s) => {
  if (!s || isFreeEntry(s)) return 0.0;
  const existing = parseFloat(s.total_hours);
  if (!isNaN(existing) && existing > 0) return existing;

  if (s.shift_start && s.shift_end) {
    try {
      const [startH, startM] = s.shift_start.split(":").map(Number);
      const [endH, endM] = s.shift_end.split(":").map(Number);
      const startMinutes = startH * 60 + (startM || 0);
      const endMinutes = endH * 60 + (endM || 0);
      let diff = endMinutes - startMinutes;
      if (diff <= 0) diff += 24 * 60;
      return parseFloat((diff / 60).toFixed(2));
    } catch {
      return 0.0;
    }
  }
  return 0.0;
};

export const expandDateRanges = (shiftsArray = []) => {
  const result = [];
  shiftsArray.forEach((s) => {
    if (isFreeEntry(s)) return;

    const startDateStr = toCleanDate(s.date);
    const endDateStr = toCleanDate(s.end_date || s.date);
    const computedType = detectShiftCategory(s);

    if (!startDateStr) return;

    if (startDateStr === endDateStr || !s.end_date) {
      result.push({
        ...s,
        date: startDateStr,
        shift_type: computedType,
        type: computedType,
      });
    } else {
      let currentStr = startDateStr;
      let safetyCounter = 0;
      while (currentStr <= endDateStr && safetyCounter < 365) {
        result.push({
          ...s,
          date: currentStr,
          shift_type: computedType,
          type: computedType,
        });
        const [y, m, d] = currentStr.split("-").map(Number);
        const nextDate = new Date(y, m - 1, d + 1);
        currentStr = `${nextDate.getFullYear()}-${String(
          nextDate.getMonth() + 1,
        ).padStart(2, "0")}-${String(nextDate.getDate()).padStart(2, "0")}`;
        safetyCounter++;
      }
    }
  });
  return result;
};

export const groupContiguousShifts = (shiftsList = []) => {
  const sorted = [...shiftsList]
    .filter((s) => !isFreeEntry(s))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const result = [];
  let i = 0;

  while (i < sorted.length) {
    const current = sorted[i];
    const cat = detectShiftCategory(current);
    const isLeave = cat === "urlaub" || cat === "krank";

    if (!isLeave) {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
        calculatedHours: calculateShiftHours(current),
      });
      i++;
      continue;
    }

    const group = [current];
    let j = i + 1;
    while (j < sorted.length) {
      const next = sorted[j];
      const nextCat = detectShiftCategory(next);
      const currStatus = (current.approval_status || "pending").toLowerCase();
      const nextStatus = (next.approval_status || "pending").toLowerCase();

      const currD = new Date(group[group.length - 1].date);
      const nextD = new Date(next.date);
      const diffDays = Math.round((nextD - currD) / (1000 * 60 * 60 * 24));

      if (cat === nextCat && currStatus === nextStatus && diffDays === 1) {
        group.push(next);
        j++;
      } else {
        break;
      }
    }

    if (group.length > 1) {
      const startDate = formatDate(group[0].date);
      const endDate = formatDate(group[group.length - 1].date);
      result.push({
        ...current,
        isGroup: true,
        groupItems: group,
        displayDate: `${startDate} bis ${endDate} (${group.length} Tage)`,
        calculatedHours: 0,
      });
    } else {
      result.push({
        ...current,
        isGroup: false,
        displayDate: formatDate(current.date),
        calculatedHours: 0,
      });
    }
    i = j;
  }
  return result.reverse();
};

export const downloadCSVFile = (filename, lines) => {
  const csvContent = "data:text/csv;charset=utf-8," + lines.join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
