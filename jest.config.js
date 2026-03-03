/* eslint-disable */

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  setupFiles: ['<rootDir>/tests/setup/test-env.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup/test-teardown.ts'],
  moduleFileExtensions: ['ts', 'js'],
  maxWorkers: 1,
  clearMocks: true,
  testTimeout: 60000,
  coverageDirectory: 'coverage',
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        diagnostics: false,
      },
    ],
  },
  moduleNameMapper: {
    '^nodemailer$': '<rootDir>/__mocks__/nodemailer.ts',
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
