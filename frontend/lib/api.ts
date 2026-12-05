import axios from "axios";

type TokenGetter = () => Promise<string | null>;

let getToken: TokenGetter = async () => null;

export const setTokenGetter = (fn: TokenGetter) => {
  getToken = fn;
};

export const api = axios.create();

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
