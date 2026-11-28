export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
export const PHONE_REGEX = /^\+?[0-9\s\-().]{7,20}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function isStrongPassword(value: string): boolean {
  return PASSWORD_REGEX.test(value);
}

export function isValidPhoneNumber(value: string): boolean {
  return PHONE_REGEX.test(value.trim());
}

export function isHttpOrHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
