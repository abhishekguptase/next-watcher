import { useWindowDimensions } from 'react-native'

/** How many posters fit side by side, and how wide each one is. */
export function useGrid(gap = 14) {
  const { width } = useWindowDimensions(), columns = Math.max(3, Math.floor((width - 28) / 135))
  return { columns, gap, W: Math.floor((width - 40 - (columns - 1) * gap) / columns) }
}
