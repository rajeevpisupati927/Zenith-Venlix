import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: number | string;
}

export const Card: React.FC<CardProps> = ({
  interactive = false,
  padding = 18,
  className = '',
  style,
  children,
  ...rest
}) => {
  return (
    <div
      className={['ss-card', interactive ? 'ss-card-interactive' : '', className]
        .filter(Boolean)
        .join(' ')}
      style={{ padding, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
};
