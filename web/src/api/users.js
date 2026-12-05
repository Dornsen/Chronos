import { apiRequest, authHeaders } from "./client";

export function updateMe(token, body) {
  return apiRequest("/api/users/me", {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}