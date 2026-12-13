import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/**
 * Gallery collection.
 *
 * The front matter schema is backwards compatible with the old Jekyll
 * template: an existing `_posts/*.md` file can be dropped into
 * `src/content/galleries/` unchanged (only `excerpt` was renamed to
 * `description`, and `date` should be a real date).
 */
const galleries = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/galleries' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string().optional(),
    place: z.string().optional(),
    camera: z.string().optional(),
    gallery: z
      .array(
        z.object({
          /** Original image URL (your object storage, Imgur, …) */
          image: z.string().url(),
          /** Optional caption; may contain inline HTML */
          description: z.string().optional(),
          /** Optional intrinsic size — skips the build-time lookup */
          width: z.number().int().positive().optional(),
          height: z.number().int().positive().optional(),
        }),
      )
      .min(1),
    /** 0-based index of the image used for the home card */
    'card-image': z.number().int().optional(),
    /** 0-based index of the image used for the banner (defaults to card-image) */
    'banner-image': z.number().int().optional(),
    /** Vertical focal point in % (0 = top of the image, 100 = bottom) */
    'card-offset': z.number().min(0).max(100).optional(),
    'banner-offset': z.number().min(0).max(100).optional(),
  }),
});

export const collections = { galleries };
