import { ArrowRight, BookOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useFeaturedStories } from '@/features/home/api';

export function StoriesSection() {
  const { t } = useTranslation('home');
  const { data: stories = [], isLoading } = useFeaturedStories(3);

  if (isLoading) {
    return (
      <section className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="rounded-overlay h-72 w-full animate-pulse bg-slate-200/50" />
      </section>
    );
  }

  if (stories.length === 0) return null;

  return (
    <section className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Header matching Figma stories.png */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="text-primary text-label flex items-center gap-1.5 font-bold uppercase tracking-wider">
            <BookOpen className="size-4" />
            <span>{t('stories.badge')}</span>
          </div>
          <h2 className="text-foreground text-title sm:text-display mt-1 font-black tracking-tight">
            {t('stories.title')}
          </h2>
        </div>

        <Link
          to="/stories"
          className="text-primary text-body inline-flex items-center gap-1 font-bold transition-all hover:underline"
        >
          <span>{t('stories.viewAll')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* 3 Story Cards matching Figma */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {stories.map((story) => {
          const coverUrl = story.cover.url;
          const provinceName =
            story.location &&
            typeof story.location === 'object' &&
            'provinceName' in story.location &&
            typeof story.location.provinceName === 'string'
              ? story.location.provinceName
              : 'Việt Nam';

          return (
            <article
              key={story.id}
              className="border-border/80 shadow-xs hover:border-primary/40 rounded-overlay hover:shadow-floating group flex flex-col overflow-hidden border bg-white transition-all duration-300 hover:-translate-y-1"
            >
              {/* Cover Image 16:9 matching Figma */}
              <Link
                to={`/stories/${story.slug}`}
                className="relative aspect-video w-full overflow-hidden bg-slate-100"
              >
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={story.cover.altText || story.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="text-primary flex h-full w-full items-center justify-center bg-slate-100">
                    <BookOpen className="size-10 opacity-30" />
                  </div>
                )}
              </Link>

              {/* Content matching Figma */}
              <div className="flex flex-1 flex-col pt-3">
                {/* Meta location & reading time */}
                <div className="text-muted-foreground text-label px-4">
                  <span>{provinceName}</span>
                  <span className="mx-1.5">•</span>
                  <span>{t('stories.readingTime', { minutes: story.readingTimeMinutes })}</span>
                </div>

                {/* Title */}
                <h3 className="text-foreground group-hover:text-primary text-body mt-1 line-clamp-2 px-4 font-bold leading-snug transition-colors">
                  <Link to={`/stories/${story.slug}`}>{story.title}</Link>
                </h3>

                {/* Excerpt */}
                <p className="text-muted-foreground text-label mt-2 line-clamp-3 px-4 leading-relaxed">
                  {story.excerpt}
                </p>

                {/* Link at bottom */}
                <div className="mb-4 mt-4 px-4">
                  <Link
                    to={`/stories/${story.slug}`}
                    className="text-primary text-label inline-flex items-center gap-1.5 font-bold transition-all hover:gap-2 hover:underline"
                  >
                    <span>{t('stories.readMore')}</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
