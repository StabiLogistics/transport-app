import axios from "axios";

const isTabletApp = import.meta.env?.VITE_APP_MODE === "tablet";

const API_BASE_URL =
  import.meta.env?.VITE_API_URL || "http://localhost:5001/api";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor: attach Bearer token & tablet platform header
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (isTabletApp) {
      config.headers["X-Client-Platform"] = "android-tablet";
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor: auto-logout on 401 or expired token 403
let isRedirectingToLogin = false;

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";
    const msg = (
      error.response?.data?.error ||
      error.response?.data?.message ||
      ""
    ).toLowerCase();

    const isExpiredToken403 =
      status === 403 &&
      !requestUrl.includes("/admin/") &&
      !requestUrl.includes("/login") &&
      (msg.includes("token") ||
        msg.includes("expired") ||
        msg.includes("invalid") ||
        msg.includes("jwt") ||
        msg === "");

    if ((status === 401 || isExpiredToken403) && !isRedirectingToLogin) {
      isRedirectingToLogin = true;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  },
);

export default apiClient;
