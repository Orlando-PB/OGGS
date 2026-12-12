(() => {
  globalThis.__ggs.registry.push({
    id: 'lying-signs',
    name: 'Lying signs',
    description: 'Rewrites the text on signs.',
    keywords: ['language', 'gibberish', 'fake text', 'scrambled', 'writing'],
    section: 'streetview',
    defaultEnabled: false,
    options: [
      // index into WORDS in main.js; 0 picks one per panorama
      {
        key: 'script',
        label: 'Script to write in',
        type: 'select',
        default: 0,
        choices: [
          'Random',
          'Thai',
          'Georgian',
          'Korean',
          'Arabic',
          'Cyrillic',
          'Greek',
          'Hebrew',
          'Japanese',
          'Hindi',
          'Armenian',
          'English (wrong words)',
          'German',
          'Spanish',
          'French',
          'Minecraft',
        ].map((label, value) => ({ value, label })),
      },
    ],
  });
})();
