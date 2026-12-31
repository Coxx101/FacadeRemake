export const moods = { neutral: '平静', happy: '欣喜', sad: '难过', angry: '生气', thinking: '思索', embarrassed: '局促', smirk: '轻笑', confused: '疑惑' }
export type Mood = keyof typeof moods
export type Role = 'trip' | 'grace'
