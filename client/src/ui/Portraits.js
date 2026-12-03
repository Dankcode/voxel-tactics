import { characterArtId } from '../units/CharacterArt.js';

export function portraitSrc(unit) { return `/assets/characters/${characterArtId(unit?.art || unit?.type)}/portrait.png`; }
