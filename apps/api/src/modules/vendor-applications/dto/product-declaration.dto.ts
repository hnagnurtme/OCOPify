import { createZodDto } from 'nestjs-zod';

import { addProductDeclarationSchema, updateProductDeclarationSchema } from '@repo/shared-types';

export class AddProductDeclarationDto extends createZodDto(addProductDeclarationSchema) {}

export class UpdateProductDeclarationDto extends createZodDto(updateProductDeclarationSchema) {}

export { addProductDeclarationSchema, updateProductDeclarationSchema };
