import apiClient from "./apiClient";

export const getLeaveStats = async () => {
  const res = await apiClient.get("/leave-stats");
  return res.data;
};

export const getNotifications = async () => {
  const res = await apiClient.get("/notifications");
  return res.data;
};

export const markNotificationsRead = async () => {
  const res = await apiClient.patch("/notifications/read");
  return res.data;
};

export const createShift = async (payload) => {
  const res = await apiClient.post("/shifts", payload);
  return res.data;
};

export const uploadDamagePhoto = async (formData) => {
  const res = await apiClient.post("/upload-damage-photo", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return res.data;
};

export const getReportedDamages = async () => {
  return { success: true, damages: [] };
};

export const getVehicles = async () => {
  const res = await apiClient.get("/kfz");
  return res.data;
};
