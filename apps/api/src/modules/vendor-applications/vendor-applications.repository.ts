import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';

import { Tx } from '@/core/database/drizzle.module.js';
import { users } from '@/core/database/schema/users.js';
import {
  NewVendorApplicationDocument,
  VendorApplicationDocument,
  vendorApplicationDocuments,
} from '@/core/database/schema/vendor-application-documents.js';
import {
  NewVendorApplicationEvent,
  VendorApplicationEvent,
  vendorApplicationEvents,
} from '@/core/database/schema/vendor-application-events.js';
import {
  NewVendorApplicationProduct,
  VendorApplicationProduct,
  vendorApplicationProducts,
} from '@/core/database/schema/vendor-application-products.js';
import {
  NewVendorApplication,
  VendorApplication,
  vendorApplications,
} from '@/core/database/schema/vendor-applications.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import { QueryVendorApplicationsDto } from './dto/query-vendor-applications.dto.js';

type LoosePartial<T> = { [K in keyof T]?: T[K] | undefined };

/** Just enough of the applicant to address a mail to them. */
export interface ApplicantContact {
  email: string;
  fullName: string;
}

export interface AdminVendorApplicationsList {
  items: VendorApplication[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class VendorApplicationsRepository {
  constructor(@Inject(TransactionManager) private readonly txManager: TransactionManager) {}

  /** Tìm hồ sơ đang mở gần nhất của một người dùng */
  async findOpenApplicationByUserId(
    userId: string,
    tx: Tx,
  ): Promise<VendorApplication | undefined> {
    const rows = await tx
      .select()
      .from(vendorApplications)
      .where(
        and(
          eq(vendorApplications.applicantUserId, userId),
          inArray(vendorApplications.status, ['DRAFT', 'SUBMITTED', 'NEED_INFO', 'RESUBMITTED']),
        ),
      )
      .orderBy(desc(vendorApplications.createdAt))
      .limit(1);

    return rows[0];
  }

  /**
   * Địa chỉ nhận thư của ứng viên. Hồ sơ chỉ lưu `applicantUserId`, nên phần
   * này phải đọc sang bảng `users`; giữ ở repository để module không phải phụ
   * thuộc vào module auth chỉ vì một lượt tra cứu.
   */
  async findApplicantContact(userId: string, tx: Tx): Promise<ApplicantContact | undefined> {
    const rows = await tx
      .select({ email: users.email, fullName: users.fullName })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return rows[0];
  }

  /** Tìm hồ sơ theo ID */
  async findById(id: string, tx: Tx): Promise<VendorApplication | undefined> {
    const rows = await tx
      .select()
      .from(vendorApplications)
      .where(eq(vendorApplications.id, id))
      .limit(1);
    return rows[0];
  }

  /** Khoá dòng hồ sơ với FOR UPDATE để chống race condition khi Admin duyệt */
  async findByIdForUpdate(id: string, tx: Tx): Promise<VendorApplication | undefined> {
    const rows = await tx
      .select()
      .from(vendorApplications)
      .where(eq(vendorApplications.id, id))
      .for('update')
      .limit(1);

    return rows[0];
  }

  async create(data: NewVendorApplication, tx: Tx): Promise<VendorApplication> {
    const [row] = await tx.insert(vendorApplications).values(data).returning();
    if (!row) {
      throw new Error('Failed to create vendor application');
    }
    return row;
  }

  async update(
    id: string,
    data: LoosePartial<NewVendorApplication>,
    tx: Tx,
  ): Promise<VendorApplication> {
    const [row] = await tx
      .update(vendorApplications)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(vendorApplications.id, id))
      .returning();
    if (!row) {
      throw new Error(`Failed to update vendor application ${id}`);
    }
    return row;
  }

  // --- DOCUMENTS ---
  async findDocumentsByApplicationId(
    applicationId: string,
    tx: Tx,
  ): Promise<VendorApplicationDocument[]> {
    return tx
      .select()
      .from(vendorApplicationDocuments)
      .where(eq(vendorApplicationDocuments.applicationId, applicationId));
  }

  async findDocumentById(id: string, tx: Tx): Promise<VendorApplicationDocument | undefined> {
    const rows = await tx
      .select()
      .from(vendorApplicationDocuments)
      .where(eq(vendorApplicationDocuments.id, id))
      .limit(1);

    return rows[0];
  }

  async insertDocument(
    data: NewVendorApplicationDocument,
    tx: Tx,
  ): Promise<VendorApplicationDocument> {
    const [row] = await tx.insert(vendorApplicationDocuments).values(data).returning();
    if (!row) {
      throw new Error('Failed to insert vendor application document');
    }
    return row;
  }

  async deleteDocument(id: string, tx: Tx): Promise<void> {
    await tx.delete(vendorApplicationDocuments).where(eq(vendorApplicationDocuments.id, id));
  }

  // --- PRODUCTS ---
  async findProductsByApplicationId(
    applicationId: string,
    tx: Tx,
  ): Promise<VendorApplicationProduct[]> {
    return tx
      .select()
      .from(vendorApplicationProducts)
      .where(eq(vendorApplicationProducts.applicationId, applicationId));
  }

  async findProductById(id: string, tx: Tx): Promise<VendorApplicationProduct | undefined> {
    const rows = await tx
      .select()
      .from(vendorApplicationProducts)
      .where(eq(vendorApplicationProducts.id, id))
      .limit(1);
    return rows[0];
  }

  async insertProduct(
    data: NewVendorApplicationProduct,
    tx: Tx,
  ): Promise<VendorApplicationProduct> {
    const [row] = await tx.insert(vendorApplicationProducts).values(data).returning();
    if (!row) {
      throw new Error('Failed to insert vendor application product');
    }
    return row;
  }

  async updateProduct(
    id: string,
    data: LoosePartial<NewVendorApplicationProduct>,
    tx: Tx,
  ): Promise<VendorApplicationProduct> {
    const [row] = await tx
      .update(vendorApplicationProducts)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(vendorApplicationProducts.id, id))
      .returning();
    if (!row) {
      throw new Error(`Failed to update vendor application product ${id}`);
    }
    return row;
  }
  async deleteProduct(id: string, tx: Tx): Promise<void> {
    await tx.delete(vendorApplicationProducts).where(eq(vendorApplicationProducts.id, id));
  }

