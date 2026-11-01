const mongoose = require("mongoose");

const folderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Folder name is required."],
      trim: true,
      maxlength: [100, "Folder name cannot exceed 100 characters."]
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Owner is required."],
      index: true
    },
    lastAccessedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// Compound index for fast queries of a user's folders in creation order
folderSchema.index({ owner: 1, createdAt: -1 });

// Compound index for fast queries of a user's most recently accessed folders
folderSchema.index({ owner: 1, lastAccessedAt: -1 });

// Clean serialization: format _id as id string, omit __v and internal owner
folderSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.owner;
    return ret;
  }
});

module.exports = mongoose.model("Folder", folderSchema);

