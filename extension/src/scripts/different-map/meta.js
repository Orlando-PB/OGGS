(() => {
  globalThis.__ggs.registry.push({
    id: 'different-map',
    name: 'Different map',
    description:
      'Guess on the world as it was, from Rodinia to 50 million years from now. Your pin goes where that land is today.',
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
      // one stop per era in app/maps/eras.json (dev/tools/pangea/build.mjs's ERAS), same labels
      {
        key: 'era',
        label: 'When',
        type: 'slider',
        min: 0,
        max: 10,
        default: 5,
        steps: [
          'Rodinia, 1000 million years ago',
          '750 million years ago',
          'Gondwana, 540 million years ago',
          '400 million years ago',
          '300 million years ago',
          'Pangea, 200 million years ago',
          '150 million years ago',
          '100 million years ago',
          'Dinosaurs die out, 66 million years ago',
          'Today',
          '50 million years from now',
        ],
      },
      { key: 'borders', label: 'Show country outlines', type: 'checkbox', default: false },
    ],
  });
})();
