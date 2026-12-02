import { defineConfig } from 'oxlint'

export function defineOxlintConfig(config) {
  return defineConfig({
    ...sharedConfig,
    ...config,
    ignorePatterns: [...sharedConfig.ignorePatterns, ...(config.ignorePatterns || [])],
    jsPlugins: [...sharedConfig.jsPlugins, ...(config.jsPlugins || [])],
    rules: {
      ...sharedConfig.rules,
      ...config.rules,
    },
    options: {
      ...sharedConfig.options,
      ...config.options,
    },
    settings: {
      ...sharedConfig.settings,
      ...config.settings,
    },
  })
}

export const sharedConfig = {
  ignorePatterns: ['__exclude'],
  plugins: [
    'oxc',
    'eslint',
    'typescript',
    'unicorn',
    'import',
    'jsdoc',
    'node',
    'promise',
    // enable as needed
    // "react",
    // "react-perf",
    // "jsx-a11y",
    // "vue",
    'vitest',
  ],
  jsPlugins: [
    `${import.meta.dirname}/oxlint-plugin-stylistic.js`,
    `${import.meta.dirname}/oxlint-plugin-nc.js`,
  ],
  options: {
    reportUnusedDisableDirectives: 'deny',
    respectEslintDisableDirectives: false,
    maxWarnings: 0,
    denyWarnings: true,
    typeAware: true,
    typeCheck: true,
  },
  categories: {
    correctness: 'error',
  },
  rules: {
    'no-unused-vars': [
      'error',
      {
        fix: {
          imports: 'safe-fix',
          variables: 'suggestion',
        },
        varsIgnorePattern: '^(_$|__)',
        argsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
      },
    ],
    '@stylistic/padding-line-between-statements': [
      2,
      { blankLine: 'always', prev: 'function', next: '*' },
      { blankLine: 'always', prev: '*', next: 'function' },
      { blankLine: 'always', prev: 'class', next: '*' },
      { blankLine: 'always', prev: '*', next: 'class' },
    ],
    '@stylistic/lines-between-class-members': [2, 'always', { exceptAfterSingleLine: true }],
    'nc/no-singleton-self-reference': 2,
    'nc/prefer-assert': 2,
    'nc/prefer-env-destructuring': 2,
    'nc/prefer-last': 2,
    complexity: [2, { max: 40 }],
    'logical-assignment-operators': [
      2,
      'always',
      {
        enforceForIfStatements: true,
      },
    ],
    'no-this-alias': 0,
    'no-shadow': 0, // too many shadows in the codebase already
    'no-async-promise-executor': 0,
    'vitest/no-conditional-expect': 0,
    'vitest/expect-expect': 0,
    'vitest/no-disabled-tests': 0,
    'no-useless-assignment': 0, // flags intentional dead stores, e.g. `arr = []` to release memory
    'no-nested-ternary': 2,
    'object-shorthand': 2,
    // `function` declarations are hoisted, so helpers can sit below their callers. A type-annotated
    // const (`const handler: RequestHandler = …`) stays allowed. No autofix
    'func-style': [2, 'declaration', { allowTypeAnnotation: true }],
    'vitest/valid-title': [2, { mustMatch: { it: '^should ' } }],
    // Allows a bare `return` in map/filter/find callbacks, but not falling off the end
    'array-callback-return': [2, { allowImplicit: true }],
    'default-param-last': 2,
    'no-constructor-return': 2,
    'no-new-func': 2,
    'no-proto': 2,
    'no-return-assign': 2,
    // Options arguments and variables are `opt`, never `opts`
    'id-denylist': [2, 'opts'],
    // 'id-denylist': [
    //   0, // actually not useful
    //   'any',
    //   'Number',
    //   'number',
    //   'String',
    //   'string',
    //   'Boolean',
    //   'boolean',
    //   'Undefined',
    //   'undefined',
    // ],
    'id-match': [
      2,
      '^.+$',
      {
        classFields: false,
        ignoreDestructuring: false,
        onlyDeclarations: false,
        properties: false,
      },
    ],
    'jsdoc/require-yields': 0,
    'no-new-wrappers': 2,
    'no-useless-call': 2,
    'no-implied-eval': 2,
    'no-accumulating-spread': 2,
    'no-map-spread': 0, // its fix mutates the mapped objects, and we never mutate arguments
    'prefer-array-find': 2,
    'prefer-array-flat-map': 2,
    'prefer-set-has': 2,
    'prefer-const': [2, { destructuring: 'all' }],
    'no-array-constructor': 2,
    'no-useless-return': 0, // not useful
    'no-bitwise': 2,
    'no-empty': [2, { allowEmptyCatch: true }],
    'no-regex-spaces': 2,
    'no-sequences': 2,
    'no-implicit-coercion': [2, { allow: ['!!'] }],
    'no-restricted-globals': [
      2,
      'event',
      '__dirname',
      '__filename',
      {
        name: 'Intl',
        message: 'Use Intl2 instead.',
      },
      { name: 'Date', message: 'Use localTime / localDate from @naturalcycles/js-lib/datetime.' },
    ],
    'no-unused-expressions': 2,
    'no-var': 2,
    'unicode-bom': 2,
    'no-extend-native': 2,
    'no-prototype-builtins': 2,
    'prefer-object-has-own': 2,
    'no-extra-bind': 2,
    'no-duplicate-imports': [
      0, // redundant with import/no-duplicates, which can autofix
      {
        allowSeparateTypeImports: true,
      },
    ],
    'no-new': 2,
    'no-unexpected-multiline': 2,
    'no-unneeded-ternary': 2,
    'no-useless-concat': 2,
    'no-useless-constructor': 2,
    'preserve-caught-error': 2,
    eqeqeq: [2, 'always', { null: 'ignore' }],
    curly: [2, 'multi-line'],
    'guard-for-in': 2,
    'max-params': [2, { max: 5 }],
    'prefer-spread': 2,
    'import/extensions': [2, 'always', { ignorePackages: true, checkTypeImports: true }],
    'import/newline-after-import': 2,
    'import/no-amd': 2,
    'import/no-commonjs': 2,
    'import/no-cycle': 2,
    'import/no-default-export': 2,
    'import/no-webpack-loader-syntax': 2,
    'import/no-duplicates': [2, { 'prefer-inline': false }],
    'import/export': 2,
    // In ESM, code between imports runs after all imports are evaluated
    'import/first': 2,
    'import/no-empty-named-blocks': 2,
    'import/no-absolute-path': 2,
    'import/no-named-as-default': 2,
    'import/no-named-as-default-member': 0,
    'import/no-self-import': 2,
    'import/no-unassigned-import': 0,
    'oxc/bad-bitwise-operator': 2,
    'oxc/no-const-enum': 2,
    'oxc/approx-constant': 2,
    'oxc/misrefactored-assign-op': 2,
    'oxc/branches-sharing-code': 2,
    'oxc/no-this-in-exported-function': 2,
    'promise/no-multiple-resolved': 2,
    'promise/no-return-in-finally': 2,
    'promise/spec-only': 2,
    'typescript/class-literal-property-style': 2,
    'typescript/consistent-type-exports': 2,
    'typescript/no-unnecessary-type-parameters': 0, // interesting, but I still disagree with it
    'typescript/no-unnecessary-qualifier': 2,
    'typescript/explicit-function-return-type': [2, { allowExpressions: true }],
    // "typescript/explicit-module-boundary-types": [2, {"allowArgumentsExplicitlyTypedAsAny": true}]
    'typescript/no-empty-object-type': [2, { allowInterfaces: 'always' }],
    'typescript/no-import-type-side-effects': 2,
    'typescript/dot-notation': 0, // annoying; we use vi.spyOn pattern to spy on ts-private methods
    // "typescript/no-namespace": 2,
    'typescript/no-non-null-asserted-nullish-coalescing': 2,
    'typescript/no-require-imports': 2,
    'typescript/no-var-requires': 2,
    'typescript/no-unnecessary-type-conversion': 2,
    'typescript/no-unnecessary-template-expression': 2,
    'typescript/no-unnecessary-type-arguments': 0, // not good in the end
    'typescript/no-unnecessary-type-constraint': 2,
    // "typescript/no-unsafe-argument": 2, // looks good, but too strict for now
    // "typescript/no-dynamic-delete": 2,
    'typescript/prefer-optional-chain': 2,
    'typescript/non-nullable-type-assertion-style': 2,
    'typescript/prefer-literal-enum-member': 2,
    'typescript/prefer-reduce-type-parameter': 2,
    'typescript/method-signature-style': 2,
    'typescript/promise-function-async': [
      2,
      {
        checkArrowFunctions: false,
        checkFunctionDeclarations: true,
        checkFunctionExpressions: true,
        checkMethodDeclarations: true,
      },
    ],
    'typescript/prefer-for-of': 2,
    'typescript/no-confusing-non-null-assertion': 2,
    'typescript/ban-ts-comment': [
      2,
      {
        minimumDescriptionLength: 2,
        'ts-expect-error': 'allow-with-description',
        'ts-nocheck': 'allow-with-description',
        'ts-check': false,
        'ts-ignore': true,
      },
    ],
    'typescript/ban-tslint-comment': 2,
    'typescript/prefer-function-type': 2,
    'typescript/prefer-namespace-keyword': 2,
    'typescript/consistent-generic-constructors': [2, 'constructor'],
    'typescript/consistent-type-definitions': [2, 'interface'],
    'typescript/consistent-type-imports': 2,
    'typescript/consistent-type-assertions': [
      2,
      {
        assertionStyle: 'as',
      },
    ],
    'typescript/no-inferrable-types': [
      2,
      {
        ignoreParameters: true,
      },
    ],
    'typescript/adjacent-overload-signatures': 2,
    'typescript/array-type': 2,
    'typescript/prefer-enum-initializers': 2,
    'typescript/prefer-promise-reject-errors': 2,
    'typescript/prefer-find': 2,
    'typescript/prefer-ts-expect-error': 2,
    'typescript/prefer-string-starts-ends-with': [
      2,
      {
        allowSingleElementEquality: 'always',
      },
    ],
    'typescript/require-await': 0, // conflicts with promise-function-async (async without await)
    'typescript/restrict-plus-operands': 2,
    'typescript/return-await': [2, 'error-handling-correctness-only'],
    'typescript/only-throw-error': 2,
    'typescript/no-unsafe-function-type': 2,
    'typescript/no-misused-promises': [
      2,
      {
        checksVoidReturn: {
          // "variables": false,
          // "inheritedMethods": false,
          // "returns": false
          arguments: false,
          properties: false,
        },
      },
    ],
    'typescript/no-mixed-enums': 2,
    'typescript/no-unnecessary-type-assertion': 2,
    'typescript/no-unnecessary-boolean-literal-compare': 2,
    'typescript/no-base-to-string': 2,
    // disabled, as it fails on legit unit test patterns
    'typescript/unbound-method': [
      0,
      {
        ignoreStatic: true,
      },
    ],
    // A `default` case counts as exhaustive, so the rule only flags switches without one
    'typescript/switch-exhaustiveness-check': [2, { considerDefaultExhaustiveForUnions: true }],
    // String arrays are allowed; numbers, booleans and numeric enums sort lexicographically
    'typescript/require-array-sort-compare': 2,
    // Mostly flags `${err}`; no-base-to-string already catches "[object Object]"
    'typescript/restrict-template-expressions': 0,
    'typescript/related-getter-setter-pairs': 2,
    'typescript/prefer-readonly': 0, // adds `readonly` to every private member that is never reassigned
    'typescript/no-redundant-type-constituents': 0, // `'a' | string` is still useful for DX
    '@typescript-eslint/explicit-member-accessibility': [
      2,
      {
        accessibility: 'no-public',
        overrides: { parameterProperties: 'off' },
      },
    ],
    'typescript/no-restricted-types': [
      2,
      {
        types: {
          Boolean: {
            message: 'Avoid using the `Boolean` type. Did you mean `boolean`?',
          },
          Number: {
            message: 'Avoid using the `Number` type. Did you mean `number`?',
          },
          object: {
            message:
              'The `object` type is currently hard to use ([see this issue](https://github.com/microsoft/TypeScript/issues/21732)).\nConsider using `Record<string, any>` instead, as it allows you to more easily inspect and use the keys.',
          },
          Object: {
            message:
              'Avoid using the `Object` type. Did you mean `object`? Consider using Record<string, any> instead',
          },
          String: {
            message: 'Avoid using the `String` type. Did you mean `string`?',
          },
          Symbol: {
            message: 'Avoid using the `Symbol` type. Did you mean `symbol`?',
          },
        },
      },
    ],
    'unicorn/no-anonymous-default-export': 2,
    'unicorn/no-immediate-mutation': 2,
    'unicorn/no-array-reduce': 2,
    'unicorn/no-document-cookie': 2,
    'unicorn/no-length-as-slice-end': 2,
    'unicorn/no-magic-array-flat-depth': 2,
    'unicorn/prefer-modern-math-apis': 2,
    'unicorn/prefer-node-protocol': 2,
    'unicorn/require-module-specifiers': 2,
    'unicorn/require-module-attributes': 2,
    'unicorn/prefer-classlist-toggle': 2,
    'unicorn/no-unnecessary-array-splice-count': 2,
    'unicorn/no-useless-error-capture-stack-trace': 2,
    'unicorn/prefer-top-level-await': 2,
    'unicorn/prefer-class-fields': 2,
    'unicorn/consistent-assert': 2,
    'unicorn/consistent-date-clone': 2,
    'unicorn/consistent-empty-array-spread': 2,
    'unicorn/consistent-existence-index-check': 2,
    'unicorn/escape-case': 2,
    'unicorn/prefer-keyboard-event-key': 2,
    'unicorn/prefer-default-parameters': 2,
    'unicorn/no-console-spaces': 2,
    'unicorn/no-hex-escape': 2,
    'unicorn/no-instanceof-builtins': 2,
    'unicorn/no-lonely-if': 2,
    // `if (!a) {} else {}` and `a !== b ? x : y` read better the other way round; autofixable
    'unicorn/no-negated-condition': 2,
    'unicorn/no-negation-in-equality-check': 2,
    'unicorn/no-new-buffer': 2,
    'unicorn/prefer-string-replace-all': 2,
    'unicorn/prefer-math-min-max': 2,
    'unicorn/prefer-code-point': 2,
    'unicorn/prefer-global-this': 2,
    'unicorn/error-message': 2,
    'unicorn/no-zero-fractions': 2,
    'unicorn/prefer-array-some': 2,
    'unicorn/prefer-math-trunc': 2,
    'unicorn/prefer-includes': 2,
    'unicorn/prefer-response-static-json': 2,
    'unicorn/switch-case-break-position': 2,
    'import/no-named-default': 2,
    'import/consistent-type-specifier-style': 2,
    'unicorn/no-new-array': 0, // it's actually ok
    // These force a copy (toSorted/toReversed) even for arrays the function owns, e.g. fresh
    // from slice/filter/Array.from. In-place sort/reverse of an owned array is fine and faster.
    'unicorn/no-array-sort': 0,
    'unicorn/no-array-reverse': 0,
    'unicorn/number-literal-case': 0, // conflicts with oxfmt, which lowercases hex digits
    // A file-level blanket `oxlint-disable` keeps new rules and --fix away from benchmarks,
    // third-party snippets (pixels) and vendored code
    'unicorn/no-abusive-eslint-disable': 0,
    'unicorn/no-array-fill-with-reference-type': 0, // flags `fill([])` even when the shared value is never mutated
    'unicorn/no-useless-switch-case': 2,
    'unicorn/prefer-array-flat': 2,
    // Its suggested fix is not equivalent: `re.test()` is stateful for /g
    // and /y regexes, and `str.match(pattern)` with a string pattern becomes `pattern.test()`
    'unicorn/prefer-regexp-test': 0,
    'unicorn/throw-new-error': 2,
    'unicorn/catch-error-name': [
      2,
      {
        name: 'err',
        ignore: [String.raw`^err\d*$`, '^_'],
      },
    ],
    'unicorn/no-accessor-recursion': 2,
    'unicorn/prefer-string-slice': 2,
    'unicorn/no-unnecessary-array-flat-depth': 2,
    'unicorn/no-unnecessary-slice-end': 2,
    'unicorn/no-unreadable-array-destructuring': 2,
    'unicorn/no-unreadable-iife': 2,
    'unicorn/no-useless-collection-argument': 2,
    'unicorn/no-useless-promise-resolve-reject': 2,
    'unicorn/numeric-separators-style': [
      2,
      {
        binary: {
          groupLength: 4,
          minimumDigits: 0,
        },
        hexadecimal: {
          groupLength: 2,
          minimumDigits: 0,
        },
        number: {
          groupLength: 3,
          minimumDigits: 5,
        },
        octal: {
          groupLength: 4,
          minimumDigits: 0,
        },
        onlyIfContainsSeparator: true,
      },
    ],
    'unicorn/prefer-add-event-listener': 2,
    'unicorn/prefer-array-index-of': 2,
    'unicorn/prefer-bigint-literals': 2,
    'unicorn/prefer-blob-reading-methods': 2,
    'unicorn/prefer-dom-node-append': 2,
    'unicorn/prefer-dom-node-dataset': 2,
    'unicorn/prefer-dom-node-remove': 2,
    'unicorn/prefer-dom-node-text-content': 2,
    'unicorn/prefer-event-target': 2,
    'unicorn/prefer-logical-operator-over-ternary': 2,
    'unicorn/prefer-modern-dom-apis': 2,
    'unicorn/prefer-native-coercion-functions': 2,
    'unicorn/prefer-object-from-entries': 2,
    'unicorn/prefer-optional-catch-binding': 2,
    'unicorn/prefer-reflect-apply': 2,
    'unicorn/prefer-string-raw': 2,
    'unicorn/prefer-string-trim-start-end': 2,
    'unicorn/prefer-type-error': 2,
    'unicorn/prefer-import-meta-properties': 2,
    'unicorn/no-useless-iterator-to-array': 2,
    'unicorn/require-array-join-separator': 2,
    'unicorn/switch-case-braces': [2, 'always'],
    'unicorn/text-encoding-identifier-case': [
      2,
      {
        withDash: false,
      },
    ],
    'vitest/no-duplicate-hooks': 2,
    'vitest/consistent-vitest-vi': 2,
    'vitest/consistent-each-for': 2,
    'vitest/no-focused-tests': 2,
    'vitest/no-identical-title': 2,
    'vitest/no-test-return-statement': 2,
    'vitest/padding-around-after-all-blocks': 2,
    'vitest/prefer-hooks-in-order': 2,
    'vitest/prefer-hooks-on-top': 2,
    'vitest/prefer-mock-promise-shorthand': 2,
    'vitest/prefer-mock-return-shorthand': 2,
    'vitest/prefer-snapshot-hint': 0, // annoying
    'vitest/prefer-to-have-length': 2,
    'vitest/require-to-throw-message': 2,
    'vitest/valid-describe-callback': 2,
    // `expect(value, message)` is valid in vitest; unawaited async assertions are caught by
    // no-floating-promises
    'vitest/valid-expect': 0,
    'vitest/no-import-node-test': 2,
    'vitest/no-mocks-import': 2,
    'vitest/prefer-spy-on': 2,
    'vitest/prefer-to-be': 2,
    'vitest/prefer-to-contain': 2,
    'vitest/prefer-called-exactly-once-with': 2,
    // Not type-aware: it also rewrites string and valueOf-object comparisons (dates, LocalDate),
    // but toBeLessThan and friends accept only number | bigint
    'vitest/prefer-comparison-matcher': 0,
    'vitest/prefer-equality-matcher': 2,
    'vitest/prefer-expect-type-of': 2,
    'vitest/prefer-to-have-been-called-times': 2,
    'vitest/prefer-to-be-object': 2,
    'vitest/no-test-prefixes': 2,
    'vitest/no-unneeded-async-expect-function': 2,
    'vitest/consistent-test-filename': 2,
    'vitest/warn-todo': 0,
    'vitest/consistent-test-it': [2, { fn: 'it', withinDescribe: 'it' }],
    'vitest/max-nested-describe': [0, { max: 4 }], // not good
    'vitest/no-alias-methods': 2,
    'vitest/no-restricted-vi-methods': [
      2,
      {
        mock: 'vi.mock() is never cleared (isolate: false) and leaks into other test files on the same worker. Spy on the module namespace instead: vi.spyOn(ns, "fn") or vi.spyOn(ns, "constName", "get").',
        doMock:
          'vi.doMock() is never cleared (isolate: false) and leaks into other test files on the same worker. Use vi.spyOn() on the module namespace instead.',
        hoisted:
          'vi.hoisted() only exists to feed vi.mock() factories, which are banned. Use vi.spyOn() instead.',
        resetModules:
          'vi.resetModules() clears the shared module cache for every later test file on this worker (isolate: false).',
      },
    ],
    'vue/no-multiple-slot-args': 2,
    'vue/no-deprecated-destroyed-lifecycle': 2,
    'vue/define-emits-declaration': [2, 'type-based'],
    'vue/define-props-declaration': 2,
  },
  settings: {
    jsdoc: {
      tagNamePreference: {
        experimental: 'experimental',
      },
    },
  },
}
