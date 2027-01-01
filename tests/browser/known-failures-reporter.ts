import type { FullResult, Reporter, Suite, TestCase, TestError } from '@playwright/test/reporter';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';

interface KnownFailure {
  /** File, describe blocks and title, joined by " › ". */
  test: string;
  /** The open issue that covers it. */
  issue: number;
  /** Why the test doesn't always fail. Leave it out if it does. */
  unreliable?: string;
}

interface Expectations {
  /** How many tests the suite has at the pinned commit. */
  tests: number;
  knownFailures: KnownFailure[];
}

/**
 * Compares the results with known-failures.json and decides whether the run
 * succeeds: every test has to run, and only the listed ones may fail. A listed
 * test that passes is reported, so that it gets taken off the list.
 */
export default class KnownFailuresReporter implements Reporter {
  private readonly expected: Expectations = JSON.parse(
    readFileSync(`${__dirname}/known-failures.json`, 'utf8'),
  );
  private readonly partial = !!process.env.PARTIAL_RUN;
  private readonly problems: string[] = [];
  private tests: TestCase[] = [];

  onBegin(_config: unknown, suite: Suite) {
    this.tests = suite.allTests();
  }

  onError(error: TestError) {
    this.problems.push(`The run had an error: ${error.message ?? error.value ?? 'unknown'}`);
  }

  onEnd(result: FullResult): { status: FullResult['status'] } {
    const { problems } = this;
    const known = new Map(this.expected.knownFailures.map(entry => [entry.test, entry]));
    const seen = new Set<string>();
    const failedAsKnown: string[] = [];
    const fixed: string[] = [];
    const luckyPasses: string[] = [];
    let passed = 0;

    if (known.size !== this.expected.knownFailures.length) {
      problems.push('known-failures.json lists a test more than once.');
    }
    if (result.status === 'interrupted' || result.status === 'timedout') {
      problems.push(`The run didn't finish (${result.status}).`);
    }
    if (!this.partial && this.tests.length !== this.expected.tests) {
      problems.push(`Expected ${this.expected.tests} tests but found ${this.tests.length}.`);
    }

    for (const test of this.tests) {
      const name = nameOf(test);
      const entry = known.get(name);
      seen.add(name);
      const status = test.results.at(-1)?.status;

      if (status === 'passed') {
        passed++;
        if (entry?.unreliable) {
          luckyPasses.push(`${name} (#${entry.issue})`);
        } else if (entry) {
          fixed.push(`${name} (#${entry.issue})`);
        }
      } else if (status === 'failed' || status === 'timedOut') {
        if (entry) {
          failedAsKnown.push(`${name} (#${entry.issue})`);
        } else {
          problems.push(`Failed: ${name}`);
        }
      } else {
        problems.push(`Didn't run (${status ?? 'not started'}): ${name}`);
      }
    }
    if (!this.partial && this.tests.length) {
      for (const name of [...known.keys()].filter(name => !seen.has(name))) {
        problems.push(`known-failures.json lists a test that isn't in the suite: ${name}`);
      }
    }

    const sections: [string, string[]][] = [
      ['Problems', problems],
      ['Pass now, so take them off the list in known-failures.json', fixed],
      ['Failed, as listed in known-failures.json', failedAsKnown],
      ['Passed this time, but listed as unreliable', luckyPasses],
    ];
    const verdict = problems.length ? 'failed' : 'succeeded';
    let summary = `### RealWorld browser suite: ${verdict}\n\n`;
    summary += `${passed} of ${this.tests.length} tests passed, `;
    summary += `${failedAsKnown.length} failed as listed.\n`;
    for (const [title, lines] of sections) {
      if (lines.length) {
        summary += `\n**${title}:**\n\n${lines.map(line => `- ${line}\n`).join('')}`;
      }
    }
    console.log(`\n${summary}`);
    writeFileSync('/results/summary.md', summary);

    if (process.env.GITHUB_ACTIONS) {
      // One message for each list, because GitHub shows only ten per step.
      if (problems.length) annotate('error', problems.join('\n'));
      if (fixed.length) {
        annotate(
          'warning',
          `These pass now, so take them off the list in tests/browser/known-failures.json:\n${fixed.join('\n')}`,
        );
      }
    }
    return { status: problems.length ? 'failed' : 'passed' };
  }
}

function nameOf(test: TestCase): string {
  // titlePath() starts with an empty title, the project and the file.
  const file = relative(`${__dirname}/e2e`, test.location.file);
  return [file, ...test.titlePath().slice(3)].join(' › ');
}

/** Shows a message on the pull request's checks. */
function annotate(level: 'error' | 'warning', message: string) {
  const text = message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log(`::${level}::${text}`);
}
