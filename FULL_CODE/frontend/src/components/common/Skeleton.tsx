import React from 'react';

export interface SkeletonProps {
  variant?: 'row' | 'card';
  count?: number;
  height?: number;
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'row',
  count = 3,
  height,
  className = '',
}) => {
  const defaultHeight = variant === 'card' ? 112 : 64;
  const resolvedHeight = height ?? defaultHeight;

  return (
    <div
      className={`ss-skeleton-group ${className}`.trim()}
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`ss-skeleton ss-skeleton--${variant}`}
          style={{ height: resolvedHeight }}
        />
      ))}
    </div>
  );
};
