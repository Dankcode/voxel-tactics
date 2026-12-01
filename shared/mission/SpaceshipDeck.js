// Legacy compatibility shim: Spaceship Deck has been rethemed to Black-Site Prison (PrisonBlock.js).
import { PRISON_BLOCK_ID, buildPrisonBlock } from './PrisonBlock.js';

export const SPACESHIP_DECK_ID = PRISON_BLOCK_ID;
export const buildSpaceshipDeck = buildPrisonBlock;
export { PRISON_BLOCK_ID, buildPrisonBlock };
