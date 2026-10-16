import type { operations } from '@repo/api-contract';

type Data<T> = T extends { content: { 'application/json': { data: infer D } } } ? D : never;

/**
 * Every shape comes from the generated contract. A hand-written response
 * interface compiles for exactly as long as the two happen to agree, and the
 * divergence shows up as a field that is quietly `undefined` in production.
 */
export type VendorApplication = Data<
  operations['VendorApplicationsController_getMyApplication_v1']['responses'][200]
>;

export type ApplicationDocument = VendorApplication['documents'][number];
export type ApplicationProduct = VendorApplication['products'][number];

export type PresignedUpload = Data<
  operations['VendorApplicationsController_getPresignedUploadUrl_v1']['responses'][201]
>;

/**
 * The admin queue's response, envelope and all.
 *
 * `meta` sits beside `data` rather than inside it, because the paginated branch
 * of `TransformInterceptor` flattens `{ items, meta }` to `{ data, meta }`.
 * Reading it through `Data<...>` would hand back the array alone and lose the
 * page count.
 */
export type AdminApplicationListEnvelope =
  operations['AdminVendorApplicationsController_listApplications_v1']['responses'][200] extends {
    content: { 'application/json': infer E };
  }
    ? E
    : never;

export interface AdminApplicationList {
  items: AdminApplicationListEnvelope['data'];
  meta: AdminApplicationListEnvelope['meta'];
}

export type AdminApplicationDetail = Data<
  operations['AdminVendorApplicationsController_getApplicationDetails_v1']['responses'][200]
>;

type Body<T> = T extends { requestBody: { content: { 'application/json': infer B } } } ? B : never;

/**
 * What the wizard posts. Taken from the contract rather than from the Zod
 * schema's `z.infer`, because the two differ where the schema transforms: the
 * tax id arrives as a string and leaves normalised, and dates cross the wire as
 * strings rather than as `Date`.
 */
export type ApplicationDraftInput = Body<operations['VendorApplicationsController_updateDraft_v1']>;

/** The full body `getOrCreateDraft` needs; every NOT NULL column is in it. */
export type ApplicationCreateInput = Body<
  operations['VendorApplicationsController_getOrCreateDraft_v1']
>;

export type ProductDeclarationInput = Body<
  operations['VendorApplicationsController_addProduct_v1']
>;

export type PresignedUploadInput = Body<
  operations['VendorApplicationsController_getPresignedUploadUrl_v1']
>;

export type ConfirmDocumentInput = Body<
  operations['VendorApplicationsController_confirmDocumentUpload_v1']
>;

/** `accept` answers with the hồ sơ **and** the gian hàng it just created. */
export type AcceptApplicationResult = Data<
  operations['AdminVendorApplicationsController_acceptApplication_v1']['responses'][200]
>;
