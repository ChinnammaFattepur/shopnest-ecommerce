import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5001/api",
  headers: {
    "Content-Type": "application/json"
  }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("sn-token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    const isAuthAttempt = url.includes("/auth/login") || url.includes("/auth/register");
    const isInactiveAccount = status === 403 && /account has been deactivated/i.test(error.response?.data?.message || "");

    if (((status === 401 && !isAuthAttempt) || isInactiveAccount) && localStorage.getItem("sn-token")) {
      localStorage.removeItem("sn-token");
      localStorage.removeItem("sn-user");
      window.dispatchEvent(new CustomEvent("sn-unauthorized"));
    }

    return Promise.reject(error);
  }
);

export default api;
