import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
  framed?: boolean;
  alt?: string;
}

export const AppLogo: React.FC<AppLogoProps> = ({
  size = 40,
  className = '',
  framed = false,
  alt = 'Swasthya Saathi logo',
}) => {
  const img = (
    <img
      src="/logo.png"
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      className={framed ? 'ss-app-logo-img' : `ss-app-logo-img ${className}`.trim()}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );

  if (!framed) {
    return img;
  }

  const frameSize = Math.round(size * 1.24);
  return (
    <span className={`ss-app-logo-frame ${className}`.trim()} style={{ width: frameSize, height: frameSize }}>
      {img}
    </span>
  );
};
