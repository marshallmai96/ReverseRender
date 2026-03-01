/**
 * JSON Cleaner — auto-cleans malformed AI JSON responses
 */

const REQUIRED_KEYS = [
  'deconstructive_report',
  'reconstructive_prompt',
  'creative_prompt_1',
  'creative_prompt_2',
  'creative_prompt_3',
  'creative_prompt_4',
] as const;

export type AnalysisResult = Record<(typeof REQUIRED_KEYS)[number], string>;

export function cleanAndParseJSON(raw: string): {
  success: boolean;
  data?: AnalysisResult;
  cleaned?: string;
  error?: string;
} {
  let cleaned = raw.trim();

  // Strip markdown code blocks (```json ... ``` or ``` ... ```)
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');

  // Remove any leading/trailing backticks
  cleaned = cleaned.replace(/^`+|`+$/g, '');

  // Trim again
  cleaned = cleaned.trim();

  // Remove trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');

  // Fix escaped quote issues — replace \" with "
  // But only if outside of already-valid strings (basic approach)
  // This handles the common case of double-escaped quotes
  cleaned = cleaned.replace(/\\\\"/g, '\\"');

  // Try to extract JSON object if there's surrounding text
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    cleaned = jsonMatch[0];
  }

  try {
    const parsed = JSON.parse(cleaned);

    // Auto-flatten objects into strings for required keys
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, any>;
      REQUIRED_KEYS.forEach(key => {
        if (record[key] && typeof record[key] === 'object') {
          // Format object as a detailed string: "Key: Value\nKey: Value..."
          record[key] = Object.entries(record[key])
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n\n');
        }
      });
    }

    const validation = validateAnalysisJSON(parsed);
    if (validation.valid) {
      return { success: true, data: parsed as AnalysisResult, cleaned };
    }
    return { success: false, error: validation.error, cleaned };
  } catch (e) {
    return {
      success: false,
      error: `JSON parse failed: ${(e as Error).message}`,
      cleaned,
    };
  }
}

function validateAnalysisJSON(obj: unknown): { valid: boolean; error?: string } {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, error: 'Response is not a JSON object' };
  }

  const record = obj as Record<string, unknown>;
  const keys = Object.keys(record);

  // Check for required keys
  for (const key of REQUIRED_KEYS) {
    if (!(key in record)) {
      return { valid: false, error: `Missing required key: "${key}"` };
    }
    if (!record[key] || typeof record[key] !== 'string' || (record[key] as string).trim() === '') {
      return { valid: false, error: `Key "${key}" must be a non-empty string` };
    }
  }

  // Check for extra keys
  const extraKeys = keys.filter((k) => !(REQUIRED_KEYS as readonly string[]).includes(k));
  if (extraKeys.length > 0) {
    return { valid: false, error: `Unexpected extra keys: ${extraKeys.join(', ')}` };
  }

  return { valid: true };
}
