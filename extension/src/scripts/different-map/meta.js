(() => {
  globalThis.__ggs.registry.push({
    id: 'different-map',
    name: 'Different map',
    description: 'Guess on prehistoric Earth.',
    keywords: ['pangea', 'dinosaurs', 'ancient', 'continents', 'tectonic plates', 'supercontinent'],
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
          'Rodinia',
          '750M years ago',
          'Gondwana',
          '400M years ago',
          '300M years ago',
          'Pangea',
          '150M years ago',
          '100M years ago',
          'Dinosaurs',
          'Today',
          'In 50M years',
        ],
      },
      { key: 'borders', label: 'Country outlines', type: 'checkbox', default: false },
    ],
  });
})();
