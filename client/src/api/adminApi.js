import apiClient from "./apiClient";

export const getAttendanceSummary = async () => {
  const res = await apiClient.get("/admin/attendance-summary");
  return res.data;
};

export const shareAttendanceReport = async (payload) => {
  const res = await apiClient.post("/admin/share-attendance-report", payload);
  return res.data;
};

export const approveLeave = async (payload) => {
  const res = await apiClient.patch("/admin/approve-leave", payload);
  return res.data;
};

export const getPendingLeaves = async () => {
  const res = await apiClient.get("/admin/pending-leaves");
  return res.data;
};

export const getAdminUsers = async () => {
  const res = await apiClient.get("/admin/users");
  return res.data;
};

export const createAdminUser = async (payload) => {
  const res = await apiClient.post("/admin/users", payload);
  return res.data;
};

export const resetUserPassword = async (userId, newPassword) => {
  const res = await apiClient.put(`/admin/users/${userId}/reset-password`, {
    newPassword,
  });
  return res.data;
};

export const getAdminKpis = async () => {
  const res = await apiClient.get("/admin/kpis");
  return res.data;
};

export const getAdminShifts = async () => {
  const res = await apiClient.get("/admin/shifts");
  return res.data;
};

export const updateAdminShift = async (id, role, payload) => {
  const res = await apiClient.put(`/admin/shifts/${id}`, {
    ...payload,
    role,
  });
  return res.data;
};

export const deleteAdminShift = async (id, role) => {
  const res = await apiClient.delete(`/admin/shifts/${id}`, {
    params: { role },
  });
  return res.data;
};

export const getVehicleDamages = async () => {
  const res = await apiClient.get("/admin/vehicle-damages");
  return res.data;
};

export const updateVehicleDamage = async (id, payload) => {
  const res = await apiClient.put(`/admin/vehicle-damages/${id}`, payload);
  return res.data;
};

export const resolveVehicleDamage = async (id) => {
  const res = await apiClient.patch(`/admin/vehicle-damages/${id}/resolve`, {});
  return res.data;
};

export const deleteVehicleDamage = async (id) => {
  const res = await apiClient.delete(`/admin/vehicle-damages/${id}`);
  return res.data;
};

// KFZ / Fleet Vehicles API
export const getAdminVehicles = async () => {
  const res = await apiClient.get("/admin/kfz");
  return res.data;
};

export const createAdminVehicle = async (payload) => {
  const res = await apiClient.post("/admin/kfz", payload);
  return res.data;
};

export const updateAdminVehicle = async (id, payload) => {
  const res = await apiClient.put(`/admin/kfz/${id}`, payload);
  return res.data;
};

export const deleteAdminVehicle = async (id) => {
  const res = await apiClient.delete(`/admin/kfz/${id}`);
  return res.data;
};
