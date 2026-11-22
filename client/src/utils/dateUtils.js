export const formatDate = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return String(isoString);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export const getTodayLocalYMD = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const toCleanDate = (val) => {
  if (!val) return "";
  const str = String(val);

  if (str.includes("T")) {
    const dateObj = new Date(str);
    if (!isNaN(dateObj.getTime())) {
      const year = dateObj.getFullYear();
      const month = String(dateObj.getMonth() + 1).padStart(2, "0");
      const day = String(dateObj.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  if (str.length >= 10 && str.includes("-")) {
    return str.substring(0, 10);
  }

  return str.substring(0, 10);
};

export const getDatesBetween = (startYMD, endYMD) => {
  const dates = [];
  if (!startYMD) return dates;
  const end = endYMD && endYMD >= startYMD ? endYMD : startYMD;
  let current = startYMD;
  let guard = 0;

  while (current <= end && guard < 365) {
    dates.push(current);
    const [y, m, d] = current.split("-").map(Number);
    const next = new Date(y, m - 1, d + 1);
    current = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(
      2,
      "0",
    )}-${String(next.getDate()).padStart(2, "0")}`;
    guard++;
  }
  return dates;
};

export const getCurrentWorkWeekMonToFri = () => {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + diffToMonday,
  );

  const workDays = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + i,
    );
    workDays.push(toCleanDate(d));
  }
  return workDays;
};

export const isWithinTimeFilter = (
  dateVal,
  timeFilter,
  selectedMonth,
  selectedYear,
) => {
  if (!dateVal) return false;
  const dateStr = toCleanDate(dateVal);

  if (timeFilter === "monthly") return dateStr.startsWith(selectedMonth);
  if (timeFilter === "yearly") return dateStr.startsWith(selectedYear);
  if (timeFilter === "weekly") {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

    const firstDayOfWeek = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + diffToMonday,
      0,
      0,
      0,
      0,
    );
    const lastDayOfWeek = new Date(firstDayOfWeek);
    lastDayOfWeek.setDate(lastDayOfWeek.getDate() + 6);
    lastDayOfWeek.setHours(23, 59, 59, 999);

    const shiftDate = new Date(dateStr);
    return shiftDate >= firstDayOfWeek && shiftDate <= lastDayOfWeek;
  }
  return true;
};
