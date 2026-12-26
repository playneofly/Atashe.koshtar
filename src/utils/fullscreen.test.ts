import test from 'node:test';
import assert from 'node:assert/strict';
import { isPortraitViewport } from './fullscreen';

test('portrait detector triggers rotate overlay on mobile portrait and stays off in landscape/desktop', () => {
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(768, 1024), true);
  assert.equal(isPortraitViewport(844, 390), false);
  assert.equal(isPortraitViewport(1440, 900), false);
  assert.equal(isPortraitViewport(1080, 1920), false);
});
