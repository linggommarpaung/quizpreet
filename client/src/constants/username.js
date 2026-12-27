// client/src/constants/username.js
export const USERNAME_MAX_LENGTH = 15;
export const USERNAME_MIN_LENGTH = 3;

export const sanitizeUsernameInput = (value = '') =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, USERNAME_MAX_LENGTH);
