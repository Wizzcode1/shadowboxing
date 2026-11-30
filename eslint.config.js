import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';

const FORBIDDEN_FRAMEWORK_IMPORTS = [
  { group: ['@angular/*'], message: 'Angular is allowed only in apps/web (ADR-0003).' },
  {
    group: ['three', 'three/*'],
    message: 'Three.js is allowed only in renderer-three and apps/web.',
  },
  { group: ['@mediapipe/*'], message: 'MediaPipe is allowed only in apps/web (ADR-0002).' },
];

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/.angular/**', '**/coverage/**'],
  },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
  },
  {
    files: ['apps/web/**/*.ts'],
    extends: [...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
    },
  },
  {
    files: ['apps/web/**/*.html'],
    extends: [...angular.configs.templateRecommended],
  },
  {
    files: ['packages/pose-core/**/*.ts', 'packages/pose-recording/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: FORBIDDEN_FRAMEWORK_IMPORTS }],
    },
  },
  {
    // Library code must stay platform-neutral (browser + Node); Node APIs only in cli/.
    files: ['packages/pose-recording/src/**/*.ts', 'packages/pose-core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...FORBIDDEN_FRAMEWORK_IMPORTS,
            {
              group: ['node:*'],
              message: 'Node APIs are allowed only in the packages cli/ directories.',
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'process', 'Buffer', 'require', '__dirname', '__filename'],
    },
  },
  {
    // The renderer only visualizes ready data (ADR-0003): no framework, camera or detection code.
    files: ['packages/renderer-three/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@angular/*'], message: 'Angular is allowed only in apps/web (ADR-0003).' },
            {
              group: ['@mediapipe/*'],
              message: 'MediaPipe is allowed only in apps/web (ADR-0002).',
            },
            {
              group: ['@shadowboxing/pose-core', '@shadowboxing/pose-core/*'],
              message:
                'renderer-three takes ready data (PoseViewState); detection stays in pose-core.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
