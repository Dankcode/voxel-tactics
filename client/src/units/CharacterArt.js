export const ENEMY_ART = Object.freeze({
    cultist:'syndicate-gunman', archer:'syndicate-lookout', pyromancer:'syndicate-arsonist',
    brute:'syndicate-enforcer', guard:'syndicate-guard', tech:'syndicate-tech',
    risen:'syndicate-gunman', hound:'syndicate-enforcer', lampjaw:'syndicate-enforcer', thief:'syndicate-lookout', howler:'syndicate-lookout', gatebreaker:'syndicate-enforcer'
});
export function characterArtId(art) {
    return ENEMY_ART[art] || (Object.values(ENEMY_ART).includes(art) ? art : 'ranger-01');
}
