import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const stylePath = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'src',
  'style.css',
);
const style = readFileSync(stylePath, 'utf8');

function ruleBody(selector) {
  const marker = `${selector} {`;
  const start = style.indexOf(marker);

  if (start === -1) {
    throw new Error(`Missing CSS rule: ${selector}`);
  }

  const bodyStart = start + marker.length;
  const end = style.indexOf('}', bodyStart);

  return style.slice(bodyStart, end);
}

function declaration(selector, property) {
  const match = ruleBody(selector).match(
    new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+);`),
  );

  if (!match) {
    throw new Error(`Missing ${property} in ${selector}`);
  }

  return match[1].trim();
}

function pixels(value) {
  return Number.parseFloat(value);
}

describe('mobile touch target sizing', () => {
  it('keeps the modal close button at least 44 by 44 pixels', () => {
    expect(pixels(declaration('.modal__close', 'width'))).toBeGreaterThanOrEqual(
      44,
    );
    expect(pixels(declaration('.modal__close', 'height'))).toBeGreaterThanOrEqual(
      44,
    );
  });

  it('keeps shop tabs at least 44 pixels tall', () => {
    expect(
      pixels(declaration('.shop-tab', 'min-height')),
    ).toBeGreaterThanOrEqual(44);
  });

  it('keeps the shop stepper controls at least 44 by 44 pixels', () => {
    expect(
      pixels(declaration('.shop-stepper__button', 'width')),
    ).toBeGreaterThanOrEqual(44);
    expect(
      pixels(declaration('.shop-stepper__button', 'height')),
    ).toBeGreaterThanOrEqual(44);
    expect(
      pixels(declaration('.shop-stepper__input', 'height')),
    ).toBeGreaterThanOrEqual(44);
  });
});
