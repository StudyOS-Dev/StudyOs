const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Resource name is required."],
      trim: true,
      maxlength: [200, "Resource name cannot exceed 200 characters."]
    },
    originalName: {
      type: String,
      required: [true, "Original filename is required."],
      trim: true,
      maxlength: [255, "Original filename cannot exceed 255 characters."]
    },
    storageFilename: {
      type: String,
      required: [true, "Storage filename is required."],
      unique: true,
      trim: true
    },
    mimeType: {
      type: String,
      required: [true, "MIME type is required."],
      trim: true,
      lowercase: true
    },
    size: {
      type: Number,
      required: [true, "File size is required."],
      min: [0, "File size cannot be negative."],
      max: [25 * 1024 * 1024, "File size cannot exceed 25 MB."]
    },
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      required: [true, "Folder reference is required."],
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Owner reference is required."],
      index: true
    }
  },
  {
    timestamps: true
  }
);

// Compound index for fast retrieval of resources in a folder owned by a user
resourceSchema.index({ owner: 1, folder: 1, createdAt: -1 });

// Clean serialization: format _id as id string, omit __v, storageFilename and owner
resourceSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    if (ret.folder) {
      ret.folderId = ret.folder.toString();
      ret.folder = ret.folder.toString();
    }
    ret.type = ret.mimeType;
    delete ret._id;
    delete ret.__v;
    delete ret.owner;
    delete ret.storageFilename;
    return ret;
  }
});

module.exports = mongoose.model("Resource", resourceSchema);
