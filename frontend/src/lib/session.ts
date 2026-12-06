// sessionStorage is per browser tab, so a teacher and a student can be
// signed in at the same time in two tabs without overwriting each other.
const KEY = "ewd_token";

export function getToken() {
  return sessionStorage.getItem(KEY);
}

export function setToken(token: string) {
  sessionStorage.setItem(KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(KEY);
}
