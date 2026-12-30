// Official wordmark: https://about.kick.com/brand
// Keep its proportions and brand colour unchanged, on a consistently dark field.
export function KickLogo({ decorative = false }: { decorative?: boolean }) {
  return (
    <span className="kick-wordmark">
      <img src="/img/brand/kick-logo.svg" width={48} height={16} alt={decorative ? '' : 'Kick'} />
    </span>
  );
}
