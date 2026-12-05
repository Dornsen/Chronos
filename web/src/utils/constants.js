export const EVENT_CATEGORIES = ["arrangement", "reminder", "task"];

export const EVENT_CATEGORY_LABELS = {
  arrangement: "Arrangement",
  reminder: "Reminder",
  task: "Task",
};

export const ACCESS_LABELS = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};


export const CALENDAR_COLOR_OPTIONS = [
  { value: "#f5c6ec", label: "Pink" },
  { value: "#b8a4f4", label: "Purple" },
  { value: "#f7bb9a", label: "Peach" },
  { value: "#a8edd0", label: "Mint" },
  { value: "#f26b7a", label: "Red" },
];

export const DEFAULT_REGION = "UA";
export const DEFAULT_CALENDAR_COLOR = "#b8a4f4";

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const INVITE_STATUS_LABELS = {
  draft: "Will be invited",
  pending: "Pending",
  accepted: "Accepted",
  declined: "Declined",
};