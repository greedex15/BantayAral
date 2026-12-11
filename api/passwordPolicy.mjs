export function getPasswordPolicyError(password) {
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must be 72 UTF-8 bytes or fewer.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter (A–Z).';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter (a–z).';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number (0–9).';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return null;
}

export function meetsPasswordPolicy(password) {
  return getPasswordPolicyError(password) === null;
}
