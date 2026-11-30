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

// game-core receives defense as its own DefenseState; apps/web maps detector state into it.
const FORBIDDEN_GAME_CORE_IMPORTS = [
  ...FORBIDDEN_FRAMEWORK_IMPORTS,
  {
    group: [
      '@shadowboxing/pose-core',
      '@shadowboxing/pose-core/*',
      '@shadowboxing/pose-recording',
      '@shadowboxing/pose-recording/*',
      '@shadowboxing/renderer-three',
      '@shadowboxing/renderer-three/*',
    ],
    message: 'game-core imports only zod (docs/mvp2-spec.md §4); apps/web maps between modules.',
  },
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
    files: ['packages/game-core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: FORBIDDEN_GAME_CORE_IMPORTS }],
    },
  },
  {
    // Deterministic, platform-neutral game logic; Node APIs only in cli/ and test/.
    files: ['packages/game-core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...FORBIDDEN_GAME_CORE_IMPORTS,
            {
              group: ['node:*'],
              message: 'Node APIs are allowed only in the packages cli/ and test/ directories.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'process',
        'Buffer',
        'require',
        '__dirname',
        '__filename',
        { name: 'performance', message: 'game-core is driven by frame timestamps (spec §3).' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded Rng from createRng.' },
        { object: 'Date', property: 'now', message: 'Use the frame timestamp t (spec §3).' },
        { object: 'performance', property: 'now', message: 'Use the frame timestamp t (spec §3).' },
      ],
    },
  },
  {
    // Node tools may use Node APIs and game-core / pose-recording, nothing UI- or detection-related.
    files: ['tools/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...FORBIDDEN_FRAMEWORK_IMPORTS,
            {
              group: [
                '@shadowboxing/pose-core',
                '@shadowboxing/pose-core/*',
                '@shadowboxing/renderer-three',
                '@shadowboxing/renderer-three/*',
              ],
              message: 'tools/* may import only game-core and pose-recording (ADR-0003).',
            },
          ],
        },
      ],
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
            {
              group: ['@shadowboxing/game-core', '@shadowboxing/game-core/*'],
              message:
                'renderer-three takes ready data (OpponentViewState); fight logic stays in game-core.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
