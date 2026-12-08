const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [60, "Name cannot exceed 60 characters"]
    },
    username: {
      type: String,
      required: [true, "Username is required"],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, "Username must be at least 3 characters"],
      maxlength: [20, "Username cannot exceed 20 characters"],
      match: [/^[a-zA-Z0-9_]{3,20}$/, "Username must contain only letters, numbers, and underscores"]
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"]
    },
    password: {
      type: String,
      required: false,
      default: null,
      minlength: [8, "Password must be at least 8 characters"]
    },
    googleId: {
      type: String,
      default: null
    },
    authProviders: {
      type: [String],
      enum: ["local", "google"],
      default: ["local"]
    },
    avatar: {
      type: String,
      default: null
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    emailOtpHash: {
      type: String,
      default: null
    },
    emailOtpExpires: {
      type: Date,
      default: null
    },
    emailOtpAttempts: {
      type: Number,
      default: 0
    },
    emailOtpLastSentAt: {
      type: Date,
      default: null
    },
    resetPasswordToken: {
      type: String,
      default: null
    },
    resetPasswordExpires: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Enforce uniqueness only on string googleId values so multiple local users with googleId: null never collide
userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: "string" } }
  }
);

// Never expose password hash, OAuth IDs, OTP secrets, or reset tokens in JSON serialization
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.googleId;
    delete ret.emailOtpHash;
    delete ret.emailOtpExpires;
    delete ret.emailOtpAttempts;
    delete ret.emailOtpLastSentAt;
    delete ret.resetPasswordToken;
    delete ret.resetPasswordExpires;
    delete ret.__v;
    return ret;
  }
});

// Shared password hashing helper (bcryptjs)
userSchema.statics.hashPassword = async function (plainPassword) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainPassword, salt);
};

// Pre-save hook: automatically hash password using bcrypt if modified
userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  this.password = await this.constructor.hashPassword(this.password);
});

// Instance method to verify password at login
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password || !candidatePassword) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
