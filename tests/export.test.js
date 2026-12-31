import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_HEIGHT,
  EXPORT_WIDTH,
  truncateLineToWidth,
  wrapLinesToWidth,
} from '../js/export.js';

// Fixed-width character measurement stub (10px per character) for pure Node tests
const mockCtx = {
  measureText(text) {
    return { width: String(text).length * 10 };
  },
};

describe('PNG export constants and text layout helpers', () => {
  it('defines exact 1080x1350 PNG export dimensions', () => {
    assert.equal(EXPORT_WIDTH, 1080);
    assert.equal(EXPORT_HEIGHT, 1350);
  });

  it('truncates single lines cleanly within maxWidth using an ellipsis', () => {
    assert.equal(truncateLineToWidth(mockCtx, 'octocat', 100), 'octocat');
    assert.equal(truncateLineToWidth(mockCtx, '  extra   spaces  ', 200), 'extra spaces');

    const truncated = truncateLineToWidth(mockCtx, 'A very long repository description', 120);
    assert.ok(truncated.endsWith('…'));
    assert.ok(mockCtx.measureText(truncated).width <= 120);
    assert.equal(truncateLineToWidth(mockCtx, '', 100), '');
  });

  it('wraps text across maxLines, truncates overflow, and handles unbroken long tokens', () => {
    const lines = wrapLinesToWidth(
      mockCtx,
      'Building resilient distributed systems and deterministic state machines for developers',
      200,
      3,
    );
    assert.equal(lines.length, 3);
    for (const line of lines) {
      assert.ok(mockCtx.measureText(line).width <= 200, `Line exceeded maxWidth: "${line}"`);
    }
    assert.ok(lines[2].endsWith('…'));

    // Single unbroken 39-char word wraps cleanly across 2 lines without premature ellipsis on line 1
    const unbroken = wrapLinesToWidth(mockCtx, 'a'.repeat(39), 150, 2);
    assert.equal(unbroken.length, 2);
    assert.equal(unbroken[0].endsWith('…'), false);
    assert.ok(mockCtx.measureText(unbroken[0]).width <= 150);
    assert.ok(mockCtx.measureText(unbroken[1]).width <= 150);
    assert.ok(unbroken[1].endsWith('…'));

    assert.deepEqual(wrapLinesToWidth(mockCtx, null, 200, 3), []);
  });
});
