/* eslint-disable @next/next/no-img-element -- provider avatars come from many hosts; no image optimisation needed */
export function Avatar({ name, url, size = 48 }: { name: string; url: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return url ? (
    <img className="avatar" src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" />
  ) : (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">
      {initials || "?"}
    </span>
  );
}
