import { useEffect, useMemo, useState } from 'react';
import { normalizeImageUrl } from '../../lib/imageUrl';
import { usePrivateFile, isPrivateFile } from './PrivateFile';

export default function SafeImage({ src, alt = '', className = '', fallback = null }) {
  const [imgError, setImgError] = useState(false);
  const { url: privateUrl } = usePrivateFile(src);
  const imageUrl = useMemo(() => isPrivateFile(src) ? privateUrl : normalizeImageUrl(src), [src, privateUrl]);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (!imageUrl || imgError) return fallback;

  return (
    <img
      src={imageUrl}
      alt={alt}
      className={className}
      onError={() => setImgError(true)}
    />
  );
}
