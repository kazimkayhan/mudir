export interface LocalizedErrorPayload {
  key: string;
  params?: Record<string, string | number>;
}

export function encodeLocalizedError(
  key: string,
  params?: Record<string, string | number>
): string {
  return JSON.stringify({ key, params } satisfies LocalizedErrorPayload);
}

export function parseLocalizedError(
  message: string
): LocalizedErrorPayload | null {
  if (!message.startsWith("{")) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(message);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "key" in parsed &&
      typeof parsed.key === "string"
    ) {
      const params =
        "params" in parsed &&
        typeof parsed.params === "object" &&
        parsed.params !== null
          ? (parsed.params as Record<string, string | number>)
          : undefined;
      return { key: parsed.key, params };
    }
  } catch {
    return null;
  }
  return null;
}
