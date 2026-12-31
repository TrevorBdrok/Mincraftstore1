import type { CatalogPropEntry, FindPropResult } from './types';

/**
 * Pairs of distinct types that MUST NEVER be substituted for one another in semantic matching.
 * E.g. a wall lamp / lantern is NOT a torch; a wrench is NOT a knife; a tablet is NOT a paper note.
 */
const FORBIDDEN_SUBSTITUTION_GROUPS: Array<[string[], string[]]> = [
  [
    ['лампа', 'лампочка', 'светильник', 'фонарь', 'плафон', 'lamp', 'lantern', 'bulb', 'light_fixture'],
    ['факел', 'torch', 'огонь на палке', 'смоляной факел'],
  ],
  [
    ['ключ', 'гаечный ключ', 'wrench', 'spanner', 'инструмент'],
    ['нож', 'кинжал', 'клинок', 'лезвие', 'knife', 'dagger', 'blade'],
  ],
  [
    ['меч', 'двуручный меч', 'sword', 'greatsword', 'клинок'],
    ['посох', 'жезл', 'staff', 'wand'],
  ],
  [
    ['планшет', 'терминал', 'экран', 'tablet', 'datapad'],
    ['бумага', 'документ', 'записка', 'письмо', 'note', 'document', 'paper', 'letter'],
  ],
  [
    ['кружка', 'чашка', 'стакан', 'mug', 'cup'],
    ['бутылка', 'зелье', 'флакон', 'колба', 'potion', 'bottle', 'flask'],
  ],
  [
    ['хлеб', 'буханка', 'батон', 'bread', 'loaf'],
    ['кружка', 'чашка', 'вода', 'кофе', 'mug', 'cup'],
  ],
];

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9_\s-]/gi, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .trim();
}

function tokenize(str: string): string[] {
  return normalize(str)
    .split(' ')
    .filter((t) => t.length >= 2);
}

/**
 * Checks whether a query and candidate prop belong to opposite sides of a forbidden substitution pair.
 */
function isForbiddenSubstitution(queryNorm: string, prop: CatalogPropEntry): boolean {
  const propTokens = [
    normalize(prop.id),
    normalize(prop.name_ru),
    normalize(prop.name_en),
    normalize(prop.distinctType),
    ...prop.synonyms.map(normalize),
  ].join(' ');

  for (const [groupA, groupB] of FORBIDDEN_SUBSTITUTION_GROUPS) {
    const qInA = groupA.some((kw) => queryNorm.includes(normalize(kw)));
    const qInB = groupB.some((kw) => queryNorm.includes(normalize(kw)));
    const pInA = groupA.some((kw) => propTokens.includes(normalize(kw)));
    const pInB = groupB.some((kw) => propTokens.includes(normalize(kw)));

    if ((qInA && !qInB && pInB && !pInA) || (qInB && !qInA && pInA && !pInB)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes conservative similarity between normalized query and prop text.
 * Never returns high score for unrelated words or different archetypes.
 */
function computeSemanticScore(queryNorm: string, prop: CatalogPropEntry): number {
  if (isForbiddenSubstitution(queryNorm, prop)) return 0;

  const qTokens = tokenize(queryNorm);
  if (qTokens.length === 0) return 0;

  const candidates = [prop.name_ru, prop.name_en, ...prop.synonyms].map(normalize);
  let best = 0;

  for (const cand of candidates) {
    const cTokens = tokenize(cand);
    if (cTokens.length === 0) continue;

    let matchedWeight = 0;
    for (const qt of qTokens) {
      for (const ct of cTokens) {
        if (qt === ct) {
          matchedWeight += 1.0;
          break;
        }
        // Only allow stem prefix match for words >= 4 chars (avoids "клю" / "нож" accidents)
        if (qt.length >= 4 && ct.length >= 4) {
          const prefixLen = Math.min(qt.length, ct.length, 5);
          if (qt.slice(0, prefixLen) === ct.slice(0, prefixLen)) {
            const lenRatio = Math.min(qt.length, ct.length) / Math.max(qt.length, ct.length);
            if (lenRatio >= 0.65) {
              matchedWeight += 0.8 * lenRatio;
              break;
            }
          }
        }
      }
    }

    const denom = Math.max(qTokens.length, cTokens.length);
    const score = matchedWeight / denom;
    if (score > best) best = score;
  }

  return best;
}

/**
 * Strict prop resolver:
 * 1) Exact match by id, name_ru, or name_en
 * 2) Exact match by synonym
 * 3) Safe close-meaning match (score >= 0.68, never across distinctType forbidden pairs)
 * 4) Otherwise returns not_in_catalog with an explicit request: "нужна модель: <name>"
 */
export function findPropInList(name: string, props: CatalogPropEntry[]): FindPropResult {
  const raw = String(name ?? '').trim();
  if (!raw) {
    return {
      found: false,
      matchKind: 'not_in_catalog',
      query: '',
      prop: null,
      score: 0,
      missingRequest: 'нужна модель: (пустое название)',
      reason: 'Пустой запрос предмета',
    };
  }

  const qId = normalizeId(raw);
  const qNorm = normalize(raw);

  // Strip instance suffixes like "lamp_corner" -> don't silently map unrelated names,
  // only allow exact matches first.
  for (const prop of props) {
    if (
      normalizeId(prop.id) === qId ||
      normalize(prop.id) === qNorm ||
      normalize(prop.name_ru) === qNorm ||
      normalize(prop.name_en) === qNorm
    ) {
      return {
        found: true,
        matchKind: 'exact',
        query: raw,
        prop,
        score: 1.0,
      };
    }
  }

  // 2) Exact synonym match
  for (const prop of props) {
    if (prop.synonyms.some((syn) => normalize(syn) === qNorm)) {
      if (isForbiddenSubstitution(qNorm, prop)) continue;
      return {
        found: true,
        matchKind: 'synonym',
        query: raw,
        prop,
        score: 0.95,
      };
    }
  }

  // 3) Close semantic match (strictly guarded against cross-type substitution)
  let bestProp: CatalogPropEntry | null = null;
  let bestScore = 0;
  for (const prop of props) {
    const score = computeSemanticScore(qNorm, prop);
    if (score > bestScore) {
      bestScore = score;
      bestProp = prop;
    }
  }

  if (bestProp && bestScore >= 0.68) {
    return {
      found: true,
      matchKind: 'semantic',
      query: raw,
      prop: bestProp,
      score: Number(bestScore.toFixed(3)),
    };
  }

  // 4) Explicitly NOT in catalog — never substitute a similar-looking prop!
  return {
    found: false,
    matchKind: 'not_in_catalog',
    query: raw,
    prop: null,
    score: Number(bestScore.toFixed(3)),
    missingRequest: `нужна модель: ${raw}`,
    reason: bestProp
      ? `нет в каталоге (ближайший «${bestProp.name_ru}» отклонён: ${Math.round(bestScore * 100)}% < 68%)`
      : 'нет в каталоге',
  };
}
