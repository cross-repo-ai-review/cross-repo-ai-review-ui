export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

// The hub applies these rules again and has the last word; checking here only saves a round trip
// and lets the form say what is wrong before anything is sent. Length counts characters, not bytes.
export function newPasswordProblem(
  password: string,
  context: { username: string; current: string },
): string | undefined {
  const length = Array.from(password).length;
  if (length < PASSWORD_MIN_LENGTH)
    return `Use at least ${String(PASSWORD_MIN_LENGTH)} characters.`;
  if (length > PASSWORD_MAX_LENGTH) return `Use at most ${String(PASSWORD_MAX_LENGTH)} characters.`;
  if (password.toLowerCase() === context.username.toLowerCase())
    return 'Do not use your username as your password.';
  if (password === context.current) return 'Choose a password different from the current one.';
  return undefined;
}
