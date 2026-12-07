// Airbnb JavaScript style guide (eslint-config-airbnb-base) for a Node.js ESM project.
// Deviations are listed below, each with its reason.
module.exports = {
  root: true,
  extends: 'airbnb-base',
  env: { node: true, es2024: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  rules: {
    // Native ES modules in Node need the file extension in relative imports
    // (Airbnb assumes a bundler that adds it).
    'import/extensions': ['error', 'ignorePackages', { js: 'always' }],
    // MongoDB names its fields _id and __v.
    'no-underscore-dangle': ['error', { allow: ['_id', '__v'] }],
    // The console is the server log: Docker collects stdout/stderr.
    'no-console': 'off',
    // Named exports keep one name for a thing across all files (User, env, createApp).
    'import/prefer-default-export': 'off',
  },
  overrides: [
    {
      // Tests run requests one after another on purpose (order matters),
      // and generate test cases in loops.
      files: ['test/**/*.js'],
      rules: {
        'no-await-in-loop': 'off',
        'no-restricted-syntax': ['error', 'ForInStatement', 'LabeledStatement', 'WithStatement'],
        'no-loop-func': 'off',
      },
    },
  ],
};
