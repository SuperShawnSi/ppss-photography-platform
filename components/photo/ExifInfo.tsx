type ExifInfoProps = {
  exif: {
    make?: string;
    model?: string;
    lens?: string;
    focalLength?: string;
    aperture?: string;
    shutterSpeed?: string;
    iso?: number;
    takenAt?: string;
  };
};

function ExifRow({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] py-2 text-sm">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[color:var(--text-soft)]">{label}</span>
      <span className="text-sm text-[color:var(--foreground)]">{value}</span>
    </div>
  );
}

export function ExifInfo({ exif }: ExifInfoProps) {
  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[color:var(--surface)] p-5 shadow-[var(--shadow)]">
      <h2 className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--text-soft)]">EXIF / Metadata</h2>
      <ExifRow label="Camera Make" value={exif.make} />
      <ExifRow label="Camera Model" value={exif.model} />
      <ExifRow label="Lens" value={exif.lens} />
      <ExifRow label="Focal Length" value={exif.focalLength} />
      <ExifRow label="Aperture" value={exif.aperture} />
      <ExifRow label="Shutter" value={exif.shutterSpeed} />
      <ExifRow label="ISO" value={exif.iso} />
      <ExifRow label="Taken At" value={exif.takenAt} />
    </section>
  );
}
