import { AppIcon } from "./app-icon";

export function BrandMark({ compact = false }: { readonly compact?: boolean }) {
  return (
    <span className="brand-mark">
      <span className="brand-mark__symbol"><AppIcon name="school" /></span>
      {compact ? null : (
        <span className="brand-mark__text">
          <strong>BelajarGratis</strong>
          <small>Ruang tumbuh bersama</small>
        </span>
      )}
    </span>
  );
}
