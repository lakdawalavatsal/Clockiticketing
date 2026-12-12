interface FeaturedPosterItem {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  alt: string;
}

const FEATURED_POSTERS: FeaturedPosterItem[] = [
  {
    id: 'karan-aujla-ppop-culture',
    title: 'Karan Aujla — P-Pop Culture India Tour',
    subtitle: 'Kolkata · Apr 03, 2026',
    src: '/posters/karan-aujla-ppop-culture.jpeg',
    alt: 'Promotional poster for Karan Aujla — P-Pop Culture India Tour 2026 in Kolkata',
  },
  {
    id: 'samay-raina-live',
    title: 'Samay Raina Live',
    subtitle: 'Escoplan Presents',
    src: '/posters/samay-raina-live.jpeg',
    alt: 'Promotional poster for Escoplan Presents Samay Raina Live',
  },
  {
    id: 'eetha',
    title: 'EETHA',
    subtitle: 'Directed by Laxman Utekar',
    src: '/posters/eetha.jpg',
    alt: 'Promotional poster for EETHA directed by Laxman Utekar',
  },
];

export function FeaturedPosters() {
  return (
    <section aria-labelledby="featured-posters-heading" className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="featured-posters-heading" className="text-xl font-bold text-slate-900">
          Featured Posters
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Standalone promotional posters, separate from the bookable upcoming events above.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED_POSTERS.map((poster) => (
            <figure
              key={poster.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="h-64 w-full overflow-hidden rounded-t-2xl bg-slate-900">
                <img
                  src={poster.src}
                  alt={poster.alt}
                  className="h-full w-full rounded-t-2xl object-cover object-top"
                />
              </div>
              <figcaption className="p-4">
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  Featured poster
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{poster.title}</h3>
                <p className="mt-1 text-xs text-slate-600">{poster.subtitle}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