  // -- AUDIT EVENTS ---
  async insertEvent(data: NewVendorApplicationEvent, tx: Tx): Promise<void> {
    await tx.insert(vendorApplicationEvents).values(data);
  }

  async findEventsByApplicationId(
    applicationId: string,
    tx: Tx,
  ): Promise<VendorApplicationEvent[]> {
    return tx
      .select()
      .from(vendorApplicationEvents)
      .where(eq(vendorApplicationEvents.applicationId, applicationId))
      .orderBy(desc(vendorApplicationEvents.createdAt));
  }

  // -- ADMIN LIST QUERY ---
  async listForAdmin(
    query: QueryVendorApplicationsDto,
    tx: Tx,
  ): Promise<AdminVendorApplicationsList> {
    const { page, limit, status, search } = query;
    const offset = (page - 1) * limit;

    const conditions = [];
    if (status) {
      conditions.push(eq(vendorApplications.status, status));
    }
    if (search) {
      const escaped = search.replace(/([%_\\])/g, '\\$1');
      conditions.push(
        or(
          ilike(vendorApplications.legalName, `%${escaped}%`),
          ilike(vendorApplications.taxId, `%${escaped}%`),
          ilike(vendorApplications.hotline, `%${escaped}%`),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [items, totalResult] = await Promise.all([
      tx
        .select()
        .from(vendorApplications)
        .where(whereClause)
        .orderBy(desc(vendorApplications.createdAt))
        .limit(limit)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(vendorApplications)
        .where(whereClause),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
