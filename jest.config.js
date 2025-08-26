/* eslint-disable */

const { createDefaultPreset } = require('ts-jest');

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js'],
  maxWorkers: 1,
  clearMocks: true,
  coverageDirectory: 'coverage',
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.test.ts'],
  moduleNameMapper: {
    '^nodemailer$': '<rootDir>/src/__mocks__/nodemailer.ts',
  },
  reporters: [
    'default',
    [
      'jest-html-reporters',
      {
        publicPath: './reports',
        filename: 'report.html',
        pageTitle: 'Test Report',
        expand: true, // suite'leri açık başlat
        includeFailureMsg: true, // hata mesajlarını göster
        includeConsoleLog: true, // console.log çıktısını ekle
      },
    ],
  ],
};
