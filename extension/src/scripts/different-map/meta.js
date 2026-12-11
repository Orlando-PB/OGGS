(() => {
  globalThis.__ggs.registry.push({
    id: 'different-map',
    name: 'Different map',
    description: 'Guess on Pangea. Your pin goes where that bit of land is today.',
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time; the others move, add or score pins on the real
    // world map, which this one hides
    excludes: [
      'draw-guess',
      'flag-guess',
      'jack-guess',
      'in-country',
      'ocean',
      'guesses',
      'wobble',
      'drift',
      'distance',
      'lat-band',
      'lng-band',
      'radius',
      'liar',
      'blind',
    ],
    // the guess map is hidden, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [
      {
        key: 'map',
        label: 'Map',
        type: 'select',
        default: 'pangea',
        // each is app/maps/<value>.json, made by dev/tools/pangea/build.mjs
        choices: [{ value: 'pangea', label: 'Pangea (200 million years ago)' }],
      },
      {
        key: 'projection',
        label: 'Projection',
        type: 'select',
        default: 'mercator',
        // each is an entry in app/projections.js
        choices: [
          { value: 'mercator', label: 'Mercator' },
          { value: 'equal-earth', label: 'Equal Earth' },
          { value: 'plate-carree', label: 'Plate carrée' },
        ],
      },
      { key: 'borders', label: 'Show modern borders', type: 'checkbox', default: true },
    ],
  });
})();
