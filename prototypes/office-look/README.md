# Office look and feel (TIN-3)

A throwaway prototype for choosing a visual style and trying a rough office. Not the start of the real app.

```sh
npm install
npm run build   # writes two self-contained pages to dist/
npm run check   # checks walking routes and runs simulated working days
```

- `dist/office-look.html`: one desk in three styles, e.g. `#style=toon&state=failed&time=evening`
- `dist/office-plan.html`: the whole office, e.g. `#projects=3&view=boss&do=needs,needs,work&skip=20&run=0`

## Growing the office

Each area in `src/plan/areas.js` describes its own furniture, obstacles and places to be. `src/plan/office.js`
arranges them; the floor, walls, windows and walking routes follow from that.

- **Another project:** raise the project count. Four fit side by side, then a new row starts.
- **Another area or game:** write a function like `playSpace()`, `add()` it in `makeOffice`, and list its places
  under `PLACES` so people use them.

## Credits

Models in `assets/` are CC0 and only used by the style page: furniture by [Kenney](https://kenney.nl/assets/furniture-kit),
character by [Quaternius](https://poly.pizza/m/HMnuH5geEG), trimmed with `trim-character.mjs`.
