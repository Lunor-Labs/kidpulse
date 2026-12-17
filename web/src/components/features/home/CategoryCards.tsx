import Image from 'next/image';
import Link from 'next/link';
import { getCategories } from '@/lib/api';
import type { Category } from '@/types/catalog';

/** Short line under each collection's name, and a fallback picture. */
const CATEGORY_COPY: Record<string, { tagline: string; image?: string }> = {
  'painting-kit': {
    tagline: 'Paint-your-own figurines, brushes and colours in one box',
    image: '/images/categories/painting-kits.webp',
  },
  'painting-kits': {
    tagline: 'Paint-your-own figurines, brushes and colours in one box',
    image: '/images/categories/painting-kits.webp',
  },
  'learning-tools': {
    tagline: 'Hands-on number play',
    image: '/images/categories/learning-toys.jpg',
  },
  'learning-kit': { tagline: 'Build, paint, play', image: '/images/categories/stem-kits.jpg' },
  'flexi-toys': { tagline: 'Bendy, poseable pals' },
};

/** Soft background, then the arrow button's colour, per tile in order. */
const TILE_COLOURS = [
  { bg: 'bg-[#fff1c7]', tagline: 'text-brand-ink-soft' },
  { bg: 'bg-[#dcecff]', tagline: 'text-brand-sky-deep' },
  { bg: 'bg-[#dff3e4]', tagline: 'text-[#3f7d4f]' },
  { bg: 'bg-[#ffe3ea]', tagline: 'text-brand-berry-deep' },
  { bg: 'bg-[#ece5ff]', tagline: 'text-brand-indigo' },
];

const FALLBACK_CATEGORIES: Category[] = [
  {
    id: '1',
    name: 'Painting Kits',
    slug: 'painting-kit',
    description: null,
    imageUrl: null,
    sortOrder: 1,
    productCount: 1,
  },
  {
    id: '2',
    name: 'Learning Tools',
    slug: 'learning-tools',
    description: null,
    imageUrl: null,
    sortOrder: 2,
    productCount: 1,
  },
  {
    id: '3',
    name: '3D Puzzles',
    slug: 'learning-kit',
    description: null,
    imageUrl: null,
    sortOrder: 3,
    productCount: 1,
  },
  {
    id: '4',
    name: 'Flexi Toys',
    slug: 'flexi-toys',
    description: null,
    imageUrl: null,
    sortOrder: 4,
    productCount: 1,
  },
];

interface Tile {
  key: string;
  name: string;
  tagline: string;
  href: string;
  image: string | null;
}

/** Return gifts are a product, not a category, but belong with the collections. */
const GIFT_SETS_TILE: Tile = {
  key: 'gift-sets',
  name: 'Gift Sets',
  tagline: 'Ready-to-give return gifts',
  href: '/products/kidpulse-special-return-gifts',
  image: '/images/categories/gift-sets.webp',
};

function toTile(c: Category): Tile {
  const copy = CATEGORY_COPY[c.slug];
  return {
    key: c.id,
    name: c.name,
    tagline: copy?.tagline ?? `${c.productCount} product${c.productCount === 1 ? '' : 's'}`,
    href: `/products?category=${c.slug}`,
    image: c.imageUrl ?? copy?.image ?? null,
  };
}

function Arrow({ featured }: { featured: boolean }) {
  return (
    <span
      aria-hidden
      className={`shrink-0 items-center justify-center rounded-full text-brand-ink shadow-[0_2px_8px_rgba(27,11,128,0.12)] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:scale-110 ${
        featured ? 'flex h-11 w-11 bg-brand-gold text-lg' : 'hidden h-9 w-9 bg-white text-base sm:flex'
      }`}
    >
      →
    </span>
  );
}

function CollectionTile({ tile, index }: { tile: Tile; index: number }) {
  const featured = index === 0;
  const colour = TILE_COLOURS[index % TILE_COLOURS.length];
  return (
    <Link
      href={tile.href}
      className={`group flex flex-col rounded-[24px] p-2.5 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(27,11,128,0.14)] ${colour.bg} ${
        featured ? 'col-span-2 lg:row-span-2' : ''
      }`}
    >
      <div
        className={`relative overflow-hidden rounded-[18px] bg-white/60 ${
          featured ? 'aspect-[4/3] lg:aspect-auto lg:min-h-[300px] lg:flex-1' : 'aspect-[4/3]'
        }`}
      >
        {tile.image && (
          <Image
            src={tile.image}
            alt={tile.name}
            fill
            sizes={featured ? '(max-width: 1024px) 100vw, 50vw' : '(max-width: 1024px) 50vw, 25vw'}
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        )}
        {featured && (
          <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[0.75rem] font-bold text-brand-ink shadow-sm">
            <span className="h-2 w-2 rounded-full bg-brand-gold" />
            Most loved
          </span>
        )}
      </div>
      <div
        className={`flex items-center justify-between gap-3 ${featured ? 'px-3 pb-2 pt-4' : 'px-2 pb-1 pt-3'}`}
      >
        <div className="min-w-0">
          <h3
            className={`font-chewy font-bold leading-tight text-brand-indigo ${
              featured ? 'text-[1.7rem] sm:text-[2rem]' : 'text-[1.05rem] sm:text-[1.15rem]'
            }`}
          >
            {tile.name}
          </h3>
          <p
            className={`leading-snug ${colour.tagline} ${
              featured ? 'text-[0.9rem]' : 'text-[0.76rem] sm:text-[0.8rem]'
            }`}
          >
            {tile.tagline}
          </p>
        </div>
        <Arrow featured={featured} />
      </div>
    </Link>
  );
}

export async function CategoryCards() {
  let categories: Category[] = [];
  try {
    categories = await getCategories();
  } catch {
    categories = FALLBACK_CATEGORIES;
  }
  categories = categories.filter((c) => c.productCount > 0);
  if (categories.length === 0) categories = FALLBACK_CATEGORIES;

  // One big tile and four small ones: the first four collections, then gift sets.
  const tiles = [...categories.slice(0, 4).map(toTile), GIFT_SETS_TILE];

  return (
    <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-berry/10 px-3 py-1 text-[0.78rem] font-bold text-brand-berry">
            <span aria-hidden>✦</span> Shop by collection
          </span>
          <h2 className="font-chewy text-[1.9rem] font-bold leading-[1.1] text-brand-indigo sm:text-[2.5rem]">
            Made for little hands,
            <br />
            loved by <span className="text-brand-berry">big imaginations</span>.
          </h2>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-2 rounded-full border-2 border-brand-indigo px-5 py-2.5 text-[0.88rem] font-bold text-brand-indigo transition-colors hover:bg-brand-indigo hover:text-white"
        >
          View all products <span aria-hidden>→</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((tile, index) => (
          <CollectionTile key={tile.key} tile={tile} index={index} />
        ))}
      </div>
    </section>
  );
}
