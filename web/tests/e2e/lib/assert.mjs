/**
 * Minimal assertion helpers and structured test runner for opaque-box E2E tests.
 * Zero external dependencies.
 */

export class AssertionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AssertionError';
  }
}

export class SkipTest extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'SkipTest';
  }
}

export function assert(condition, message = 'Assertion failed') {
  if (!condition) {
    throw new AssertionError(message);
  }
}

export function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    const prefix = message ? `${message}: ` : '';
    throw new AssertionError(
      `${prefix}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

export function assertIncludes(haystack, needle, message) {
  const str = String(haystack ?? '');
  if (!str.includes(needle)) {
    const prefix = message ? `${message}: ` : '';
    throw new AssertionError(
      `${prefix}expected ${JSON.stringify(str.slice(0, 200))} to include ${JSON.stringify(needle)}`
    );
  }
}

export function assertMatch(value, regex, message) {
  const str = String(value ?? '');
  if (!regex.test(str)) {
    const prefix = message ? `${message}: ` : '';
    throw new AssertionError(
      `${prefix}expected ${JSON.stringify(str.slice(0, 200))} to match ${regex}`
    );
  }
}

export function skip(reason) {
  throw new SkipTest(reason);
}

/**
 * Create a lightweight test collector for a tier.
 */
export function createSuite(tierName) {
  /** @type {Array<{ id: string; name: string; fn: Function }>} */
  const tests = [];
  return {
    tierName,
    test(id, name, fn) {
      tests.push({ id, name, fn });
    },
    getTests() {
      return tests;
    },
  };
}

/**
 * Execute collected suites and return structured results.
 */
export async function runSuites(suites, context, { json = false } = {}) {
  const results = [];
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const startedAt = Date.now();

  for (const suite of suites) {
    if (!json) {
      console.log(`\n━━━ ${suite.tierName} ━━━`);
    }
    for (const tc of suite.getTests()) {
      const t0 = Date.now();
      try {
        await tc.fn(context);
        const ms = Date.now() - t0;
        passed++;
        results.push({ tier: suite.tierName, id: tc.id, name: tc.name, status: 'pass', ms });
        if (!json) {
          console.log(`  PASS  [${tc.id}] ${tc.name} (${ms}ms)`);
        }
      } catch (err) {
        const ms = Date.now() - t0;
        if (err instanceof SkipTest) {
          skipped++;
          results.push({
            tier: suite.tierName,
            id: tc.id,
            name: tc.name,
            status: 'skip',
            ms,
            reason: err.message,
          });
          if (!json) {
            console.log(`  SKIP  [${tc.id}] ${tc.name} — ${err.message}`);
          }
        } else {
          failed++;
          results.push({
            tier: suite.tierName,
            id: tc.id,
            name: tc.name,
            status: 'fail',
            ms,
            error: err?.message || String(err),
          });
          if (!json) {
            console.log(`  FAIL  [${tc.id}] ${tc.name} (${ms}ms)`);
            console.log(`        ${err?.message || String(err)}`);
          }
        }
      }
    }
  }

  return {
    durationMs: Date.now() - startedAt,
    passed,
    failed,
    skipped,
    total: passed + failed + skipped,
    results,
  };
}
