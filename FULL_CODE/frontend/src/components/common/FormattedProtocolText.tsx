import React from 'react';

interface FormattedProtocolTextProps {
  content: string;
}

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g;

/** Render inline bold, italic, and code spans without leaving raw markdown stars. */
export function renderInlineMarkdown(text: string, keyPrefix = 'inline'): React.ReactNode[] {
  const cleaned = text.replace(/\*\*\s*\*\*/g, '');
  const parts = cleaned.split(INLINE_TOKEN_RE);

  return parts.filter(Boolean).map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (
      (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length > 4)
    ) {
      return (
        <strong key={key} style={{ color: 'var(--text-heading)', fontWeight: 650 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} style={{ color: 'var(--text-primary)' }}>
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          style={{
            padding: '1px 6px',
            borderRadius: 6,
            fontSize: '0.9em',
            background: 'var(--bg-surface-muted, rgba(148, 163, 184, 0.14))',
            color: 'var(--text-heading)',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part.replace(/\*\*/g, '')}</React.Fragment>;
  });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

/**
 * Cleanly formats protocol markdown (headings, bold/italic text, bullet/numbered lists,
 * blockquotes, and markdown tables) into readable UI blocks without raw asterisks or pipes.
 */
export const FormattedProtocolText: React.FC<FormattedProtocolTextProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          style={{
            overflowX: 'auto',
            borderRadius: 10,
            border: '1px solid var(--border-subtle)',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 13.5,
              lineHeight: 1.45,
            }}
          >
            <thead>
              <tr
                style={{
                  background: 'var(--bg-surface-muted, rgba(148, 163, 184, 0.12))',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                {headers.map((h, hIdx) => (
                  <th
                    key={`th-${hIdx}`}
                    style={{
                      textAlign: 'left',
                      padding: '8px 11px',
                      fontWeight: 650,
                      color: 'var(--text-heading)',
                    }}
                  >
                    {renderInlineMarkdown(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr
                  key={`tr-${rIdx}`}
                  style={{
                    borderTop: rIdx === 0 ? 'none' : '1px solid var(--border-subtle)',
                  }}
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={`td-${cIdx}`}
                      style={{
                        padding: '8px 11px',
                        color: 'var(--text-secondary)',
                        verticalAlign: 'top',
                      }}
                    >
                      {renderInlineMarkdown(row[cIdx] ?? '', `td-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <div
          key={`h-${i}`}
          style={{
            fontSize: headingMatch[1].length <= 2 ? 15 : 14,
            fontWeight: 700,
            color: 'var(--text-heading)',
            marginTop: blocks.length > 0 ? 4 : 0,
          }}
        >
          {renderInlineMarkdown(headingMatch[2], `h-${i}`)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Bullet lists (- , * , • )
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          style={{
            margin: 0,
            paddingLeft: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
            color: 'var(--text-secondary)',
            fontSize: 14,
            lineHeight: 1.55,
          }}
        >
          {items.map((item, idx) => (
            <li key={`li-${idx}`}>{renderInlineMarkdown(item, `ul-${i}-${idx}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered lists (1. , 2. )
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          style={{
            margin: 0,
            paddingLeft: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
            color: 'var(--text-secondary)',
            fontSize: 14,
            lineHeight: 1.55,
          }}
        >
          {items.map((item, idx) => (
            <li key={`oli-${idx}`}>{renderInlineMarkdown(item, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blockquote (> ...)
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          style={{
            margin: 0,
            padding: '8px 12px',
            borderLeft: '3px solid var(--brand-primary, #0ea5e9)',
            background: 'var(--bg-surface-muted, rgba(148, 163, 184, 0.08))',
            borderRadius: '0 8px 8px 0',
            fontSize: 13.5,
            lineHeight: 1.5,
            color: 'var(--text-secondary)',
          }}
        >
          {renderInlineMarkdown(quoteLines.join(' '), `bq-${i}`)}
        </blockquote>,
      );
      continue;
    }

    // Regular paragraph (group consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        style={{
          margin: 0,
          fontSize: 14,
          lineHeight: 1.6,
          color: 'var(--text-secondary)',
        }}
      >
        {renderInlineMarkdown(paraLines.join(' '), `p-${i}`)}
      </p>,
    );
  }

  return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{blocks}</div>;
};
