/** Lowercase "#rrggbb". */
export type Hex = string

export interface Cell {
  hex: Hex
  locked: boolean
}

export interface GridSize {
  rows: number
  cols: number
}

export interface GridState extends GridSize {
  cells: Cell[]
}

/** Returns a float in [0, 1). */
export type Rng = () => number

export type ModeId =
  | 'random'
  | 'vibrant'
  | 'pastel'
  | 'dark'
  | 'earthy'
  | 'analogous'
  | 'monochrome'
  | 'complementary'
  | 'triadic'
  | 'gradient'

export interface Mode {
  id: ModeId
  label: string
  hint: string
}

export type SortKey = 'hue' | 'lightness'
