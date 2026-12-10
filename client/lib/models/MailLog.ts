import { Schema, model, models } from "mongoose";

/** One row per send from the admin mail desk: who, to whom, how many got through. */
const mailLogSchema = new Schema({
  by: { type: String, required: true },
  subject: { type: String, required: true },
  audience: { type: String, required: true },
  total: { type: Number, required: true },
  sent: { type: Number, required: true },
  error: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true },
});

const MailLog = models.MailLog ?? model("MailLog", mailLogSchema);

export default MailLog;
