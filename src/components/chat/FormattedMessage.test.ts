import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdownBlocks } from './FormattedMessage';

test('parseMarkdownBlocks splits paragraphs, lists, and headings correctly', () => {
  const sample = `Yes, **dosa is great for your muscle gain goal**.

Since you need **74.9g more protein** today:

* **Upgrade the Batter:** Use batter made with ragi.
* **Stuff with Protein:** Fill with paneer.
* **Smart Pairings:** Pair with sambar.

Enjoy your meal!`;

  const blocks = parseMarkdownBlocks(sample);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'list');
  if (blocks[2].type === 'list' && Array.isArray(blocks[2].content)) {
    assert.equal(blocks[2].content.length, 3);
    assert.ok(blocks[2].content[0].includes('Upgrade the Batter'));
  }
  assert.equal(blocks[3].type, 'paragraph');
});
