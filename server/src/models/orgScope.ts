import { Schema, type Aggregate, type Query } from 'mongoose';

declare module 'mongoose' {
  interface QueryOptions {
    /** Explicitly span every organization. Only for per-user operations such as claiming guest chats. */
    allOrgs?: boolean;
  }
}

const SCOPED_QUERIES =
  /^(find|findOne|countDocuments|distinct|updateOne|updateMany|replaceOne|deleteOne|deleteMany|findOneAndUpdate|findOneAndDelete|findOneAndReplace)$/;

/** Adds a required `orgId` and rejects any query or aggregation that does not filter on it. */
export function orgScope(schema: Schema): void {
  schema.add({ orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true } });
  schema.index({ orgId: 1, createdAt: -1 });

  schema.pre(SCOPED_QUERIES, function (this: Query<unknown, unknown>) {
    if (this.getOptions().allOrgs) return;
    if (!this.getFilter().orgId) {
      throw new Error(`Unscoped query on ${this.model.modelName}: filter must include orgId`);
    }
  });

  schema.pre('aggregate', function (this: Aggregate<unknown>) {
    const first = this.pipeline()[0] as { $match?: { orgId?: unknown } } | undefined;
    if (!first?.$match?.orgId) {
      throw new Error('Unscoped aggregation: the first stage must $match orgId');
    }
  });
}
