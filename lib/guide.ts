/** Study state for the orientation tours on /guide: `{ date }` of the day each was marked read. */
export const guideKey = (id: string) => `guide:${id}`
export const GUIDE_TOURS = ['day', 'builds'] as const
export type GuideTour = (typeof GUIDE_TOURS)[number]
