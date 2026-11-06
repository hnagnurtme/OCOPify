import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

import { useStoryDetail } from '@/features/home/api';
import { StorefrontFooter, StorefrontHeader } from '@/features/home/components';
import { provinceNameOf } from '@/features/home/utils/story-location';

interface BodyBlock {
  id: string;
  heading: boolean;
  text: string;
}

/** Parses the `### heading` + paragraph subset the seed and admin editor emit. */
function parseBody(body: string): BodyBlock[] {
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line, position) => {
      const heading = /^#{1,6}\s+(.*)$/.exec(line);
      return {
        id: `block-${String(position)}`,
        heading: heading !== null,
        text: heading?.[1] ?? line,
      };
    });
}

function StoryBody({ body }: { body: string }) {
  return (
    <div className="space-y-4">
      {parseBody(body).map((block) =>
        block.heading ? (
          <h2 key={block.id} className="text-title mt-6 font-bold">
            {block.text}
          </h2>
        ) : (
          <p key={block.id} className="text-body leading-relaxed">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}

export function StoryDetailPage() {
  const { t } = useTranslation('home');
  const { slug } = useParams<{ slug: string }>();
  const { data: story, isLoading, isError } = useStoryDetail(slug);

  return (
    <div className="text-foreground flex min-h-screen flex-col bg-white font-sans antialiased">
      <StorefrontHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <Link
          to="/stories"
          className="text-primary text-label inline-flex items-center gap-1.5 font-bold hover:underline"
        >
          <ArrowLeft className="size-4" />
          {t('stories.backToList')}
        </Link>

        {isLoading ? (
          <div className="rounded-overlay bg-sunken/50 mt-6 h-96 w-full animate-pulse" />
        ) : isError || !story ? (
          <p className="text-muted-foreground text-body mt-8">{t('stories.notFound')}</p>
        ) : (
          <article className="mt-6">
            <h1 className="text-display font-black tracking-tight">{story.title}</h1>
            <div className="text-muted-foreground text-label mt-2">
              <span>{provinceNameOf(story.location)}</span>
              <span className="mx-1.5">•</span>
              <span>{t('stories.readingTime', { minutes: story.readingTimeMinutes })}</span>
            </div>
            {story.cover.url ? (
              <img
                src={story.cover.url}
                alt={story.cover.altText || story.title}
                className="rounded-overlay mt-6 aspect-video w-full object-cover"
              />
            ) : null}
            <div className="mt-6">
              <StoryBody body={story.body} />
            </div>
          </article>
        )}
      </main>
      <StorefrontFooter />
    </div>
  );
}
