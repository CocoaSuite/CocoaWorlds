/** A thumbnail of a project texture (loaded from the project on demand). */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { assetUrl, assetVersion, onAssetChanged } from '../assets';

export function TextureSwatch({ path, className = 'cw-mat-sw' }: { path: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const revision = useSyncExternalStore(onAssetChanged, () => assetVersion(path ?? ''));
  useEffect(() => {
    let live = true;
    setUrl(null);
    assetUrl(path).then(
      (u) => live && setUrl(u),
      () => live && setUrl(null),
    );
    return () => {
      live = false;
    };
  }, [path, revision]);
  return <span className={`${className} tex`} style={url ? { backgroundImage: `url(${url})` } : undefined} />;
}
