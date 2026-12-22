import type { StoryBible, StoryPartFile } from './storyTypes';

export const DEFAULT_STORY_ID = 'last_loaf';

export function formatPartFilename(partNum: number): string {
  return `part_${String(partNum).padStart(2, '0')}.json`;
}

export async function loadStoryBible(storyId = DEFAULT_STORY_ID): Promise<StoryBible | null> {
  try {
    const res = await fetch(`/story/${storyId}/bible.json`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as StoryBible;
  } catch {
    return null;
  }
}

/**
 * Lazily loads a single story part JSON file on demand (never loads all 40 at once).
 */
export async function loadStoryPart(
  partNum: number,
  storyId = DEFAULT_STORY_ID
): Promise<StoryPartFile | null> {
  try {
    const res = await fetch(`/story/${storyId}/${formatPartFilename(partNum)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as StoryPartFile;
  } catch {
    return null;
  }
}

export async function loadStoryNotes(storyId = DEFAULT_STORY_ID): Promise<string> {
  try {
    const res = await fetch(`/story/${storyId}/notes.md`, { cache: 'no-store' });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  }
}
