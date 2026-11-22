import apiClient from "./apiClient";

export const loginUser = async (credentials) => {
  const res = await apiClient.post("/login", credentials);
  return res.data;
};

export const changePassword = async (payload) => {
  const res = await apiClient.put("/update-password", payload);
  return res.data;
};

export default {
  loginUser,
  changePassword,
};
