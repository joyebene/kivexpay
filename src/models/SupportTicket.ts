import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const TICKET_CATEGORIES = ["unauthorized_transaction", "suspicious_activity", "account_compromise", "fraud", "payment_problem", "general"] as const;
export const TICKET_STATUSES = ["open", "in_progress", "waiting_for_customer", "resolved", "closed"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

const SupportTicketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    subject: { type: String, required: true, maxlength: 160 },
    category: { type: String, enum: TICKET_CATEGORIES, required: true },
    status: { type: String, enum: TICKET_STATUSES, default: "open", index: true },
    priority: { type: String, enum: TICKET_PRIORITIES, default: "medium", index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", index: true },
    relatedTransaction: { type: Schema.Types.ObjectId, ref: "Transaction" },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
SupportTicketSchema.index({ status: 1, priority: -1, lastMessageAt: -1 });

export const SupportTicket: Model<InferSchemaType<typeof SupportTicketSchema>> =
  (models.SupportTicket as Model<InferSchemaType<typeof SupportTicketSchema>>) || model("SupportTicket", SupportTicketSchema);
