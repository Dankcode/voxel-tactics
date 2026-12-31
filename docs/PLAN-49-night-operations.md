# Plan 49 — Operations at night

State: 31 December 2026. Asked for: most operations at night or near night, a cool darker tone, more ambient shadows without much cost.

## Time of day

`shared/build/Hours.js`, called once for every generated map (`composeSite`). The hour comes from map and seed, the same for all players.

| Hour | Share | Light |
|---|---|---|
| Night | 70 % | Cool moonlight, dark blue sky |
| Dusk | 20 % | Blue hour, a little violet |
| Dawn | 10 % | Before sunrise, grey blue |

- The colours of a map's own sky are kept as a hint (40 %) at night brightness: a red moon stays reddish, the sea greenish.
- Halls without a sky (pool, aquarium, archive) keep their colours at about 60 % light.
- Shares and colours: `HOURS`. A time chosen in the test ground, day too, still works and then ignores the map's own sky.
- Painted maps (Frost Stop and the other splat maps) are not changed: their light is in the painting.
- Light changes no rule on these maps.

## Ambient shadow

- `LightGrid.enclose` (`Looks.js`) works out how enclosed each square metre is: narrow lanes, feet of tall walls and corners get darker,
  places near a lamp do not. The result goes into the light texture that was read anyway, so nothing is added per frame. Calculated once
  at load, after destruction only around the change. Strength: `CLOSED`.
- The shadows at the ground (Plan 48) are 20 % stronger at night, dusk and dawn.
- Unlit rooms nobody has looked into are less black than before, so cover stays readable.

Tests: `hours.test.js`, `enclosed-light.test.js`.
