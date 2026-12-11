import mongoose, { Schema, type Document, type Types } from 'mongoose';

export const STAFF_ROLES = ['owner', 'admin', 'agent'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface IMembership extends Document {
  orgId: Types.ObjectId;
  userId: Types.ObjectId;
  role: StaffRole;
  createdAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: STAFF_ROLES, required: true },
  },
  { timestamps: true },
);

membershipSchema.index({ orgId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1 });

export const MembershipModel = mongoose.model<IMembership>('Membership', membershipSchema);
