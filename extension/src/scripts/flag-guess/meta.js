(() => {
  globalThis.__ggs.registry.push({
    id: 'flag-guess',
    name: 'Draw the flag',
    description: 'Paint the flag, then guess inside the country it matches.',
    keywords: ['stripes', 'banner', 'vexillology', 'national flag', 'palette'],
    section: 'guessing',
    defaultEnabled: false,
    // one board over the guess map at a time, and one script greying out the map
    excludes: ['draw-guess', 'jack-guess', 'in-country'],
    // the guess map is hidden while painting, so its leftover Google bits go too
    turnsOn: [{ id: 'clean', key: 'google' }],
    options: [
      {
        key: 'forceInside',
        label: 'Guess must go inside the matched country',
        type: 'checkbox',
        default: true,
      },
      {
        key: 'ai',
        label: 'AI',
        type: 'checkbox',
        default: true,
      },
    ],
  });
})();
