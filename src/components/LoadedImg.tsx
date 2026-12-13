'use client';

import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react';

/**
 * An image that stays hidden until it has fully loaded, then fades in, so
 * nobody sees a photo arrive line by line. The box behind it shows meanwhile.
 */
export function LoadedImg({ className = '', alt, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  // Already in the browser's cache: the load event may have fired before React listened.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      alt={alt}
      {...rest}
      onLoad={() => setLoaded(true)}
      className={`${className} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
    />
  );
}
