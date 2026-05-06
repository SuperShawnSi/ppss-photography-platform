export type PersonDictionaryItem = {
  id: string;
  displayName: string;
  aliases: string[];
  notes?: string;
  isActive: boolean;
};

const EMPTY_DICTIONARY: PersonDictionaryItem[] = [];

export function getPersonDictionary(env: NodeJS.ProcessEnv = process.env): PersonDictionaryItem[] {
  const raw = env.AI_PERSON_DICTIONARY_JSON;
  if (!raw) {
    return EMPTY_DICTIONARY;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return EMPTY_DICTIONARY;
    }

    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") {
        return [];
      }

      const candidate = item as Partial<PersonDictionaryItem>;
      if (typeof candidate.id !== "string" || typeof candidate.displayName !== "string") {
        return [];
      }

      return [
        {
          id: candidate.id,
          displayName: candidate.displayName.trim(),
          aliases: Array.isArray(candidate.aliases)
            ? candidate.aliases.filter((value): value is string => typeof value === "string").map((value) => value.trim()).filter(Boolean)
            : [],
          notes: typeof candidate.notes === "string" ? candidate.notes.trim() : undefined,
          isActive: candidate.isActive !== false,
        },
      ];
    });
  } catch {
    return EMPTY_DICTIONARY;
  }
}

export function findPersonDictionaryMatch(
  displayName: string,
  dictionary: PersonDictionaryItem[],
): PersonDictionaryItem | null {
  const normalized = normalizeLookup(displayName);
  if (!normalized) {
    return null;
  }

  for (const item of dictionary) {
    if (!item.isActive) continue;

    if (normalizeLookup(item.displayName) === normalized) {
      return item;
    }

    if (item.aliases.some((alias) => normalizeLookup(alias) === normalized)) {
      return item;
    }
  }

  return null;
}

function normalizeLookup(value: string): string {
  return value.trim().toLowerCase();
}
