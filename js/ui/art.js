// Ilustraciones de las tarjetas de la portada y logo de Jaleo.
// Cada ilustración usa solo tonos del color de su tarjeta (nada de negro transparente).

export const LOGO = `<svg viewBox="0 0 512 512" aria-hidden="true">
  <rect x="76" y="76" width="166" height="166" rx="44" fill="#C8A8F0"/>
  <rect x="270" y="76" width="166" height="166" rx="44" fill="#FF6B5B"/>
  <rect x="76" y="270" width="166" height="166" rx="44" fill="#FFD15C"/>
  <rect x="274" y="274" width="166" height="166" rx="44" fill="#4FD1C5" transform="rotate(12 357 357)"/>
</svg>`;

export const ART = {
  mimica: `<svg viewBox="0 0 200 200" aria-hidden="true">
  <path d="M30 150c20-10 30 10 50 0s30 10 50 0" stroke="#B592EC" stroke-width="7" fill="none" stroke-linecap="round"/>
  <g transform="translate(96 62) rotate(16 40 50)">
    <path d="M0 6C25-4 55-4 80 6C84 58 66 88 40 100C14 88-4 58 0 6Z" fill="#A47AE4"/>
    <path d="M12 30l20 6M68 30l-20 6" stroke="#6E45B8" stroke-width="6" stroke-linecap="round"/>
    <path d="M14 44q10-9 20 0q-10 7-20 0zM46 44q10-9 20 0q-10 7-20 0z" fill="#6E45B8"/>
    <path d="M20 80q20-22 40 0q-20-9-40 0z" fill="#6E45B8"/>
    <path d="M22 52q-2 10 2 16" stroke="#C7AEF4" stroke-width="4" stroke-linecap="round" fill="none"/>
  </g>
  <g transform="translate(28 34) rotate(-14 40 50)">
    <path d="M0 6C25-4 55-4 80 6C84 58 66 88 40 100C14 88-4 58 0 6Z" fill="#E9DDFB"/>
    <path d="M12 28q10-8 20 0M48 28q10-8 20 0" stroke="#8F62D6" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M14 42q10-10 20 0q-10 5-20 0zM46 42q10-10 20 0q-10 5-20 0z" fill="#8F62D6"/>
    <path d="M18 62q22 26 44 0q-22 10-44 0z" fill="#8F62D6"/>
    <circle cx="14" cy="58" r="6" fill="#D6C1F7"/><circle cx="66" cy="58" r="6" fill="#D6C1F7"/>
  </g>
</svg>`,
  dibujar: `<svg viewBox="0 0 200 200" aria-hidden="true">
  <path d="M100 26c52 0 86 32 86 72c0 30-24 38-42 32c-14-5-24 4-20 18c5 18-8 30-28 30c-48 0-84-34-84-76s38-76 88-76z" fill="#FF9488"/>
  <circle cx="132" cy="142" r="12" fill="#FF6B5B"/>
  <circle cx="64" cy="80" r="15" fill="#C93427"/><circle cx="102" cy="58" r="15" fill="#E5483A"/>
  <circle cx="142" cy="70" r="15" fill="#FFC6BF"/><circle cx="58" cy="124" r="15" fill="#FFB0A7"/>
  <g transform="rotate(-35 120 120)">
    <rect x="96" y="112" width="100" height="14" rx="7" fill="#8E2219"/>
    <rect x="80" y="110" width="20" height="18" rx="3" fill="#FFC6BF"/>
    <path d="M80 110c-24 0-34 9-40 9c6 0 16 9 40 9z" fill="#C93427"/>
  </g>
</svg>`,
  impostor: `<svg viewBox="0 0 200 200" aria-hidden="true">
  <rect x="40" y="56" width="50" height="12" rx="6" fill="#D9A21C"/><rect x="110" y="56" width="50" height="12" rx="6" fill="#D9A21C"/>
  <circle cx="66" cy="96" r="26" fill="#F2BE3A" stroke="#D9A21C" stroke-width="9"/>
  <circle cx="134" cy="96" r="26" fill="#F2BE3A" stroke="#D9A21C" stroke-width="9"/>
  <path d="M92 94q8-8 16 0" stroke="#D9A21C" stroke-width="8" fill="none" stroke-linecap="round"/>
  <ellipse cx="100" cy="128" rx="17" ry="21" fill="#E8AE2A"/>
  <path d="M56 160q22-22 44-6q22-16 44 6q-22 12-44 2q-22 10-44-2z" fill="#C48E10"/>
</svg>`,
  ladrillo: `<svg viewBox="0 0 200 200" aria-hidden="true">
  <rect x="30" y="150" width="150" height="10" rx="5" fill="#4F8BE8"/>
  <rect x="42" y="92" width="44" height="58" rx="6" fill="#A9CBFF"/>
  <path d="M38 96l26-24 26 24z" fill="#4F8BE8"/>
  <rect x="55" y="118" width="18" height="32" rx="3" fill="#4F8BE8"/>
  <rect x="98" y="46" width="62" height="104" rx="8" fill="#3F78D6"/>
  <g fill="#A9CBFF"><rect x="108" y="58" width="14" height="14" rx="3"/><rect x="136" y="58" width="14" height="14" rx="3"/>
  <rect x="108" y="82" width="14" height="14" rx="3"/><rect x="136" y="82" width="14" height="14" rx="3"/>
  <rect x="108" y="106" width="14" height="14" rx="3"/><rect x="136" y="106" width="14" height="14" rx="3"/></g>
  <rect x="120" y="128" width="18" height="22" rx="3" fill="#A9CBFF"/>
</svg>`,
  beber: `<svg viewBox="0 0 220 200" aria-hidden="true">
  <g transform="rotate(-14 70 120)">
    <path d="M98 96h12a16 16 0 0 1 0 44h-12" stroke="#7EE0D6" stroke-width="12" fill="none"/>
    <rect x="40" y="82" width="62" height="92" rx="12" fill="#7EE0D6"/>
    <rect x="54" y="100" width="9" height="58" rx="4.5" fill="#5BD4C8"/><rect x="74" y="100" width="9" height="58" rx="4.5" fill="#5BD4C8"/>
    <path d="M36 86c0-14 12-20 22-14c4-12 22-14 28-2c10-6 22 2 18 16z" fill="#E6FAF7"/>
  </g>
  <g transform="rotate(14 150 120)">
    <path d="M122 96h-12a16 16 0 0 0 0 44h12" stroke="#2FB3A7" stroke-width="12" fill="none"/>
    <rect x="118" y="82" width="62" height="92" rx="12" fill="#2FB3A7"/>
    <rect x="132" y="100" width="9" height="58" rx="4.5" fill="#259A8F"/><rect x="152" y="100" width="9" height="58" rx="4.5" fill="#259A8F"/>
    <path d="M114 86c0-14 12-20 22-14c4-12 22-14 28-2c10-6 22 2 18 16z" fill="#C9F4EF"/>
  </g>
  <circle cx="110" cy="44" r="7" fill="#E6FAF7"/><circle cx="92" cy="30" r="5" fill="#C9F4EF"/><circle cx="128" cy="26" r="5" fill="#C9F4EF"/>
</svg>`,
};
