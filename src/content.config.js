import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),   // id from images.yaml or /images/... path
    draft: z.boolean().default(false),
  }),
});
const link = z.object({ label: z.string(), url: z.string().url(), kind: z.string().default('page') });
// Pictures need a credit and a licence: only use openly licensed or public-domain images.
const picture = z.object({ src: z.string(), alt: z.string(), credit: z.string(), licence: z.string(), page: z.string().url(), caption: z.string().default('') });
const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    section: z.string(),
    description: z.string(),
    lead: z.boolean().default(false),      // front-page headline; the newest story if none is set
    image: picture.optional(),
    gallery: z.array(picture).default([]),
    facts: z.array(z.tuple([z.string(), z.string()])).default([]),
    attachments: z.array(link).default([]), // kind: page | data | docs | paper | pdf | image | video
    sources: z.array(link).min(1),
    draft: z.boolean().default(false),
  }),
});
export const collections = { blog, news };
