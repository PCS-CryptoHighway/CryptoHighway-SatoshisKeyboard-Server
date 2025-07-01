/* eslint-disable */

const { createDefaultPreset } = require('ts-jest');

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'], // user.test.ts gibi dosyaları otomatik bulur
  moduleFileExtensions: ['ts', 'js'],
  clearMocks: true, // her test sonrası otomatik mock sıfırlama
  coverageDirectory: 'coverage', // coverage çıktısı
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.test.ts'], // coverage hedefi
};
