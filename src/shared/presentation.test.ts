import assert from 'node:assert/strict';
import test from 'node:test';
import { clock, escapeHtml, formatSet, titleBlock } from './presentation.js';
test('user-provided text remains escaped in headings and template attributes', () => {
    assert.equal(escapeHtml('<script>"x" & \'y\'</script>'), '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
    assert.equal(titleBlock('<workout>'), '<section class="page-title"><h1>&lt;workout&gt;</h1></section>');
});
test('workout time and previous-set formatting retain their existing representation', () => {
    assert.equal(clock(125), '2:05');
    assert.equal(formatSet({ kg: 20, reps: 8, done: true }), '20 kg × 8');
    assert.equal(formatSet({ kg: '', reps: '12', done: false }), '12 reps');
});
