import { Schema, model, models } from "mongoose";

/** A saved subject + body the mail composer can load. */
const mailTemplateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, maxlength: 20000 },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

const MailTemplate = models.MailTemplate ?? model("MailTemplate", mailTemplateSchema);

export default MailTemplate;
