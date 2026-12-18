import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({
  label,
  error,
  helperText,
  leftIcon,
  rightElement,
  id,
  className = '',
  style,
  ...rest
}, ref) => {
  const generatedId = React.useId();
  const inputId = id || generatedId;

  return (
    <div className="ss-field">
      {label && (
        <label htmlFor={inputId} className="ss-label">
          {label}
        </label>
      )}
      <div className="ss-input-wrap">
        {leftIcon && (
          <span
            style={{
              position: 'absolute',
              left: 12,
              display: 'inline-flex',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          className={['ss-input', error ? 'ss-input-error' : '', className].filter(Boolean).join(' ')}
          style={{
            paddingLeft: leftIcon ? 38 : undefined,
            paddingRight: rightElement ? 44 : undefined,
            ...style,
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined}
          {...rest}
        />
        {rightElement && (
          <span
            style={{
              position: 'absolute',
              right: 8,
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            {rightElement}
          </span>
        )}
      </div>
      {error && (
        <span id={`${inputId}-error`} role="alert" className="ss-error-text">
          {error}
        </span>
      )}
      {!error && helperText && (
        <span id={`${inputId}-help`} style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {helperText}
        </span>
      )}
    </div>
  );
});
Input.displayName = 'Input';
