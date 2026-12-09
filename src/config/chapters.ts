import type { SceneId } from '../engine/types'

export interface ChapterIndexItem {
  id: SceneId
  roman: string
  shortLabel: string
  fullLabel: string
}

export const CHAPTER_INDEX_ITEMS: ChapterIndexItem[] = [
  { id: 'hero', roman: 'I', shortLabel: 'Home', fullLabel: 'Moksha X' },
  { id: 'universe', roman: 'II', shortLabel: 'Decade', fullLabel: 'The Tenth Edition' },
  { id: 'arenas', roman: 'III', shortLabel: 'Arenas', fullLabel: 'Arenas' },
  { id: 'guests', roman: 'IV', shortLabel: 'Artists', fullLabel: 'Artists & Archive' },
  { id: 'chairman', roman: 'V', shortLabel: 'Visit', fullLabel: 'Plan Your Visit' },
  { id: 'rebirth', roman: 'VI', shortLabel: 'Phoenix', fullLabel: 'The Phoenix Returns' },
  { id: 'excited', roman: 'VII', shortLabel: 'Passes', fullLabel: 'Passes & Entry' },
]
