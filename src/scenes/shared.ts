import { Game, newGame } from '../sim/game';

export const SAVE_KEY = 'rnr-save-v1';

/** Spilminutter pr. rigtigt sekund ved tasterne 1/2/3. */
export const SPEEDS = [10, 40, 200];

export function loadOrNewGame(): Game {
  try {
    const json = localStorage.getItem(SAVE_KEY);
    if (json) return Game.load(json);
  } catch (e) {
    console.warn('Kunne ikke indlæse gemt spil', e);
  }
  return new Game(newGame(Date.now() % 100000));
}

export function saveGame(game: Game): void {
  try {
    localStorage.setItem(SAVE_KEY, game.save());
  } catch {
    /* gem er en bekvemmelighed – ignorer fejl */
  }
}

/** Det, verdens-scenen fortæller UI-laget hvert frame. */
export interface UiState {
  game: Game;
  hint: string;
  paused: boolean;
  speed: number;
}

export type Dir = 'down' | 'up' | 'left' | 'right';
export const DIR_ROW: Record<Dir, number> = { down: 0, up: 1, left: 2, right: 3 };
