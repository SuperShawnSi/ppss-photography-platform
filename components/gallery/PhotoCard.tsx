import Image from "next/image";
import Link from "next/link";

type PhotoCardProps = {
  photo: {
    id: string;
    title: string;
    src: string;
    blurDataURL?: string;
    width: number;
    height: number;
  };
};

export function PhotoCard({ photo }: PhotoCardProps) {
  return (
    <article className="group overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow)]">
      <Link href={`/photo/${photo.id}`}>
        <Image
          src={photo.src}
          alt={photo.title}
          width={photo.width}
          height={photo.height}
          className="h-auto w-full transition duration-700 group-hover:scale-[1.015] group-hover:contrast-105"
          placeholder={photo.blurDataURL ? "blur" : "empty"}
          blurDataURL={photo.blurDataURL}
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
        />
      </Link>
      <div className="flex items-center justify-between p-3">
        <h3 className="line-clamp-1 text-sm font-medium text-[color:var(--foreground)]">{photo.title}</h3>
        <span className="font-mono text-[10px] uppercase tracking-widest text-[color:var(--text-soft)]">frame</span>
      </div>
    </article>
  );
}
