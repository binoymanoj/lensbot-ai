import mongoose, { Schema, type Document } from 'mongoose';

export type AuthProvider = 'local' | 'google' | 'both';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string | null;
  googleId?: string;
  authProvider: AuthProvider;
  avatarUrl: string | null;
  emailVerified: boolean;
  failedLoginAttempts: number;
  lockUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: null, select: false },
    // No default: a sparse unique index still indexes an explicit null, allowing only one such user.
    googleId: { type: String, unique: true, sparse: true },
    authProvider: { type: String, enum: ['local', 'google', 'both'], default: 'local' },
    avatarUrl: { type: String, default: null },
    emailVerified: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const UserModel = mongoose.model<IUser>('User', userSchema);
