export const moods = { neutral: '平静', happy: '欣喜', sad: '难过', angry: '生气', thinking: '思索', embarrassed: '局促', smirk: '轻笑', confused: '疑惑' }
export type Mood = keyof typeof moods
export type Role = 'trip' | 'grace'

export const poses = {
  // 眉心高度、眼睛开度、嘴角、头部倾角、视线偏移
  neutral: [0, 1, 1, 0, 0], happy: [3, .8, 10, 3, 0],
  sad: [7, .75, -7, -5, 1], angry: [-7, .72, -4, 2, 0],
  thinking: [2, .86, 0, 5, -4], embarrassed: [4, .82, 3, -4, 4],
  smirk: [-1, .74, 7, -3, 1], confused: [4, 1.12, -1, 6, 0],
}
