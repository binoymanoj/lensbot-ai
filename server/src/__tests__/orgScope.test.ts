import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { LlmTraceModel } from '../models/LlmTrace.model.js';
import { TicketModel } from '../models/Ticket.model.js';

// The guard throws before anything is sent to MongoDB, so no connection is needed.
describe('Tenant query guard', () => {
  const id = new mongoose.Types.ObjectId();

  it('rejects queries that do not filter on orgId', async () => {
    await expect(TicketModel.find().exec()).rejects.toThrow('Unscoped query');
    await expect(TicketModel.findById(id).exec()).rejects.toThrow('Unscoped query');
    await expect(TicketModel.updateMany({ status: 'open' }, { status: 'resolved' }).exec()).rejects.toThrow('Unscoped query');
    await expect(TicketModel.countDocuments().exec()).rejects.toThrow('Unscoped query');
  });

  it('rejects aggregations whose first stage does not match orgId', async () => {
    await expect(LlmTraceModel.aggregate([{ $group: { _id: null } }]).exec()).rejects.toThrow('Unscoped aggregation');
  });
});
