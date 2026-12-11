import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface OrgProfile {
  name: string;
  assistantName: string;
  website: string;
  docsUrl: string;
  description: string;
  topics: string[];
  promptStarters: string[];
  greetingChips: string[];
  recoveryChips: string[];
}

export interface IOrganization extends Document<Types.ObjectId>, OrgProfile {
  slug: string;
  createdBy: Types.ObjectId | null;
  usageDay: string;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const text = (maxlength: number, fallback?: string) => ({
  type: String,
  trim: true,
  maxlength,
  ...(fallback === undefined ? { required: true } : { default: fallback }),
});

const organizationSchema = new Schema<IOrganization>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: text(80),
    assistantName: text(60, 'LensBot'),
    website: text(300, ''),
    docsUrl: text(300, ''),
    description: text(600, ''),
    topics: { type: [String], default: [] },
    promptStarters: { type: [String], default: [] },
    greetingChips: { type: [String], default: [] },
    recoveryChips: { type: [String], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    usageDay: { type: String, default: '' },
    usageCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const OrganizationModel = mongoose.model<IOrganization>('Organization', organizationSchema);
