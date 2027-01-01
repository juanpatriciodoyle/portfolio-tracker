const base = require('./jest.config');

// Unit and integration tests together, measured: `TEST_DATABASE_URL=... DATABASE_URL=... npx jest -c jest.coverage.config.js --coverage`
// (the schema applied first). The database is needed: without it the integration tests skip and the limits are missed.
module.exports = {
    ...base,
    testPathIgnorePatterns: ['/node_modules/'],
    // The integration tests share one database: one file at a time.
    maxWorkers: 1,
    collectCoverageFrom: ['src/**/*.ts', '!src/tests/**', '!src/contracts/**'],
    coverageReporters: ['text-summary', 'text'],
    coverageThreshold: { global: { lines: 90, statements: 98, branches: 93, functions: 97 } }
};
