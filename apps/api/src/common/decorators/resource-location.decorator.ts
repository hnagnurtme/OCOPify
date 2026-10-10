import { SetMetadata } from '@nestjs/common';

export const RESOURCE_LOCATION_KEY = 'resource-location';

export interface ResourceLocationOptions {
  path: string;
  nestedProperty?: string;
}

/** Location of the representation returned by a successful create operation. */
export const ResourceLocation = (options: ResourceLocationOptions): MethodDecorator =>
  SetMetadata(RESOURCE_LOCATION_KEY, options);
