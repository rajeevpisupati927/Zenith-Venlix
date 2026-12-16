import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FormattedProtocolText } from '../common/FormattedProtocolText';

describe('FormattedProtocolText', () => {
  it('renders bold, bullets, and tables without raw markdown stars', () => {
    const sample = [
      '- **Pre-eclampsia** = high BP with protein in the urine.',
      '- **Eclampsia** = high BP **and convulsions (fits / jhatke)**.',
      '',
      '| Check-up | When |',
      '|---|---|',
      '| 3rd | **Between 28 and 34 weeks** |',
    ].join('\n');

    const html = renderToStaticMarkup(React.createElement(FormattedProtocolText, { content: sample }));

    expect(html).not.toContain('**');
    expect(html).toContain('<strong');
    expect(html).toContain('Pre-eclampsia');
    expect(html).toContain('<ul');
    expect(html).toContain('<li');
    expect(html).toContain('<table');
    expect(html).toContain('Between 28 and 34 weeks');
  });
});
