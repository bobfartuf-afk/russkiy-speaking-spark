const KEYBOARD_ROWS = ["qwerty", "asdfgh", "zxcvbn", "qazwsx", "123456", "654321", "password", "йцукен", "фывапр"];

/** Подсказка под полем пароля; null — пароль годится. */
export function passwordHint(password: string): string | null {
  if (!password) return null;
  if (password.length < 8) return "Пароль должен быть не короче 8 символов";
  const lower = password.toLowerCase();
  if (KEYBOARD_ROWS.some((row) => lower.includes(row))) {
    return "В пароле есть клавиатурный ряд вроде qwerty или asdfgh — такие пароли есть в базах утечек. Придумайте другой.";
  }
  if (!/\d/.test(password) || !/[^\p{L}\d]/u.test(password)) {
    return "Пароль слишком простой — добавьте цифры и спецсимволы";
  }
  return null;
}

export function accountCreationErrorMessage(error: { code?: string | undefined; message?: string | undefined; status?: number | undefined }): string {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();
  if (code === "weak_password" || message.includes("weak") || message.includes("pwned")) {
    return "Пароль слишком простой или встречался в утечках. Придумайте другой: без рядов вроде qwerty и asdfgh, с цифрами и спецсимволами.";
  }
  if (code === "email_exists" || code === "user_already_exists" || message.includes("already")) {
    return "Пользователь с такой почтой уже зарегистрирован";
  }
  if (code === "email_address_invalid" || code === "validation_failed" || (message.includes("email") && message.includes("invalid"))) {
    return "Почтовый адрес не принят. Проверьте, нет ли в нём опечатки.";
  }
  if (error.status === 429 || code.includes("rate_limit")) {
    return "Не нажимайте на сайте слишком быстро. Подождите минуту и попробуйте снова.";
  }
  if (message.includes("database error")) {
    return "Не удалось сохранить профиль. Возможно, такой ник уже занят — попробуйте другой.";
  }
  return "Не удалось создать учётную запись. Обновите капчу и попробуйте ещё раз.";
}

/** Достаёт понятный текст из ошибки сервера, включая ошибки проверки полей. */
export function readableError(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  const text = error.message.trim();
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(text);
      const first: unknown = Array.isArray(parsed) ? parsed[0] : parsed;
      if (first && typeof first === "object" && "message" in first && typeof first.message === "string") return first.message;
    } catch {
      return fallback;
    }
    return fallback;
  }
  return text;
}
