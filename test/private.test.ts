import { expect, it } from 'vitest';
import page from '../index.html?raw';

it('may only talk to the server it came from', () => {
  const rules = /Content-Security-Policy" content="([^"]+)"/.exec(page)?.[1].split(';').map((r) => r.trim()) ?? [];
  expect(rules).toContain("default-src 'none'");
  expect(rules).toContain("connect-src 'self'");
  expect(rules).toContain("form-action 'none'");
  expect(rules.join()).not.toMatch(/https?:|\*/);
});
