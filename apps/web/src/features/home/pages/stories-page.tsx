import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { useStoriesPage } from '@/features/home/api';
import { StorefrontFooter, StorefrontHeader } from '@/features/home/components';
import { provinceNameOf } from '@/features/home/utils/story-location';
import { Button } from '@/shared/ui';

const PAGE_SIZE = 9;

export function StoriesPage() {
  const { t } = useTranslation('home');
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const { data, isLoading, isError } = useStoriesPage(page, PAGE_SIZE);

  return (
    <div className="text-foreground flex min-h-screen flex-col bg-white font-sans antialiased">
      <StorefrontHeader />
      <main className="max-w-storefront mx-auto w-full flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="text-primary text-label flex items-center gap-1.5 font-bold uppercase tracking-wider">
          <BookOpen className="size-4" />
          <span>{t('stories.badge')}</span>
        </div>
        <h1 className="text-title sm:text-display mt-1 font-black tracking-tight">
          {t('stories.title')}
        </h1>

        {isLoading ? (
          <div className="rounded-overlay bg-sunken/50 mt-6 h-72 w-full animate-pulse" />
        ) : isError || !data || data.items.length === 0 ? (
          <p className="text-muted-foreground text-body mt-8">{t('stories.empty')}</p>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {data.items.map((story) => (
                <article
                  key={story.id}
                  className="border-border/80 rounded-overlay hover:border-primary/40 group flex flex-col overflow-hidden border bg-white transition-all hover:-translate-y-1"
                >
                  <Link
                    to={`/stories/${story.slug}`}
                    className="bg-muted aspect-video w-full overflow-hidden"
                  >
                    {story.cover.url ? (
                      <img
                        src={story.cover.url}
                        alt={story.cover.altText || story.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : null}
                  </Link>
                  <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
                    <div className="text-muted-foreground text-label">
                      <span>{provinceNameOf(story.location)}</span>
                      <span className="mx-1.5">•</span>
                      <span>{t('stories.readingTime', { minutes: story.readingTimeMinutes })}</span>
                    </div>
                    <h2 className="group-hover:text-primary text-body mt-1 line-clamp-2 font-bold leading-snug">
                      <Link to={`/stories/${story.slug}`}>{story.title}</Link>
                    </h2>
                    <p className="text-muted-foreground text-label mt-2 line-clamp-3 leading-relaxed">
                      {story.excerpt}
                    </p>
                    <Link
                      to={`/stories/${story.slug}`}
                      className="text-primary text-label mt-4 inline-flex items-center gap-1.5 font-bold hover:underline"
                    >
                      <span>{t('stories.readMore')}</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {data.meta.totalPages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-3" aria-label="pagination">
                <Button
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => {
                    setParams({ page: String(page - 1) });
                  }}
                >
                  <ArrowLeft className="size-4" />
                  {t('stories.prev')}
                </Button>
                <span className="text-body">
                  {page} / {data.meta.totalPages}
                </span>
                <Button
                  variant="outline"
                  disabled={page >= data.meta.totalPages}
                  onClick={() => {
                    setParams({ page: String(page + 1) });
                  }}
                >
                  {t('stories.next')}
                  <ArrowRight className="size-4" />
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
