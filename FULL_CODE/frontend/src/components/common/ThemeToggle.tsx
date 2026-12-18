import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemePreference, useTheme } from '../../theme/ThemeProvider';

export const ThemeToggle: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { preference, resolvedTheme, setThemePreference, toggleTheme } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className="ss-btn ss-btn-secondary ss-btn-sm"
        aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
        title={`Theme: ${resolvedTheme} (${preference})`}
        style={{ minWidth: 44, width: 44, height: 44, padding: 0, borderRadius: 10 }}
      >
        {resolvedTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    );
  }

  const options: { value: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { value: 'light', label: 'Light', icon: <Sun size={14} /> },
    { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
    { value: 'system', label: 'System', icon: <Monitor size={14} /> },
  ];

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="ss-neu-inset"
      style={{
        display: 'inline-flex',
        padding: 4,
        gap: 4,
        borderRadius: 12,
      }}
    >
      {options.map((opt) => {
        const active = preference === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setThemePreference(opt.value)}
            aria-pressed={active}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              minHeight: 44,
              borderRadius: 9,
              border: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              background: active ? 'var(--btn-primary-bg)' : 'transparent',
              color: active ? 'var(--btn-primary-text)' : 'var(--text-secondary)',
              boxShadow: active ? 'var(--btn-primary-shadow)' : 'none',
              transition: 'all var(--transition-fast)',
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
