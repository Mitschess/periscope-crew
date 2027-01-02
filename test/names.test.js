import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process';
test('no script uses a name it never declares', () => { assert.equal(execFileSync(process.execPath, ['--expose-internals', 'tools/check-names.cjs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), ''); });
